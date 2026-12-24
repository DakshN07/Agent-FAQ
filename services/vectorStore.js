const mongoose = require('mongoose');
const Faq = require('../models/Faq');
const logger = require('../utils/logger');
const Sentry = require('@sentry/node');
const { cosineSimilarity } = require('./similarity');
const { GEMINI_EMBEDDING_DIMENSIONS, GEMINI_EMBEDDING_MODEL } = require('../config/ai');

/**
 * FAQ vector store.
 *
 * FAQs carry their Gemini embedding on the MongoDB document (`Faq.embedding`),
 * so semantic search runs directly against MongoDB: load the event's embedded
 * FAQs, score them with cosine similarity, and return the top matches. No
 * separate vector database, account or API key is needed.
 *
 * Only vectors matching GEMINI_EMBEDDING_DIMENSIONS are usable. Vectors from a
 * previous provider/model (for example legacy 1024-dimensional embeddings) are
 * ignored for search and reported as missing by health until re-embedded with
 * scripts/backfill-embeddings.js.
 *
 * The previous Qdrant implementation is kept commented at the bottom of this
 * file for when a hosted vector database is available again.
 */

const COLLECTION = 'faqs';

function isExpectedEmbedding(vector) {
  return (
    Array.isArray(vector) &&
    vector.length === GEMINI_EMBEDDING_DIMENSIONS &&
    vector.every((value) => Number.isFinite(value))
  );
}

function assertVector(vector) {
  if (!isExpectedEmbedding(vector)) {
    const err = new Error(
      `Vector operation attempted without a valid ${GEMINI_EMBEDDING_DIMENSIONS}-dimensional embedding vector`
    );
    logger.error(`[vectorStore] ${err.message}`);
    Sentry.captureException(err);
    throw err;
  }
}

/**
 * Semantic search over the event's FAQs stored in MongoDB.
 * Returns the same shape the old vector-store results had:
 * [{ id, score, payload: { faqId, eventId, question, answer, ... } }]
 * Throws on failure so the caller can escalate instead of silently guessing.
 */
async function searchSimilar(eventId, vector, limit = 3) {
  assertVector(vector);
  const topK = Math.max(1, Number(limit) || 3);

  try {
    const faqs = await Faq.find({
      eventId,
      embedding: { $size: GEMINI_EMBEDDING_DIMENSIONS },
    })
      .select('question answer embedding eventId platforms')
      .lean();

    return faqs
      // Defensive JS filter in addition to the $size query (e.g. mocked data or
      // malformed values that contain non-numeric entries).
      .filter((faq) => isExpectedEmbedding(faq.embedding))
      .map((faq) => ({
        id: String(faq._id),
        score: cosineSimilarity(vector, faq.embedding),
        payload: {
          faqId: String(faq._id),
          eventId: String(faq.eventId),
          question: faq.question,
          answer: faq.answer,
          ...(faq.platforms ? { platforms: faq.platforms } : {}),
        },
      }))
      .sort((a, b) => b.score - a.score)
      .slice(0, topK);
  } catch (err) {
    logger.error(`[vectorStore] MongoDB FAQ search failed for event ${eventId}: ${err.message}`);
    Sentry.captureException(err);
    throw err;
  }
}

/**
 * Embeddings are persisted on the FAQ document itself, so there is no second
 * store to sync. This remains as a compatibility hook for FAQ/import routes.
 * @returns {Promise<boolean>} true when the FAQ has a usable Gemini embedding
 */
async function syncFaqVector(faqDoc) {
  const hasEmbedding = isExpectedEmbedding(faqDoc?.embedding);
  if (!hasEmbedding && faqDoc) {
    const existing = Array.isArray(faqDoc.embedding) ? faqDoc.embedding.length : 0;
    if (existing > 0) {
      logger.warn(
        `[vectorStore] FAQ ${faqDoc._id || '?'} has an incompatible ${existing}-dim embedding; ` +
          `expected ${GEMINI_EMBEDDING_DIMENSIONS}-dim Gemini vectors. ` +
          'Run scripts/backfill-embeddings.js to re-embed it.'
      );
    } else {
      logger.warn(
        `[vectorStore] FAQ ${faqDoc._id || '?'} has no Gemini embedding; run scripts/backfill-embeddings.js before it can match`
      );
    }
  }
  return hasEmbedding;
}

