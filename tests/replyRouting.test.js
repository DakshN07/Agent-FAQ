/**
 * Reply routing guarantees.
 *
 * A message that arrives from one app must be answered through that same app's
 * adapter, in the same channel/chat it came from — never broadcast to another
 * connected platform (or another user's chat on that platform).
 */

jest.mock('../models/Conversation', () => ({
  findOne: jest.fn(),
  create: jest.fn(),
}));
jest.mock('../models/Message', () => ({ create: jest.fn() }));
jest.mock('../models/Event', () => ({ findById: jest.fn() }));
jest.mock('../utils/storage', () => ({ getSettings: jest.fn() }));
jest.mock('../services/mistralKey', () => ({ resolveMistralKey: jest.fn() }));
jest.mock('../services/langgraph/workflow', () => ({ createSupportWorkflow: jest.fn() }));

const Conversation = require('../models/Conversation');
const Message = require('../models/Message');
const Event = require('../models/Event');
const { getSettings } = require('../utils/storage');
const { resolveMistralKey } = require('../services/mistralKey');
const { createSupportWorkflow } = require('../services/langgraph/workflow');
const integrationManager = require('../services/IntegrationManager');

beforeEach(() => {
  jest.clearAllMocks();

  Conversation.findOne.mockResolvedValue(null);
  Conversation.create.mockImplementation(async () => ({
    _id: 'conv-1',
    status: 'Pending',
    save: jest.fn().mockResolvedValue(undefined),
  }));
  Message.create.mockResolvedValue({});
  Event.findById.mockReturnValue({
    lean: () => Promise.resolve({ managerId: 'owner-1', faqThreshold: 0.85 }),
  });
  getSettings.mockResolvedValue({ similarityThreshold: 0.85 });
  resolveMistralKey.mockResolvedValue({ key: 'test-key' });
  createSupportWorkflow.mockReturnValue({
    invoke: jest.fn().mockResolvedValue({
      finalAnswer: 'The answer',
      isFlagged: false,
      confidenceScore: 0.95,
    }),
  });

  integrationManager.adapters.clear();
});

afterEach(() => {
  integrationManager.adapters.clear();
});

describe('reply routing', () => {
  it('sends a Telegram reply only to the originating Telegram chat', async () => {
    const telegram = { sendMessage: jest.fn().mockResolvedValue(undefined) };
    const discord = { sendMessage: jest.fn().mockResolvedValue(undefined) };
    integrationManager.adapters.set('event-1:telegram', telegram);
    integrationManager.adapters.set('event-1:discord', discord);

    const result = await integrationManager.handleIncomingMessage({
      eventId: 'event-1',
      sourcePlatform: 'telegram',
      channelId: 'tg-chat-777',
      userId: 'tg-user-42',
      text: 'How do I reset my password?',
    });

    expect(result.answer).toBe('The answer');
    expect(telegram.sendMessage).toHaveBeenCalledTimes(1);
    expect(telegram.sendMessage).toHaveBeenCalledWith('tg-chat-777', 'The answer');
    expect(discord.sendMessage).not.toHaveBeenCalled();
  });

  it('sends a Discord reply only to the originating Discord channel', async () => {
    const telegram = { sendMessage: jest.fn().mockResolvedValue(undefined) };
    const discord = { sendMessage: jest.fn().mockResolvedValue(undefined) };
    integrationManager.adapters.set('event-1:telegram', telegram);
    integrationManager.adapters.set('event-1:discord', discord);

    const result = await integrationManager.handleIncomingMessage({
      eventId: 'event-1',
      sourcePlatform: 'discord',
      channelId: 'discord-channel-123',
      userId: 'discord-user-99',
      text: 'Where is the schedule?',
    });

    expect(result.answer).toBe('The answer');
    expect(discord.sendMessage).toHaveBeenCalledTimes(1);
    expect(discord.sendMessage).toHaveBeenCalledWith('discord-channel-123', 'The answer');
    expect(telegram.sendMessage).not.toHaveBeenCalled();
  });

  it('does not send anywhere if the originating platform is not connected', async () => {
    const telegram = { sendMessage: jest.fn().mockResolvedValue(undefined) };
    integrationManager.adapters.set('event-1:telegram', telegram);

    await integrationManager.handleIncomingMessage({
      eventId: 'event-1',
      sourcePlatform: 'discord',
      channelId: 'discord-channel-123',
      userId: 'discord-user-99',
      text: 'Anyone there?',
    });

    expect(telegram.sendMessage).not.toHaveBeenCalled();
  });
});
