const crypto = require('crypto');
const { GoogleGenerativeAIEmbeddings } = require('@langchain/google-genai');
const {
  GEMINI_EMBEDDING_MODEL,
  GEMINI_EMBEDDING_DIMENSIONS,
  GEMINI_TASK_TYPES,
} = require('../config/ai');
const { mapGeminiError } = require('./gemini');
const logger = require('../utils/logger');

/**
 * Gemini embedding generation.
 *
 * Embeddings are generated with the acting user's own Gemini API key. There is
 * no server-wide key fallback: without a user key, embeddings are unavailable.
 *
 * We persist 768-dimensional Gemini vectors directly on the FAQ/UnknownQuestion
 * MongoDB documents. `gemini-embedding-001` requires manual L2 normalization
 * when requesting fewer than its native 3072 dimensions, so every vector is
 * normalized here before it is saved or used for cosine similarity. Older
 * vectors from another provider/model (for example legacy 1024-dimensional
 * vectors) are incompatible and must be regenerated with
 * scripts/backfill-embeddings.js.
 */

const clientCache = new Map();
const CACHE_LIMIT = 50;

const cacheId = (key) => crypto.createHash('sha256').update(key).digest('hex');

function normalizeTaskType(taskType) {
  return taskType === GEMINI_TASK_TYPES.QUERY
    ? GEMINI_TASK_TYPES.QUERY
    : GEMINI_TASK_TYPES.DOCUMENT;
}

function getEmbeddingsClient(apiKey, taskType) {
  const key = typeof apiKey === 'string' ? apiKey.trim() : '';
  if (!key) return null;

  const normalizedTask = normalizeTaskType(taskType);
  const id = cacheId(`${key}\n${normalizedTask}`);
  const cached = clientCache.get(id);
  if (cached) return cached;

  const client = new GoogleGenerativeAIEmbeddings({
    apiKey: key,
    modelName: GEMINI_EMBEDDING_MODEL,
    taskType: normalizedTask,
    outputDimensionality: GEMINI_EMBEDDING_DIMENSIONS,
  });

  // Simple bound-growth eviction. Losing an entry only costs a rebuild.
  if (clientCache.size >= CACHE_LIMIT) {
    clientCache.delete(clientCache.keys().next().value);
  }
  clientCache.set(id, client);
  return client;
}

function isValidEmbedding(vector) {
  return (
    Array.isArray(vector) &&
    vector.length === GEMINI_EMBEDDING_DIMENSIONS &&
    vector.every((value) => Number.isFinite(value))
  );
}

function normalizeVector(values) {
  if (!Array.isArray(values) || values.length !== GEMINI_EMBEDDING_DIMENSIONS) {
    throw new Error(
      `Gemini returned an unexpected embedding size (expected ${GEMINI_EMBEDDING_DIMENSIONS}).`
    );
  }

  const numbers = values.map((value) => Number(value));
  if (numbers.some((value) => !Number.isFinite(value))) {
    throw new Error('Gemini returned an embedding with non-numeric values.');
  }

  const magnitude = Math.sqrt(numbers.reduce((sum, value) => sum + value * value, 0));
  if (!Number.isFinite(magnitude) || magnitude === 0) {
    throw new Error('Gemini returned a zero-length embedding vector.');
  }

  return numbers.map((value) => value / magnitude);
}

/**
 * Generate a Gemini embedding for one piece of text.
 *
 * @param {string} text
 * @param {object} [opts]
 * @param {string} [opts.apiKey] the acting user's Gemini key
 * @param {'RETRIEVAL_DOCUMENT'|'RETRIEVAL_QUERY'} [opts.taskType]
 * @param {boolean} [opts.throwOnError=false] rethrow provider errors so callers
 *   can surface quota/rate-limit failures clearly instead of treating them as
 *   a missing match
 * @returns {Promise<number[]|null>} normalized vector, or null if unavailable
 */
async function getEmbedding(text, opts = {}) {
  const { apiKey, throwOnError = false } = opts;
  const taskType = normalizeTaskType(opts.taskType);
  const input = typeof text === 'string' ? text.trim() : '';

  if (!input) {
    logger.warn('[embedding] Skipped generating an embedding for empty text.');
    return null;
  }

  const embeddingsModel = getEmbeddingsClient(apiKey, taskType);
  if (!embeddingsModel) {
    logger.warn(
      '[embedding] Attempted to generate an embedding without a Gemini API key. Add one in Settings -> API Keys.'
    );
    return null;
  }

  try {
    const values = await embeddingsModel.embedQuery(input);
    return normalizeVector(values);
  } catch (error) {
    const mapped = mapGeminiError(error);
    if (mapped) {
      logger.error(`[embedding] ${mapped.code}: ${mapped.message}`);
    } else {
      logger.error(`[embedding] Gemini embedding failed: ${error.message}`);
    }
    if (throwOnError) throw error;
    return null;
  }
}

module.exports = {
  getEmbedding,
  isValidEmbedding,
  normalizeVector,
  GEMINI_EMBEDDING_DIMENSIONS,
};
