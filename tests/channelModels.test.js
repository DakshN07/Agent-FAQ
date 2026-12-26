const mongoose = require('mongoose');
const Conversation = require('../models/Conversation');
const ModerationEvent = require('../models/ModerationEvent');

describe('channel sender ids in Mongoose models', () => {
  it('accepts a Telegram numeric id in externalUserId without an ObjectId cast error', () => {
    const conversation = new Conversation({
      eventId: new mongoose.Types.ObjectId(),
      userId: null,
      externalUserId: '987654321',
      platform: 'telegram',
      channelId: '-1001234567890',
      status: 'Pending',
    });

    expect(conversation.validateSync()).toBeUndefined();
    expect(conversation.userId).toBeNull();
    expect(conversation.externalUserId).toBe('987654321');
  });

  it('accepts a Discord snowflake in externalUserId', () => {
    const conversation = new Conversation({
      eventId: new mongoose.Types.ObjectId(),
      userId: null,
      externalUserId: '123456789012345678',
      platform: 'discord',
      channelId: '987654321098765432',
    });

    expect(conversation.validateSync()).toBeUndefined();
  });

  it('accepts an external sender id on moderation events without casting userId', () => {
    const event = new ModerationEvent({
      eventId: new mongoose.Types.ObjectId(),
      userId: null,
      externalUserId: '987654321',
      conversationId: new mongoose.Types.ObjectId(),
      type: 'Spam',
      text: 'buy now',
      actionTaken: 'Flagged',
    });

    expect(event.validateSync()).toBeUndefined();
    expect(event.userId).toBeNull();
    expect(event.externalUserId).toBe('987654321');
  });
});
