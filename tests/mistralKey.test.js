const { verifyKey } = require('../services/mistralKey');

describe('Mistral key verification', () => {
  const originalFetch = global.fetch;

  afterEach(() => {
    global.fetch = originalFetch;
    jest.restoreAllMocks();
  });

  it('explains HTTP 402 as missing Mistral credits/billing', async () => {
    global.fetch = jest.fn().mockResolvedValue({ ok: false, status: 402 });

    const result = await verifyKey('a'.repeat(32));

    expect(result).toMatchObject({ ok: false, status: 402 });
    expect(result.error).toMatch(/pay-as-you-go|prepaid credits/i);
    expect(result.error).toContain('2314');
  });

  it('explains rejected API keys', async () => {
    global.fetch = jest.fn().mockResolvedValue({ ok: false, status: 401 });

    const result = await verifyKey('a'.repeat(32));

    expect(result).toMatchObject({ ok: false, status: 401 });
    expect(result.error).toMatch(/rejected this key/i);
  });

  it('rejects implausible keys without calling Mistral', async () => {
    global.fetch = jest.fn();

    const result = await verifyKey('short');

    expect(result).toMatchObject({ ok: false });
    expect(global.fetch).not.toHaveBeenCalled();
  });
});
