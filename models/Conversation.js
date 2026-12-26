const mongoose = require('mongoose');

const ConversationSchema = new mongoose.Schema({
  eventId: { type: mongoose.Schema.Types.ObjectId, ref: 'Event', required: true },
  // Internal Agent-FAQ account, when a conversation belongs to a registered
  // user. Channel messages (Discord / Telegram / Slack / web widget) are keyed
  // by the platform's own user id instead; that value is not a Mongo ObjectId
  // and must never be written into this field.
  userId: { type: mongoose.Schema.Types.ObjectId, ref: 'User', default: null },
  // Platform-native sender id (Telegram numeric id, Discord snowflake, etc.).
  externalUserId: { type: String, default: null },
  platform: { type: String, enum: ['discord', 'slack', 'telegram', 'web'], required: true },
  channelId: { type: String, required: true }, // Platform specific channel or session ID
  status: { type: String, enum: ['Answered', 'Pending', 'Needs Review', 'Escalated', 'Spam'], default: 'Pending' },
  sentiment: { type: String, enum: ['positive', 'neutral', 'negative'], default: 'neutral' },
  lastMessageAt: { type: Date, default: Date.now },
  createdAt: { type: Date, default: Date.now },
});

module.exports = mongoose.models.Conversation || mongoose.model('Conversation', ConversationSchema);
