const express = require('express');
const router = express.Router();
const Event = require('../models/Event');
const Faq = require('../models/Faq');
const { authenticate, authorizeEvent } = require('../middleware/auth');
const { normalizeThreshold } = require('../utils/threshold');
const { getSettings } = require('../utils/storage');
const { resolveGeminiKey } = require('../services/geminiKey');
const { mapGeminiError, describeGeminiError } = require('../services/gemini');
const { generateFaqDrafts } = require('../services/ai');
const { normalizeQuestionKey } = require('../utils/questionKey');
const logger = require('../utils/logger');

/**
 * AI console endpoint.
 *
 * This endpoint previously used a separate AI call with no relation to the
 * channel bots, so the same question could get different answers depending on
 * where it was asked. It now runs the SAME LangGraph workflow as
 * Discord/Slack/Telegram (moderation -> supervisor -> faq/analytics agent with
 * RAG over the event's FAQs), so answers are consistent across every surface.
 *
 * All calls use the acting user's own Gemini key; there is no server-wide key.
 */

// GET /ask?question=...&eventId=...
router.get('/ask', authenticate, async (req, res, next) => {
  const question = typeof req.query.question === 'string' ? req.query.question.trim() : '';
  const eventId = typeof req.query.eventId === 'string' ? req.query.eventId : '';

  if (!question) return res.status(400).json({ error: 'Missing question' });
  if (!eventId) return res.status(400).json({ error: 'eventId is required' });

  try {
    let event;
    try {
      event = await Event.findById(eventId);
    } catch {
      return res.status(400).json({ error: 'Invalid eventId' });
    }
    if (!event) return res.status(404).json({ error: 'Event not found' });

    const isManager = event.managerId && event.managerId.toString() === req.user.id.toString();
    if (!isManager) {
      const EventMember = require('../models/EventMember');
      const membership = await EventMember.findOne({
        eventId: event._id,
        userId: req.user.id,
        status: 'Active',
      });
      if (!membership) {
        return res.status(403).json({ error: 'You do not have access to this event' });
      }
    }

    const settings = await getSettings().catch(() => null);
    const faqThreshold = normalizeThreshold(event.faqThreshold ?? settings?.similarityThreshold);

    // Resolve the user's Gemini key up-front. If there is none, fail fast with
    // an actionable message instead of letting the graph make several doomed
    // provider calls and surface a confusing 500.
    const { key: geminiApiKey, source: keySource } = await resolveGeminiKey({
      userId: req.user.id,
    });
    if (!geminiApiKey) {
      return res.status(503).json({
        error: 'No Gemini API key is configured. Add your own key in Settings -> API Keys.',
        code: 'GEMINI_KEY_MISSING',
      });
    }

    const { createSupportWorkflow } = require('../services/langgraph/workflow');
    const workflow = createSupportWorkflow();

    const initialState = {
      messages: [{ role: 'user', content: question }],
      eventId,
      platform: 'web',
      userId: req.user.id,
      nextAgent: null,
      isFlagged: false,
      confidenceScore: 0.0,
      finalAnswer: null,
      faqThreshold,
      geminiApiKey,
    };

    const finalState = await workflow.invoke(initialState);

    logger.info(
      `[ai] answered (key source: ${keySource}, matched: ${finalState.confidenceScore >= faqThreshold})`
    );

    if (finalState.isFlagged) {
      return res.status(200).json({
        answer: finalState.finalAnswer || 'I cannot process this request.',
        confidence: 0,
        matched: false,
      });
    }

    const confidence = finalState.confidenceScore || 0;
    res.status(200).json({
      answer: finalState.finalAnswer,
      confidence,
      matched: confidence >= faqThreshold,
    });
  } catch (error) {
    // Provider-level failures (invalid key, quota/rate limit, temporary outage,
    // timeout) are translated into actionable responses instead of an opaque 500.
    const mapped = mapGeminiError(error);
    if (mapped) {
      logger.error(`[ai] Gemini request failed: ${mapped.code}: ${mapped.message}`);
      return res.status(mapped.statusCode).json({
        error: mapped.message,
        code: mapped.code,
      });
    }

    logger.error(`[ai] Workflow failed: ${describeGeminiError(error)}`, { stack: error.stack });
    next(error);
  }
});

