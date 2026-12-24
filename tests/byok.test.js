const { resolveGeminiKey } = require('../services/geminiKey');
const { createGeminiChatModel } = require('../services/gemini');
const { getEmbedding } = require('../services/embedding');

/**
 * Regression guard for the product rule: AI usage must always be billed to the
 * acting user. The server must never silently fall back to an operator-owned
 * key from the environment (for either chat or embeddings).
 */
describe('BYOK key resolution', () => {
  const originalGemini = process.env.GEMINI_API_KEY;
  const originalGoogle = process.env.GOOGLE_API_KEY;

  afterEach(() => {
    if (originalGemini === undefined) delete process.env.GEMINI_API_KEY;
    else process.env.GEMINI_API_KEY = originalGemini;

    if (originalGoogle === undefined) delete process.env.GOOGLE_API_KEY;
    else process.env.GOOGLE_API_KEY = originalGoogle;
  });

  it('does not use a shared GEMINI_API_KEY when the user has none', async () => {
    process.env.GEMINI_API_KEY = 'dummy-shared-gemini-key-1234567890';

    await expect(resolveGeminiKey({})).resolves.toEqual({ key: null, source: 'none' });
  });

  it('does not use a shared GOOGLE_API_KEY for chat or embeddings', async () => {
    process.env.GOOGLE_API_KEY = 'dummy-shared-google-key-1234567890';

    expect(() => createGeminiChatModel({ apiKey: '' })).toThrow(/No Gemini API key is configured/i);
    await expect(getEmbedding('Hello', { apiKey: '' })).resolves.toBeNull();
  });
});
