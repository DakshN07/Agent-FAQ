const { SystemMessage, HumanMessage } = require('@langchain/core/messages');
const { createGeminiChatModel, extractMessageText, describeGeminiError } = require('../../gemini');
const Analytics = require('../../../models/Analytics');
const logger = require('../../../utils/logger');

const analyticsPrompt = (data) => `You are an analytics agent for a customer support platform.
An admin has asked a question about the platform's support activity.
Use the following raw JSON data to answer their question clearly and concisely.

Raw Data:
${data}`;

async function analyticsNode(state) {
  const model = createGeminiChatModel({
    apiKey: state.geminiApiKey,
    temperature: 0,
  });
  const messages = state.messages;
  const lastMessage = messages[messages.length - 1];

  try {
    // Fetch recent analytics from DB
    const recentAnalytics = await Analytics.find({ eventId: state.eventId })
      .sort({ date: -1 })
      .limit(30)
      .lean();

    const response = await model.invoke([
      new SystemMessage(analyticsPrompt(JSON.stringify(recentAnalytics))),
      new HumanMessage(lastMessage.content),
    ]);

    return {
      finalAnswer: extractMessageText(response.content),
      confidenceScore: 1.0, // Always high confidence for analytics since it's admin facing
    };
  } catch (err) {
    logger.error(`[analytics_agent] Gemini analytics request failed for event ${state.eventId}: ${describeGeminiError(err)}`);
    // Let callers map Gemini quota/rate-limit failures to a clear error.
    throw err;
  }
}

module.exports = { analyticsNode };
