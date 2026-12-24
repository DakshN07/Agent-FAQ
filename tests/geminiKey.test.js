const { verifyKey } = require('../services/geminiKey');

describe('Gemini key verification', () => {
  const originalFetch = global.fetch;

  afterEach(() => {
    global.fetch = originalFetch;
    jest.restoreAllMocks();
  });

  it('verifies a key with a header (never a query-string secret)', async () => {
    global.fetch = jest.fn().mockResolvedValue({ ok: true, status: 200 });

    const result = await verifyKey('a'.repeat(32));

    expect(result).toEqual({ ok: true });
    expect(global.fetch).toHaveBeenCalledTimes(1);
    const [url, options] = global.fetch.mock.calls[0];
    expect(url).toContain('generativelanguage.googleapis.com');
    expect(url).not.toContain('a'.repeat(32));
    expect(options.headers['x-goog-api-key']).toBe('a'.repeat(32));
  });

  it('explains rejected API keys', async () => {
    global.fetch = jest.fn().mockResolvedValue({ ok: false, status: 401 });

    const result = await verifyKey('a'.repeat(32));

    expect(result).toMatchObject({ ok: false, status: 401 });
    expect(result.error).toMatch(/rejected this Gemini key/i);
  });

  it('explains HTTP 400 as an invalid/restricted key', async () => {
    global.fetch = jest.fn().mockResolvedValue({ ok: false, status: 400 });

    const result = await verifyKey('a'.repeat(32));

    expect(result).toMatchObject({ ok: false, status: 400 });
    expect(result.error).toMatch(/rejected this Gemini key/i);
  });

  it('explains HTTP 429 as a rate limit or project quota issue', async () => {
    global.fetch = jest.fn().mockResolvedValue({ ok: false, status: 429 });

    const result = await verifyKey('a'.repeat(32));

    expect(result).toMatchObject({ ok: false, status: 429 });
    expect(result.error).toMatch(/rate.?limited|quota/i);
    expect(result.error).toMatch(/Google Cloud project/i);
    expect(result.error).not.toMatch(/no limit/i);
  });

  it('explains temporary Google outages', async () => {
    global.fetch = jest.fn().mockResolvedValue({ ok: false, status: 503 });

    const result = await verifyKey('a'.repeat(32));

    expect(result).toMatchObject({ ok: false, status: 503 });
    expect(result.error).toMatch(/temporarily unavailable/i);
  });

  it('rejects implausible keys without calling Google', async () => {
    global.fetch = jest.fn();

    const result = await verifyKey('short');

    expect(result).toMatchObject({ ok: false });
    expect(global.fetch).not.toHaveBeenCalled();
  });
});
