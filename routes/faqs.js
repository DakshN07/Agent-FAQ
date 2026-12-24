const express = require('express');
const router = express.Router();
const Faq = require('../models/Faq');
const Event = require('../models/Event');
const { resolveGeminiKey } = require('../services/geminiKey');
const { getEmbedding } = require('../services/embedding');
const { mapGeminiError, describeGeminiError } = require('../services/gemini');
const { GEMINI_TASK_TYPES } = require('../config/ai');
const { syncFaqVector, deleteFaq } = require('../services/vectorStore');
const { normalizeQuestionKey } = require('../utils/questionKey');
const { authenticate, authorizeEvent } = require('../middleware/auth');
const logger = require('../utils/logger');

const MAX_BULK_FAQS = 25;
const STOP_EMBEDDING_CODES = new Set([
    'GEMINI_RATE_LIMITED',
    'GEMINI_KEY_INVALID',
    'GEMINI_KEY_MISSING',
]);

function sanitizePlatforms(value) {
    if (!Array.isArray(value)) return [];
    return [
        ...new Set(
            value
                .filter((item) => typeof item === 'string')
                .map((item) => item.trim().toLowerCase())
                .filter(Boolean)
        ),
    ].slice(0, 10);
}

function faqCountLabel(count) {
    return `${count} FAQ${count === 1 ? '' : 's'}`;
}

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

