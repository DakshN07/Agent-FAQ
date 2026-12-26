/**
 * Discord adapter lifecycle.
 *
 * Discord OAuth only installs the shared operator bot and returns a guild id;
 * the gateway token comes from DISCORD_TOKEN. These tests mock discord.js to
 * verify that multiple events share one gateway connection and that every
 * incoming message is scoped to the guild connected to that event.
 */

jest.mock('discord.js', () => {
  const EventEmitter = require('events');

  class FakeClient extends EventEmitter {
    constructor(options) {
      super();
      this.options = options;
      this.user = { tag: 'AgentFAQ#0001' };
      this.login = jest.fn(async () => 'ok');
      this.destroy = jest.fn(async () => {});
      this.channels = { fetch: jest.fn(async () => null) };
      this.users = { fetch: jest.fn(async () => null) };
      FakeClient.instances.push(this);
    }
  }
  FakeClient.instances = [];

  return {
    Client: FakeClient,
    GatewayIntentBits: {
      Guilds: 1,
      GuildMessages: 2,
      MessageContent: 3,
      DirectMessages: 4,
    },
  };
});

const flush = () => new Promise((resolve) => setImmediate(resolve));

function message({ guildId, channelId = 'channel-1', userId = 'user-1', content = 'hello' }) {
  return {
    guild: guildId ? { id: guildId } : null,
    channel: { id: channelId },
    author: { id: userId, bot: false },
    content,
  };
}

describe('DiscordAdapter shared gateway', () => {
  let DiscordAdapter;
  let FakeClient;

  beforeEach(() => {
    jest.resetModules();
    process.env.DISCORD_TOKEN = 'shared-bot-token';
    const discord = require('discord.js');
    FakeClient = discord.Client;
    FakeClient.instances.length = 0;
    DiscordAdapter = require('../adapters/DiscordAdapter');
  });

  afterEach(() => {
    delete process.env.DISCORD_TOKEN;
  });

  it('shares one login across events and routes messages by guild id', async () => {
    const eventA = [];
    const eventB = [];

    const a = new DiscordAdapter(
      'event-a',
      { allowedChannelIds: [] },
      { token: 'old-oauth-token', guildId: 'guild-a' },
      async (msg) => eventA.push(msg)
    );
    const b = new DiscordAdapter(
      'event-b',
      { allowedChannelIds: [] },
      { token: 'old-oauth-token', guildId: 'guild-b' },
      async (msg) => eventB.push(msg)
    );

    await Promise.all([a.init(), b.init()]);

    expect(FakeClient.instances).toHaveLength(1);
    const client = FakeClient.instances[0];
    expect(client.login).toHaveBeenCalledTimes(1);
    expect(client.login).toHaveBeenCalledWith('shared-bot-token');

    client.emit('messageCreate', message({ guildId: 'guild-a', content: 'question for A' }));
    await flush();
    expect(eventA).toHaveLength(1);
    expect(eventA[0]).toMatchObject({
      eventId: 'event-a',
      sourcePlatform: 'discord',
      guildId: 'guild-a',
      text: 'question for A',
    });
    expect(eventB).toHaveLength(0);

    client.emit('messageCreate', message({ guildId: 'guild-b', content: 'question for B' }));
    client.emit('messageCreate', message({ guildId: null, content: 'a DM' }));
    await flush();
    expect(eventB).toHaveLength(1);
    expect(eventB[0].text).toBe('question for B');
    expect(eventA).toHaveLength(1);

    await a.destroy();
    expect(client.destroy).not.toHaveBeenCalled();
    await b.destroy();
    expect(client.destroy).toHaveBeenCalledTimes(1);
  });

  it('rejects a saved connection that has no guild id', async () => {
    const adapter = new DiscordAdapter(
      'event-a',
      {},
      { token: 'shared-bot-token' },
      async () => {}
    );

    await expect(adapter.init()).rejects.toThrow(/missing its server id/i);
    expect(FakeClient.instances).toHaveLength(0);
  });

  it('rejects when no bot token is available', async () => {
    delete process.env.DISCORD_TOKEN;
    const adapter = new DiscordAdapter(
      'event-a',
      {},
      { guildId: 'guild-a' },
      async () => {}
    );

    await expect(adapter.init()).rejects.toThrow(/bot token/i);
    expect(FakeClient.instances).toHaveLength(0);
  });
});