/**
 * Deleting the Mongo FAQ document also deletes its embedding, so there is no
 * external index to clean up. Kept as a compatibility hook for FAQ routes.
 * @returns {Promise<boolean>}
 */
async function deleteFaq() {
  return true;
}

/**
 * Non-throwing health diagnostics for the /health endpoint. Reports the
 * MongoDB-backed FAQ index so missing embeddings are visible without breaking
 * the overall health check.
 */
async function getHealth() {
  const started = Date.now();
  const base = {
    backend: 'mongodb',
    collection: COLLECTION,
    embeddingModel: GEMINI_EMBEDDING_MODEL,
    embeddingDimensions: GEMINI_EMBEDDING_DIMENSIONS,
  };

  if (mongoose.connection.readyState !== 1) {
    return {
      ...base,
      status: 'error',
      exists: false,
      latencyMs: Date.now() - started,
      message: 'MongoDB is not connected.',
    };
  }

  try {
    const [totalFaqs, indexed] = await Promise.all([
      Faq.countDocuments({}),
      Faq.countDocuments({ embedding: { $size: GEMINI_EMBEDDING_DIMENSIONS } }),
    ]);

    const info = {
      ...base,
      status: totalFaqs > 0 && indexed === 0 ? 'uninitialized' : 'ok',
      exists: totalFaqs > 0,
      totalFaqs,
      points: indexed,
      missingEmbeddings: Math.max(0, totalFaqs - indexed),
      latencyMs: Date.now() - started,
    };

    if (totalFaqs === 0) {
      info.message = 'No FAQs yet. Add or import an FAQ to start matching questions.';
    } else if (indexed === 0) {
      info.message =
        `FAQs exist but none have compatible ${GEMINI_EMBEDDING_DIMENSIONS}-dim Gemini embeddings. ` +
        'Add your Gemini key, then run scripts/backfill-embeddings.js.';
    } else if (info.missingEmbeddings > 0) {
      info.message =
        'Some FAQs are missing or have incompatible embeddings. ' +
        'Run scripts/backfill-embeddings.js to re-embed them with Gemini.';
    }
    return info;
  } catch (err) {
    logger.error(`[vectorStore] Health check failed: ${err.message}`);
    return {
      ...base,
      status: 'error',
      exists: false,
      latencyMs: Date.now() - started,
      message: err.message,
    };
  }
}

module.exports = {
  COLLECTION,
  searchSimilar,
  syncFaqVector,
  deleteFaq,
  getHealth,
};