function bulkEmbeddingWarning({ hasKey, createdCount, unembeddedCount, warningCode }) {
    if (createdCount <= 0 || unembeddedCount <= 0) return null;
    if (!hasKey) {
        return (
            `Added ${faqCountLabel(createdCount)} without embeddings because no Gemini API key is saved. ` +
            'Add your key in Settings -> API Keys, then run scripts/backfill-embeddings.js or re-save ' +
            'the FAQs.'
        );
    }
    const subject =
        unembeddedCount === createdCount
            ? `All ${faqCountLabel(createdCount)}`
            : `${unembeddedCount} of the ${createdCount} added FAQs`;
    if (warningCode === 'GEMINI_RATE_LIMITED') {
        return (
            `${subject} could not be embedded because Gemini's rate limit or quota was reached. ` +
            'Those FAQs will not match questions until you re-embed them with ' +
            'scripts/backfill-embeddings.js or re-save them.'
        );
    }
    return (
        `${subject} could not be embedded (Gemini rejected the key, hit a rate limit/quota, or was ` +
        'temporarily unavailable). Those FAQs will not match questions until you re-embed them with ' +
        'scripts/backfill-embeddings.js.'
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

// POST multiple FAQs (used by the Smart FAQ builder's "Add to Knowledge Base")
router.post('/bulk', authorizeEvent(), async (req, res, next) => {
    try {
        const rawFaqs = req.body?.faqs;
        if (!Array.isArray(rawFaqs) || rawFaqs.length === 0) {
            return res.status(400).json({ error: 'faqs must be a non-empty array.' });
        }

        const truncated = rawFaqs.length > MAX_BULK_FAQS;
        const candidates = rawFaqs.slice(0, MAX_BULK_FAQS);
        const fallbackPlatforms = sanitizePlatforms(req.body?.platforms);
        const normalized = [];
        const failed = [];

        candidates.forEach((item, index) => {
            const question = typeof item?.question === 'string' ? item.question.trim() : '';
            const answer = typeof item?.answer === 'string' ? item.answer.trim() : '';
            if (!question || !answer) {
                failed.push({ index, question, reason: 'question and answer are required' });
                return;
            }
            if (question.length > 500 || answer.length > 8000) {
                failed.push({
                    index,
                    question: question.slice(0, 100),
                    reason: 'question or answer is too long',
                });
                return;
            }
            normalized.push({
                question,
                answer,
                platforms: sanitizePlatforms(item?.platforms ?? fallbackPlatforms),
            });
        });

        if (normalized.length === 0) {
            return res.status(400).json({
                error: 'At least one FAQ with a question and answer is required.',
                failed,
            });
        }

        const existingFaqs = await Faq.find({ eventId: req.event._id }).select('question');
        const seen = new Set(
            existingFaqs
                .map((faq) => normalizeQuestionKey(faq?.question))
                .filter(Boolean)
        );

        const skipped = [];
        const toCreate = [];
        for (const item of normalized) {
            const key = normalizeQuestionKey(item.question);
            if (seen.has(key)) {
                skipped.push({ question: item.question, reason: 'already_exists' });
                continue;
            }
            seen.add(key);
            toCreate.push(item);
        }

        if (toCreate.length === 0) {
            return res.status(200).json({
                created: 0,
                skipped: skipped.length,
                skippedFaqs: skipped,
                failed: failed.length,
                failedFaqs: failed,
                truncated,
                faqs: [],
                message: `No new FAQs were added: ${faqCountLabel(skipped.length)} already ${
                    skipped.length === 1 ? 'exists' : 'exist'
                } in this Knowledge Base.`,
            });
        }

        // Bill embeddings to the requesting user's own Gemini key.
        const { key: geminiApiKey } = await resolveGeminiKey({ userId: req.user.id });
        const created = [];
        let unembeddedCount = 0;
        let warningCode = null;
        let stopEmbedding = !geminiApiKey;

        if (!geminiApiKey) {
            logger.warn(
                `[faqs] Bulk add for event ${req.event._id} has no Gemini key for user ${req.user.id}; adding without embeddings.`
            );
        }

        // Sequential rather than parallel: keeps free-tier embedding calls
        // under the per-project rate limit and lets us stop early on quota.
        for (const item of toCreate) {
            try {
                let embedding = null;
                if (geminiApiKey && !stopEmbedding) {
                    try {
                        embedding = await getEmbedding(item.question, {
                            apiKey: geminiApiKey,
                            taskType: GEMINI_TASK_TYPES.DOCUMENT,
                            throwOnError: true,
                        });
                    } catch (err) {
                        const mapped = mapGeminiError(err);
                        warningCode = warningCode || mapped?.code || 'GEMINI_EMBEDDING_FAILED';
                        logger.warn(
                            `[faqs] Bulk embedding failed for "${item.question}": ${describeGeminiError(err)}`
                        );
                        if (mapped && STOP_EMBEDDING_CODES.has(mapped.code)) {
                            // Don't hammer Gemini with doomed calls; save the
                            // remaining FAQs unembedded so they can be backfilled.
                            stopEmbedding = true;
                        }
                    }
                }
                if (!embedding) unembeddedCount += 1;

                const faq = await Faq.create({
                    eventId: req.event._id,
                    question: item.question,
                    answer: item.answer,
                    platforms: item.platforms,
                    embedding: embedding || [],
                });
                await syncFaqVector(faq);

                created.push({
                    _id: faq._id,
                    id: faq._id,
                    question: faq.question,
                    answer: faq.answer,
                    platforms: faq.platforms,
                    createdAt: faq.createdAt,
                    updatedAt: faq.updatedAt,
                });
            } catch (err) {
                failed.push({
                    question: item.question,
                    reason: 'Could not save this FAQ.',
                });
                logger.error(`[faqs] Bulk create failed for "${item.question}": ${err.message}`);
            }
        }

        const embeddingWarning = bulkEmbeddingWarning({
            hasKey: Boolean(geminiApiKey),
            createdCount: created.length,
            unembeddedCount,
            warningCode,
        });

        const messageParts = [`Added ${faqCountLabel(created.length)} to the Knowledge Base.`];
        if (skipped.length > 0) {
            messageParts.push(`${faqCountLabel(skipped.length)} already existed.`);
        }
        if (failed.length > 0) {
            messageParts.push(`${failed.length} could not be saved.`);
        }

        logger.info(
            `[faqs] Bulk add for event ${req.event._id}: ${created.length} created, ` +
                `${skipped.length} skipped, ${failed.length} failed, ${unembeddedCount} without embeddings`
        );

        res.status(created.length > 0 ? 201 : 200).json({
            created: created.length,
            skipped: skipped.length,
            skippedFaqs: skipped,
            failed: failed.length,
            failedFaqs: failed,
            truncated,
            faqs: created,
            ...(embeddingWarning ? { embeddingWarning } : {}),
            message: messageParts.join(' '),
        });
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
