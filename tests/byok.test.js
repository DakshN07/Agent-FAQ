const { resolveMistralKey } = require('../services/mistralKey');
const { resolveGeminiKey } = require('../services/geminiKey');

/**
 * Regression guard for the product rule: AI usage must always be billed to the
 * acting user. The server must never silently fall back to an operator-owned
 * key from the environment.
 */
describe('BYOK key resolution', () => {
  const originalMistral = process.env.MISTRAL_API_KEY;
  const originalGemini = process.env.GEMINI_API_KEY;

  afterEach(() => {
    if (originalMistral === undefined) delete process.env.MISTRAL_API_KEY;
    else process.env.MISTRAL_API_KEY = originalMistral;

    if (originalGemini === undefined) delete process.env.GEMINI_API_KEY;
    else process.env.GEMINI_API_KEY = originalGemini;
  });

  it('does not use a shared MISTRAL_API_KEY when the user has none', async () => {
    process.env.MISTRAL_API_KEY = 'dummy_shared_mistral_key_1234567890';

    await expect(resolveMistralKey({})).resolves.toEqual({ key: null, source: 'none' });
  });

  it('does not use a shared GEMINI_API_KEY when the user has none', async () => {
    process.env.GEMINI_API_KEY = 'dummy-shared-gemini-key-1234567890';

    await expect(resolveGeminiKey({})).resolves.toEqual({ key: null, source: 'none' });
  });
});
