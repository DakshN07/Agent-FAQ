jest.mock('telegraf', () => {
  const bot = {
    telegram: {
      getMe: jest.fn(),
      deleteWebhook: jest.fn(),
      callApi: jest.fn(),
      sendMessage: jest.fn(),
    },
    on: jest.fn(),
    catch: jest.fn(),
    handleUpdate: jest.fn(),
  };
  return { Telegraf: jest.fn(() => bot), __bot: bot };
});

const { Telegraf, __bot } = require('telegraf');
const TelegramAdapter = require('../adapters/TelegramAdapter');

/** Make getUpdates hang until the test resolves/rejects it or the poll aborts. */
function deferPolls() {
  const pending = [];
  __bot.telegram.callApi.mockImplementation((method, payload, options = {}) => {
    return new Promise((resolve, reject) => {
      pending.push({ method, payload, resolve, reject, signal: options.signal });
      const abort = () => {
        const err = new Error('Aborted');
        err.name = 'AbortError';
        reject(err);
      };
      if (options.signal?.aborted) return abort();
      options.signal?.addEventListener('abort', abort, { once: true });
    });
  });
  return pending;
}

describe('TelegramAdapter lifecycle', () => {
  let consoleLog;
  let consoleError;
  let pending;

  beforeEach(() => {
    jest.clearAllMocks();
    __bot.telegram.getMe.mockResolvedValue({
      username: 'AgentFAQ_Bot',
      can_read_all_group_messages: false,
    });
    __bot.telegram.deleteWebhook.mockResolvedValue(true);
    __bot.handleUpdate.mockResolvedValue(undefined);
    pending = deferPolls();
    consoleLog = jest.spyOn(console, 'log').mockImplementation(() => {});
    consoleError = jest.spyOn(console, 'error').mockImplementation(() => {});
  });

  afterEach(() => {
    consoleLog.mockRestore();
    consoleError.mockRestore();
  });

  it('verifies Telegram, clears stale webhooks, and starts long polling', async () => {
    const adapter = new TelegramAdapter(
      'event-1',
      { allowedChannelIds: [] },
      { token: '123456:AAEtesttoken' },
      jest.fn()
    );

    await adapter.init();

    expect(Telegraf).toHaveBeenCalledWith('123456:AAEtesttoken');
    expect(__bot.telegram.getMe).toHaveBeenCalledTimes(1);
    expect(__bot.telegram.deleteWebhook).toHaveBeenCalledWith({ drop_pending_updates: false });
    expect(pending).toHaveLength(1);
    expect(pending[0].method).toBe('getUpdates');
    expect(pending[0].payload).toMatchObject({
      timeout: 25,
      offset: 0,
      allowed_updates: ['message', 'edited_message'],
    });
    expect(adapter.running).toBe(true);
    expect(adapter.runtimeError).toBeNull();
    expect(adapter.privacyModeEnabled).toBe(true);

    await adapter.destroy();
  });

  it('fails init instead of reporting online when Telegram rejects the token', async () => {
    __bot.telegram.getMe.mockRejectedValue(new Error('401 Unauthorized'));

    const adapter = new TelegramAdapter('event-1', {}, { token: '123456:AAEtesttoken' }, jest.fn());

    await expect(adapter.init()).rejects.toThrow('401 Unauthorized');
    expect(pending).toHaveLength(0);
    expect(adapter.running).toBe(false);
    expect(adapter.runtimeError).toMatch(/401 Unauthorized/);
  });

  it('forwards Telegram messages with the originating chat id', async () => {
    const onMessage = jest.fn();
    const adapter = new TelegramAdapter(
      'event-1',
      { allowedChannelIds: [] },
      { token: '123456:AAEtesttoken' },
      onMessage
    );
    await adapter.init();

    const messageHandler = __bot.on.mock.calls.find(([event]) => event === 'message')[1];
    const original = { message_id: 5, text: 'When is the event?' };
    await messageHandler({
      message: original,
      chat: { id: -1001234567 },
      from: { id: 987654 },
    });

    expect(onMessage).toHaveBeenCalledWith({
      eventId: 'event-1',
      sourcePlatform: 'telegram',
      channelId: '-1001234567',
      userId: '987654',
      text: 'When is the event?',
      originalPayload: original,
    });

    await adapter.destroy();
  });

  it('handles incoming updates and advances the Telegram offset', async () => {
    const adapter = new TelegramAdapter('event-1', {}, { token: '123456:AAEtesttoken' }, jest.fn());
    await adapter.init();

    pending[0].resolve([{ update_id: 41 }, { update_id: 42 }]);
    await new Promise((resolve) => setImmediate(resolve));

    expect(__bot.handleUpdate).toHaveBeenCalledTimes(2);
    expect(__bot.handleUpdate).toHaveBeenCalledWith({ update_id: 41 });
    expect(__bot.handleUpdate).toHaveBeenCalledWith({ update_id: 42 });
    expect(adapter.lastUpdateAt).toBeInstanceOf(Date);
    expect(pending).toHaveLength(2);
    expect(pending[1].payload.offset).toBe(43);

    await adapter.destroy();
  });

  it('surfaces a fatal polling failure and stops claiming to be running', async () => {
    const adapter = new TelegramAdapter('event-1', {}, { token: '123456:AAEtesttoken' }, jest.fn());
    await adapter.init();
    expect(adapter.running).toBe(true);

    const err = new Error('409 Conflict: terminated by other getUpdates request');
    err.code = 409;
    pending[0].reject(err);
    await new Promise((resolve) => setImmediate(resolve));

    expect(adapter.running).toBe(false);
    expect(adapter.runtimeError).toMatch(/polling stopped.*409 Conflict/i);
  });

  it('logs transient network failures, retries, and still stops cleanly', async () => {
    const adapter = new TelegramAdapter('event-1', {}, { token: '123456:AAEtesttoken' }, jest.fn());
    await adapter.init();

    pending[0].reject(new Error('FetchError: network unreachable'));
    await new Promise((resolve) => setImmediate(resolve));

    expect(adapter.running).toBe(true);
    expect(adapter.runtimeError).toMatch(/poll failed.*network unreachable/i);

    await expect(adapter.destroy()).resolves.toBeUndefined();
    expect(adapter.running).toBe(false);
  });
});
