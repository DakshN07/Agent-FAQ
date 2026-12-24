/**
 * Represents the state of our multi-agent workflow
 */
const StateChannels = {
  messages: {
    value: (x, y) => x.concat(y),
    default: () => [],
  },
  conversationId: null,
  userId: null,
  eventId: null,
  platform: null,
  sentiment: null,

  // Per-event answering threshold (event faqThreshold ?? global settings)
  faqThreshold: null,

  // The acting user's own Google Gemini API key, resolved once by the caller
  // and carried through the graph so every node uses the same account. There
  // is no server-wide AI key fallback.
  geminiApiKey: null,

  // Routing & execution flags
  nextAgent: null,
  isFlagged: false,
  confidenceScore: 0.0,
  finalAnswer: null,

  // Moderation context
  spamScore: 0,
  toxicityType: null,
};

module.exports = { StateChannels };
