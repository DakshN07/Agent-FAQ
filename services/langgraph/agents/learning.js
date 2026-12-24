const { SystemMessage, HumanMessage } = require('@langchain/core/messages');
const { createGeminiChatModel, extractMessageText, describeGeminiError } = require('../../gemini');
const { GEMINI_TASK_TYPES } = require('../../../config/ai');
const Faq = require('../../../models/Faq');
const { getEmbedding } = require('../../embedding');
const { syncFaqVector } = require('../../vectorStore');
const logger = require('../../../utils/logger');

const learningPrompt = `You are a learning agent for a support platform.
Your job is to categorize and tag a new FAQ entry so it can be easily managed.
Given the Question and Answer, provide a JSON response with exactly two fields:
{
  "category": "A short 1-2 word category (e.g. Billing, Technical, Rules)",
  "tags": ["tag1", "tag2", "tag3"]
}`;

function stripCodeFences(text) {
  let value = String(text || '').trim();
  if (value.startsWith('```json')) value = value.slice(7);
  if (value.startsWith('```')) value = value.slice(3);
  if (value.endsWith('```')) value = value.slice(0, -3);
  return value.trim();
}

async function runLearningAgent(eventId, question, answer, sourcePlatform, adminId, apiKey) {
  try {
    const model = createGeminiChatModel({
      apiKey,
      temperature: 0,
      json: true,
    });

    // 1. Generate metadata using Gemini
    const response = await model.invoke([
      new SystemMessage(learningPrompt),
      new HumanMessage(`Question: ${question}\nAnswer: ${answer}`),
    ]);

    let metadata = { category: 'General', tags: [] };
    try {
      const parsed = JSON.parse(stripCodeFences(extractMessageText(response.content)));
      if (parsed && typeof parsed === 'object') {
        metadata = {
          category: typeof parsed.category === 'string' && parsed.category.trim()
            ? parsed.category.trim()
            : 'General',
          tags: Array.isArray(parsed.tags)
            ? parsed.tags.filter((tag) => typeof tag === 'string').map((tag) => tag.trim()).filter(Boolean)
            : [],
        };
      }
    } catch {
      logger.warn(`[learning] Could not parse Gemini metadata JSON for event ${eventId}; using defaults.`);
    }

    // 2. Generate embedding with the same user-supplied Gemini key.
    const embedding = await getEmbedding(question, {
      apiKey,
      taskType: GEMINI_TASK_TYPES.DOCUMENT,
      throwOnError: true,
    });
    if (!embedding) {
      const err = new Error('Gemini embedding unavailable for the new FAQ.');
      err.code = 'GEMINI_KEY_MISSING';
      throw err;
    }

    // 3. Save to MongoDB (embedding is stored directly on the FAQ document).
    const newFaq = new Faq({
      eventId,
      question,
      answer,
      embedding,
      category: metadata.category,
      tags: metadata.tags,
      platforms: [sourcePlatform],
      answeredBy: adminId,
    });
    await newFaq.save();

    await syncFaqVector(newFaq);

    return newFaq;
  } catch (err) {
    logger.error(`[learning] Gemini learning agent failed for event ${eventId}: ${describeGeminiError(err)}`);
    throw err;
  }
}

module.exports = { runLearningAgent };
