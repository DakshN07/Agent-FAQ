const { SystemMessage, HumanMessage } = require('@langchain/core/messages');
const { searchSimilar } = require('../../vectorStore');
const { getEmbedding } = require('../../embedding');
const { createGeminiChatModel, extractMessageText, describeGeminiError } = require('../../gemini');
const { GEMINI_TASK_TYPES } = require('../../../config/ai');
const { normalizeThreshold } = require('../../../utils/threshold');
const logger = require('../../../utils/logger');
const Sentry = require('@sentry/node');

// No hardcoded answer threshold here — it is resolved per event by
// IntegrationManager (event.faqThreshold ?? global settings ?? 0.85) and
// carried through the workflow state as `state.faqThreshold`.

const faqPrompt = (context) => `You are a helpful customer support agent.
Answer the user's question using ONLY the provided context below.
If the context does not contain the answer, do NOT hallucinate. Simply respond with exactly: "UNKNOWN".

Context:
${context}`;

async function faqNode(state) {
  const messages = state.messages;
  const lastMessage = messages[messages.length - 1];
  const query = lastMessage.content;
  const threshold = normalizeThreshold(state.faqThreshold);

  const escalate = {
    finalAnswer: "I couldn't find a verified answer. This question has been forwarded to the support team.",
    confidenceScore: 0.0,
  };

  // 1. Get a Gemini query embedding using the acting user's key. Provider
  //    quota/rate-limit failures are thrown so callers can surface them clearly.
  const queryEmbedding = await getEmbedding(query, {
    apiKey: state.geminiApiKey,
    taskType: GEMINI_TASK_TYPES.QUERY,
    throwOnError: true,
  });
  if (!queryEmbedding) {
    // Loud failure: the workspace has no usable Gemini key. Log & capture so it
    // is distinguishable from a genuine "no match".
    const err = new Error('Failed to generate query embedding (no Gemini key saved for this workspace)');
    logger.error(`[faq_agent] ${err.message} for event ${state.eventId}`);
    Sentry.captureException(err);
    return escalate;
  }

  // 2. Search MongoDB for similar FAQs (FAQ embeddings live on the Mongo
  //    documents). Failures are loud: searchSimilar logs + captures the error
  //    and rethrows.
  let searchResult;
  try {
    searchResult = await searchSimilar(state.eventId, queryEmbedding, 3);
  } catch (err) {
    // Vector search is unavailable - do not silently pretend we looked.
    logger.error(`[faq_agent] FAQ vector search unavailable for event ${state.eventId}: ${err.message}`);
    Sentry.captureException(err);
    return escalate;
  }

  const bestMatch = searchResult[0];
  let finalAnswer = null;
  let confidence = 0.0;

  // 3. RAG / Confidence Check using the event-resolved threshold
  if (bestMatch && bestMatch.score >= threshold) {
    confidence = bestMatch.score;
    const contextText = searchResult
      .filter((r) => r.score >= threshold)
      .map((r) => `Q: ${r.payload.question}\nA: ${r.payload.answer}`)
      .join('\n\n');

    try {
      const model = createGeminiChatModel({
        apiKey: state.geminiApiKey,
        temperature: 0,
      });
      const response = await model.invoke([
        new SystemMessage(faqPrompt(contextText)),
        new HumanMessage(query),
      ]);

      finalAnswer = extractMessageText(response.content).trim();

      if (finalAnswer.toUpperCase() === 'UNKNOWN') {
        finalAnswer = escalate.finalAnswer;
        confidence = 0.0;
      }
    } catch (err) {
      logger.error(`[faq_agent] Gemini answer generation failed for event ${state.eventId}: ${describeGeminiError(err)}`);
      Sentry.captureException(err);
      // Propagate provider failures so routes/channels can show a clear
      // rate-limit/quota/unavailable message instead of a fake FAQ miss.
      throw err;
    }
  } else {
    finalAnswer = escalate.finalAnswer;
  }

  return {
    finalAnswer,
    confidenceScore: confidence,
  };
}

module.exports = { faqNode };
