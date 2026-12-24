const express = require('express');
const router = express.Router();
const Faq = require('../models/Faq');
const Event = require('../models/Event');
const { resolveGeminiKey } = require('../services/geminiKey');
const { getEmbedding } = require('../services/embedding');
const { GEMINI_TASK_TYPES } = require('../config/ai');
const { syncFaqVector, deleteFaq } = require('../services/vectorStore');
const { authenticate, authorizeEvent } = require('../middleware/auth');

// All FAQ routes require authentication.
router.use(authenticate);

/**
 * Loads the FAQ at :id and verifies the caller has access to its event.
 * Attaches req.faq.
 */
const authorizeFaq = async (req, res, next) => {
    try {
        let faq;
        try {
            faq = await Faq.findById(req.params.id);
        } catch (e) {
            return res.status(400).json({ error: 'Invalid FAQ id' });
        }
        if (!faq) return res.status(404).json({ error: 'FAQ not found' });

        // A FAQ must belong to an event to be access-controlled.
        if (!faq.eventId) {
            return res.status(403).json({ error: 'FAQ is not associated with an event' });
        }

        const event = await Event.findById(faq.eventId);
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
                return res.status(403).json({ error: 'You do not have access to this FAQ' });
            }
        }

        req.faq = faq;
        next();
    } catch (error) {
        next(error);
    }
};

function embeddingWarningFor(apiKey, embedding) {
    if (Array.isArray(embedding) && embedding.length > 0) return null;
    if (!apiKey) {
        return (
            'FAQ saved, but no Gemini API key is saved for this account, so it has no embedding ' +
            'and will not match questions. Add your key in Settings -> API Keys, then run ' +
            'scripts/backfill-embeddings.js or re-save this FAQ.'
        );
    }
    return (
        'FAQ saved, but Gemini could not generate its embedding (for example a rate limit/quota, ' +
        'invalid key, or provider outage). It will not match questions until you re-save it after ' +
        'the issue clears or run scripts/backfill-embeddings.js.'
    );
}

// GET all FAQs for an event
router.get('/', authorizeEvent(), async (req, res, next) => {
    try {
        // `embedding` is a 768-float Gemini array per FAQ; the dashboard only
        // ever renders question/answer, so omit it to keep list payloads small.
        const faqs = await Faq.find({ eventId: req.event._id })
            .select('-embedding')
            .sort({ _id: -1 });
        res.json(faqs);
    } catch (error) {
        next(error);
    }
});

// POST new FAQ
router.post('/', authorizeEvent(), async (req, res, next) => {
    try {
        const { question, answer, platforms = [] } = req.body;
        if (!question || !answer) {
            return res.status(400).json({ error: 'question and answer are required' });
        }

        // Bill embeddings to the requesting user's own Gemini key.
        const { key: geminiApiKey } = await resolveGeminiKey({ userId: req.user.id });
        const embedding = await getEmbedding(question, {
            apiKey: geminiApiKey || undefined,
            taskType: GEMINI_TASK_TYPES.DOCUMENT,
        });

        const newFaq = new Faq({
            eventId: req.event._id,
            question,
            answer,
            platforms: Array.isArray(platforms) ? platforms : [],
            embedding: embedding || undefined,
        });
        await newFaq.save();

        // Non-throwing: if no embedding was produced the FAQ still saves and
        // remains editable — it just won't match until embeddings are backfilled.
        await syncFaqVector(newFaq);
        const embeddingWarning = embeddingWarningFor(geminiApiKey, embedding);

        res.status(201).json(
            embeddingWarning ? { ...newFaq.toObject(), embeddingWarning } : newFaq
        );
    } catch (error) {
        next(error);
    }
});

// PUT update FAQ
router.put('/:id', authorizeFaq, async (req, res, next) => {
    try {
        const { question, answer, platforms } = req.body;

        const updateData = {};
        if (question !== undefined) updateData.question = question;
        if (answer !== undefined) updateData.answer = answer;
        if (platforms !== undefined) updateData.platforms = platforms;

        let shouldSyncEmbedding = false;
        let embeddingWarning = null;
        if (question) {
            const { key: geminiApiKey } = await resolveGeminiKey({ userId: req.user.id });
            const embedding = await getEmbedding(question, {
                apiKey: geminiApiKey || undefined,
                taskType: GEMINI_TASK_TYPES.DOCUMENT,
            });
            // Clear the old vector when the new question cannot be embedded so
            // a changed question never keeps matching the previous question's
            // embedding. It can be regenerated by backfill once a key is saved.
            updateData.embedding = embedding || [];
            shouldSyncEmbedding = true;
            embeddingWarning = embeddingWarningFor(geminiApiKey, embedding);
        }

        const updatedFaq = await Faq.findByIdAndUpdate(req.faq._id, updateData, { new: true });

        // Embeddings live on the FAQ document, so syncFaqVector is a validation
        // hook (non-throwing) that warns if the new question has no vector yet.
        if (shouldSyncEmbedding) {
            await syncFaqVector(updatedFaq);
        }

        res.json(
            embeddingWarning
                ? { ...updatedFaq.toObject(), embeddingWarning }
                : updatedFaq
        );
    } catch (error) {
        next(error);
    }
});

// DELETE FAQ
router.delete('/:id', authorizeFaq, async (req, res, next) => {
    try {
        const faqId = req.faq._id;
        await Faq.findByIdAndDelete(faqId);
        // Best-effort removal from the vector store (non-throwing, logged).
        await deleteFaq(faqId);
        res.json({ message: 'FAQ deleted successfully' });
    } catch (error) {
        next(error);
    }
});

module.exports = router;