// ============================================================================
// QDRANT BACKEND — DISABLED FOR NOW, KEPT FOR LATER
// ============================================================================
// When Qdrant is available again:
//   1. Reinstall `@qdrant/js-client-rest`.
//   2. Restore the original Qdrant implementation below (uncomment it) and
//      route search/sync/delete/health through it instead of MongoDB.
//   3. Restore QDRANT_URL / QDRANT_API_KEY env vars and the render.yaml /
//      docker-compose entries.
//
// The full original implementation follows, commented line by line:
//
// const { QdrantClient } = require('@qdrant/js-client-rest');
// const logger = require('../utils/logger');
// const Sentry = require('@sentry/node');
//
// /**
//  * Shared Qdrant wrapper.
//  *
//  * Both the FAQ agent (search) and the learning agent (upsert) used to create
//  * their own Qdrant clients with silent failure paths, which made a misconfigured
//  * vector store indistinguishable from a genuine "no match" answer. All vector
//  * operations now flow through here and surface failures loudly (logger + Sentry).
//  */
//
// const COLLECTION = 'faqs';
//
// // Lazily-created singleton so a missing QDRANT_URL never throws at boot.
// let client = null;
// function getClient() {
//   if (!client) {
//     // QDRANT_API_KEY is needed for Qdrant Cloud; harmless against a local
//     // instance that has auth disabled.
//     const apiKey = process.env.QDRANT_API_KEY || undefined;
//     client = new QdrantClient({
//       url: process.env.QDRANT_URL || 'http://localhost:6333',
//       ...(apiKey && { apiKey }),
//     });
//     logger.info(
//       `[vectorStore] Using Qdrant at ${process.env.QDRANT_URL || 'http://localhost:6333'}` +
//       `${apiKey ? ' (authenticated)' : ''}`
//     );
//   }
//   return client;
// }
//
// function assertVector(vector) {
//   if (!Array.isArray(vector) || vector.length === 0) {
//     const err = new Error('Vector operation attempted without a valid embedding vector');
//     logger.error(`[vectorStore] ${err.message}`);
//     Sentry.captureException(err);
//     throw err;
//   }
// }
//
// /**
//  * Create the FAQ collection if it does not exist yet.
//  * @returns {Promise<boolean>} true when the collection was created, false if it already existed
//  */
// async function ensureCollection(dimension) {
//   const { collections } = await getClient().getCollections();
//   if (collections.some((c) => c.name === COLLECTION)) return false;
//   await getClient().createCollection(COLLECTION, {
//     vectors: { size: dimension, distance: 'Cosine' },
//   });
//   logger.info(`[vectorStore] Created collection "${COLLECTION}" with ${dimension}-dim vectors`);
//   return true;
// }
//
// /**
//  * Semantic search over the event's FAQs.
//  * Throws on failure - the caller decides how to respond, but the error is logged & captured.
//  */
// async function searchSimilar(eventId, vector, limit = 3) {
//   assertVector(vector);
//
//   // Fail fast with a useful message instead of hanging on a dead endpoint.
//   // getClient().search against an unreachable Qdrant can otherwise stall the
//   // request for the full fetch timeout, which reads to the user as "the bot is
//   // thinking" rather than "the vector store is down".
//   const controller = new AbortController();
//   const timeout = setTimeout(() => controller.abort(), 8000);
//   const { signal } = controller;
//
//   try {
//     return await getClient().search(COLLECTION, {
//       timeout: 8000,
//       signal,
//       vector,
//       limit,
//       filter: {
//         must: [{ key: 'eventId', match: { value: String(eventId) } }],
//       },
//     });
//   } catch (err) {
//     const hint = err.name === 'AbortError'
//       ? 'Qdrant did not respond within 8s'
//       : err.message;
//     logger.error(
//       `[vectorStore] Qdrant search failed for event ${eventId}: ${hint}. ` +
//       'Is Qdrant running and is QDRANT_URL correct?'
//     );
//     Sentry.captureException(err);
//     throw err;
//   } finally {
//     clearTimeout(timeout);
//   }
// }
//
// /**
//  * Qdrant point IDs must be a UUID or uint64 - a MongoDB ObjectId hex string is
//  * neither. Derive a stable, deterministic UUID from the FAQ's document id so
//  * re-learning the same FAQ upserts the same point instead of duplicating it.
//  */
// function faqIdToUuid(faqId) {
//   const hex = String(faqId).padStart(32, '0').slice(0, 32);
//   return `${hex.slice(0, 8)}-${hex.slice(8, 12)}-${hex.slice(12, 16)}-${hex.slice(16, 20)}-${hex.slice(20, 32)}`;
// }
//
// /**
//  * Upsert a single FAQ point into the vector store (creating the collection
//  * first if needed). Throws on failure.
//  */
// async function upsertFaq({ id, vector, payload = {} }) {
//   assertVector(vector);
//   try {
//     await ensureCollection(vector.length);
//     await getClient().upsert(COLLECTION, {
//       wait: true,
//       points: [{
//         id: faqIdToUuid(id),
//         vector,
//         payload: { ...payload, faqId: String(id) },
//       }],
//     });
//   } catch (err) {
//     logger.error(`[vectorStore] Qdrant upsert failed for FAQ ${id}: ${err.message}`);
//     Sentry.captureException(err);
//     throw err;
//   }
// }
//
// /**
//  * Sync a Mongo FAQ document into the vector store, building the standard
//  * payload. Non-throwing: a vector outage must never fail FAQ CRUD, but the
//  * failure is logged and captured so it is never silent.
//  * @returns {Promise<boolean>} true when the point was upserted
//  */
// async function syncFaqVector(faqDoc) {
//   if (!faqDoc || !Array.isArray(faqDoc.embedding) || faqDoc.embedding.length === 0) {
//     const err = new Error(`FAQ ${faqDoc?._id || '?'} has no embedding to sync`);
//     logger.error(`[vectorStore] ${err.message}`);
//     Sentry.captureException(err);
//     return false;
//   }
//   try {
//     await upsertFaq({
//       id: faqDoc._id,
//       vector: faqDoc.embedding,
//       payload: {
//         eventId: String(faqDoc.eventId),
//         question: faqDoc.question,
//         answer: faqDoc.answer,
//         category: faqDoc.category,
//         tags: faqDoc.tags,
//         platforms: faqDoc.platforms,
//       },
//     });
//     return true;
//   } catch (err) {
//     // upsertFaq already logged + captured; keep non-throwing.
//     return false;
//   }
// }
//
// /**
//  * Remove a FAQ point from the vector store. Non-throwing (same rationale as
//  * syncFaqVector).
//  * @returns {Promise<boolean>} true when the point was deleted (or absent)
//  */
// async function deleteFaq(id) {
//   try {
//     await getClient().delete(COLLECTION, { points: [faqIdToUuid(id)], wait: true });
//     return true;
//   } catch (err) {
//     logger.error(`[vectorStore] Qdrant delete failed for FAQ ${id}: ${err.message}`);
//     Sentry.captureException(err);
//     return false;
//   }
// }
//
// /**
//  * Non-throwing health diagnostics for the /health endpoint so a vector-DB
//  * outage is visible without bringing the whole health check down.
//  */
// async function getHealth() {
//   const started = Date.now();
//   try {
//     const { collections } = await getClient().getCollections({ timeout: 5000 });
//     const faqCol = collections.find((c) => c.name === COLLECTION);
//     const info = {
//       status: faqCol ? 'ok' : 'uninitialized',
//       collection: COLLECTION,
//       exists: Boolean(faqCol),
//       // Which key/URL is in play, so a misconfigured QDRANT_URL is obvious from
//       // the health payload alone instead of requiring log diving.
//       url: process.env.QDRANT_URL || 'http://localhost:6333',
//       latencyMs: Date.now() - started,
//     };
//     if (faqCol) {
//       if (faqCol.vectors) info.vectorSize = faqCol.vectors.size || faqCol.vectors.params?.size || null;
//       try {
//         const { count } = await getClient().count(COLLECTION, { exact: true });
//         info.points = count;
//       } catch {
//         info.points = null;
//       }
//     }
//     return info;
//   } catch (err) {
//     logger.error(`[vectorStore] Health check failed: ${err.message}`);
//     return {
//       status: 'error',
//       collection: COLLECTION,
//       exists: false,
//       url: process.env.QDRANT_URL || 'http://localhost:6333',
//       latencyMs: Date.now() - started,
//       // Tell the operator exactly what to do - this is the single most common
//       // misconfiguration when running locally.
//       message:
//         `${err.message}. Start it with "docker compose up -d qdrant" ` +
//         'or set QDRANT_URL to a reachable Qdrant instance.',
//     };
//   }
// }
//
// module.exports = { COLLECTION, getClient, ensureCollection, searchSimilar, upsertFaq, getHealth, faqIdToUuid, syncFaqVector, deleteFaq };
