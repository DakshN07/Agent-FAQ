const { mapGeminiError, createGeminiChatModel } = require('../services/gemini');
const { getEmbedding, normalizeVector } = require('../services/embedding');
const { GEMINI_EMBEDDING_DIMENSIONS } = require('../config/ai');

describe('Gemini provider helpers', () => {
  it('maps quota/rate-limit failures to an actionable 429 (no shared-key claim)', () => {
    const error = Object.assign(new Error('[GoogleGenerativeAI Error]: [429 Too Many Requests]'), {
      status: 429,
    });

    const mapped = mapGeminiError(error);

    expect(mapped).toMatchObject({ statusCode: 429, code: 'GEMINI_RATE_LIMITED' });
    expect(mapped.message).toMatch(/rate limit or quota/i);
    expect(mapped.message).toMatch(/Google Cloud project/i);
    expect(mapped.message).not.toMatch(/no limit/i);
  });

  it('maps invalid keys to a clear 502', () => {
    const mapped = mapGeminiError(
      Object.assign(new Error('API key not valid'), { status: 400 })
    );
    expect(mapped).toMatchObject({ statusCode: 502, code: 'GEMINI_KEY_INVALID' });
  });

  it('maps temporary outages to 503', () => {
    const mapped = mapGeminiError(
      Object.assign(new Error('Service unavailable'), { status: 503 })
    );
    expect(mapped).toMatchObject({ statusCode: 503, code: 'GEMINI_UNAVAILABLE' });
  });

  it('refuses to construct a chat model without a per-user key', () => {
    expect(() => createGeminiChatModel({ apiKey: '' })).toThrow(/GEMINI_KEY_MISSING|No Gemini API key/i);
  });

  it('normalizes embeddings to a 768-dim unit vector', async () => {
    const normalized = normalizeVector(new Array(GEMINI_EMBEDDING_DIMENSIONS).fill(2));
    const magnitude = Math.sqrt(normalized.reduce((sum, value) => sum + value * value, 0));
    expect(normalized).toHaveLength(GEMINI_EMBEDDING_DIMENSIONS);
    expect(magnitude).toBeCloseTo(1, 10);

    const embedding = await getEmbedding('How do I register?', { apiKey: 'test-key-12345678901234567890' });
    expect(embedding).toHaveLength(GEMINI_EMBEDDING_DIMENSIONS);
    expect(embedding[0]).toBeCloseTo(1, 10);
  });

  it('rejects embeddings with an unexpected dimension', () => {
    expect(() => normalizeVector([1, 2, 3])).toThrow(/unexpected embedding size/i);
  });
});