/**
 * POST /api/ai/faq-drafts
 * Body: { eventId: string, description?: string }
 *
 * Turns an organizer-supplied event paragraph into reviewable FAQ drafts using
 * the acting user's Gemini key. Nothing is saved here: the admin reviews and
 * edits the drafts in the dashboard, then explicitly adds the selected ones to
 * the Knowledge Base via POST /api/faqs/bulk. Existing FAQ questions are passed
 * to the model to reduce duplicates, and each draft is marked `duplicate` if it
 * already exists in this event's KB.
 */
const MAX_DESCRIPTION_LENGTH = 8000;

function hasStoredEventFacts(event) {
  const details = event?.details || {};
  const values = [
    event?.description,
    details.date,
    details.time,
    details.venue,
    details.eventType,
    details.goodies,
    event?.websiteUrl,
    event?.instagramHandle,
    event?.contactNumber,
    event?.appointmentLink,
  ];
  return values.some((value) => typeof value === 'string' && value.trim().length > 0);
}

router.post('/faq-drafts', authenticate, authorizeEvent(), async (req, res, next) => {
  try {
    const body = req.body || {};
    if (body.description !== undefined && typeof body.description !== 'string') {
      return res.status(400).json({ error: 'description must be a string' });
    }

    const submittedDescription =
      typeof body.description === 'string' ? body.description.trim() : null;
    const description =
      submittedDescription !== null
        ? submittedDescription
        : typeof req.event.description === 'string'
          ? req.event.description.trim()
          : '';

    if (description.length > MAX_DESCRIPTION_LENGTH) {
      return res.status(400).json({
        error: `description is too long (maximum ${MAX_DESCRIPTION_LENGTH} characters)`,
      });
    }

    if (!description && !hasStoredEventFacts(req.event)) {
      return res.status(400).json({
        error: 'Add an event paragraph or description before generating FAQs.',
      });
    }

    const existingFaqs = await Faq.find({ eventId: req.event._id }).select('question');
    const existingQuestions = existingFaqs
      .map((faq) => (typeof faq?.question === 'string' ? faq.question.trim() : ''))
      .filter(Boolean);

    const { key: geminiApiKey } = await resolveGeminiKey({ userId: req.user.id });
    if (!geminiApiKey) {
      return res.status(503).json({
        error: 'No Gemini API key is configured. Add your own key in Settings -> API Keys.',
        code: 'GEMINI_KEY_MISSING',
      });
    }

    const drafts = await generateFaqDrafts({
      eventInfo: req.event,
      description,
      existingQuestions,
      apiKey: geminiApiKey,
      throwOnError: true,
    });

    const existingKeys = new Set(existingQuestions.map(normalizeQuestionKey));
    const faqs = drafts.map((draft) => ({
      question: draft.question,
      answer: draft.answer,
      duplicate: existingKeys.has(normalizeQuestionKey(draft.question)),
    }));

    res.status(200).json({
      faqs,
      generated: faqs.length,
      ...(faqs.length === 0
        ? {
            message:
              'Gemini did not return any usable FAQ drafts. Add more specific facts to the paragraph and try again.',
          }
        : {}),
    });
  } catch (error) {
    const mapped = mapGeminiError(error);
    if (mapped) {
      logger.error(`[ai] FAQ draft generation failed: ${mapped.code}: ${mapped.message}`);
      return res.status(mapped.statusCode).json({
        error: mapped.message,
        code: mapped.code,
      });
    }

    logger.error(`[ai] FAQ draft generation failed: ${describeGeminiError(error)}`, {
      stack: error.stack,
    });
    next(error);
  }
});

module.exports = router;
