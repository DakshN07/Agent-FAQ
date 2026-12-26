jest.mock('telegraf', () => {
  const bot = {
    telegram: {
      getMe: jest.fn(),
      deleteWebhook: jest.fn(),
    },
    on: jest.fn(),
    catch: jest.fn(),
    launch: jest.fn(),
    stop: jest.fn(),
  };
  return { Telegraf: jest.fn(() => bot), __bot: bot };
});

const { Telegraf, __bot } = require('telegraf');
const TelegramAdapter = require('../adapters/TelegramAdapter');

describe('TelegramAdapter lifecycle', () => {
  let consoleLog;
  let consoleError;

  beforeEach(() => {
    jest.clearAllMocks();
    __bot.telegram.getMe.mockResolvedValue({
      username: 'AgentFAQ_Bot',
      can_read_all_group_messages: false,
    });
    __bot.telegram.deleteWebhook.mockResolvedValue(true);
    __bot.launch.mockReturnValue(new Promise(() => {}));
    consoleLog = jest.spyOn(console, 'log').mockImplementation(() => {});
    consoleError = jest.spyOn(console, 'error').mockImplementation(() => {});
  });

  afterEach(() => {
    consoleLog.mockRestore();
    consoleError.mockRestore();
  });

  it('verifies Telegram and clears stale webhooks before reporting online', async () => {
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
    expect(__bot.launch).toHaveBeenCalledTimes(1);
    expect(adapter.running).toBe(true);
    expect(adapter.runtimeError).toBeNull();
    expect(adapter.privacyModeEnabled).toBe(true);
  });

  it('fails init instead of logging Online when Telegram rejects the token', async () => {
    __bot.telegram.getMe.mockRejectedValue(new Error('401 Unauthorized'));

    const adapter = new TelegramAdapter('event-1', {}, { token: '123456:AAEtesttoken' }, jest.fn());

    await expect(adapter.init()).rejects.toThrow('401 Unauthorized');
    expect(__bot.launch).not.toHaveBeenCalled();
    expect(adapter.running).toBe(false);
    expect(adapter.runtimeError).toMatch(/401 Unauthorized/);
  });

  it('surfaces a polling failure and stops claiming to be running', async () => {
    let rejectLaunch;
    __bot.launch.mockReturnValue(
      new Promise((_, reject) => {
        rejectLaunch = reject;
      })
    );

    const adapter = new TelegramAdapter('event-1', {}, { token: '123456:AAEtesttoken' }, jest.fn());
    await adapter.init();
    expect(adapter.running).toBe(true);

    rejectLaunch(new Error('409 Conflict: terminated by other getUpdates request'));
    await new Promise((resolve) => setImmediate(resolve));

    expect(adapter.running).toBe(false);
    expect(adapter.runtimeError).toMatch(/polling stopped.*409 Conflict/i);
  });

  it('destroy is safe even when the bot never reached the polling phase', async () => {
    __bot.stop.mockImplementation(() => {
      throw new Error('Bot is not running!');
    });
    const adapter = new TelegramAdapter('event-1', {}, { token: '123456:AAEtesttoken' }, jest.fn());
    await adapter.init();

    await expect(adapter.destroy()).resolves.toBeUndefined();
    expect(adapter.running).toBe(false);
  });
});
