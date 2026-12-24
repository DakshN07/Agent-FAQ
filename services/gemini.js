const { ChatGoogleGenerativeAI } = require('@langchain/google-genai');
const { GEMINI_CHAT_MODEL } = require('../config/ai');

/**
 * Shared Gemini chat helpers.
 *
 * Every model instance is constructed with an explicit per-user API key.
 * Passing a non-empty key also prevents @langchain/google-genai from falling
 * back to GOOGLE_API_KEY / GEMINI_API_KEY environment variables: there is no
 * server-wide AI key in this application.
 */

function requireGeminiKey(apiKey) {
  const key = typeof apiKey === 'string' ? apiKey.trim() : '';
  if (!key) {
    const err = new Error('No Gemini API key is configured. Add your own key in Settings -> API Keys.');
    err.code = 'GEMINI_KEY_MISSING';
    throw err;
  }
  return key;
}

/**
 * Build a LangChain chat model backed by the acting user's Gemini key.
 *
 * @param {object} opts
 * @param {string} opts.apiKey required per-user Gemini key
 * @param {number} [opts.temperature=0]
 * @param {boolean} [opts.json=false] request a JSON response MIME type
 * @returns {ChatGoogleGenerativeAI}
 */
function createGeminiChatModel({ apiKey, temperature = 0, json = false } = {}) {
  const key = requireGeminiKey(apiKey);

  return new ChatGoogleGenerativeAI({
    model: GEMINI_CHAT_MODEL,
    apiKey: key,
    temperature,
    ...(json ? { json: true } : {}),
  });
}

/** Extract plain text from an AIMessage.content value (string or content parts). */
function extractMessageText(content) {
  if (typeof content === 'string') return content;
  if (Array.isArray(content)) {
    return content
      .map((part) => {
        if (typeof part === 'string') return part;
        if (part && typeof part.text === 'string') return part.text;
        return '';
      })
      .join('');
  }
  if (content && typeof content.text === 'string') return content.text;
  return '';
}

/** Best-effort HTTP status extraction from Google/LangChain error shapes. */
function getGeminiErrorStatus(error) {
  if (!error) return null;

  const direct = [
    error.status,
    error.statusCode,
    error.response?.status,
    error.cause?.status,
    error.error?.code,
  ];
  for (const candidate of direct) {
    const value = Number(candidate);
    if (Number.isInteger(value) && value >= 400 && value < 600) return value;
  }

  const raw = [
    error.message,
    error.error?.message,
    error.response?.data?.error?.message,
    error.cause?.message,
  ]
    .filter((part) => typeof part === 'string' && part)
    .join(' ');

  const bracket = raw.match(/\[(4\d{2}|5\d{2})(?:\s|\])/);
  if (bracket) return Number(bracket[1]);

  const labelled = raw.match(/\b(?:status|code)\s*[:=]\s*"?(\d{3})\b/i);
  if (labelled && Number(labelled[1]) >= 400 && Number(labelled[1]) < 600) {
    return Number(labelled[1]);
  }

  return null;
}

/**
 * Translate a provider error into an actionable API response.
 * Returns null when the error does not look like a Gemini/provider failure.
 *
 * @returns {{ statusCode: number, code: string, message: string } | null}
 */
function mapGeminiError(error) {
  if (!error) return null;

  if (error.code === 'GEMINI_KEY_MISSING') {
    return {
      statusCode: 503,
      code: 'GEMINI_KEY_MISSING',
      message: 'No Gemini API key is configured. Add your own key in Settings -> API Keys.',
    };
  }

  const status = getGeminiErrorStatus(error);
  const raw = [
    error.message,
    error.error?.message,
    error.error?.status,
    error.cause?.message,
  ]
    .filter((part) => typeof part === 'string' && part)
    .join(' ');

  const rateLimited =
    status === 429 || /RESOURCE_EXHAUSTED|quota|rate[\s-]?limit|too many requests/i.test(raw);
  if (rateLimited) {
    return {
      statusCode: 429,
      code: 'GEMINI_RATE_LIMITED',
      message:
        "Gemini's rate limit or quota was reached for this API key's Google Cloud project. " +
        'Wait and try again, or review the limits and billing for that project in Google AI Studio.',
    };
  }

  const invalidKey =
    status === 401 || status === 403 || /API_KEY_INVALID|API key not valid|invalid api key/i.test(raw);
  if (invalidKey) {
    return {
      statusCode: 502,
      code: 'GEMINI_KEY_INVALID',
      message:
        'Google rejected the configured Gemini API key. Re-enter a valid key in Settings -> API Keys.',
    };
  }

  if (status === 400) {
    return {
      statusCode: 502,
      code: 'GEMINI_REQUEST_REJECTED',
      message:
        'Google rejected the Gemini request. Re-check your key and model access in Google AI Studio.',
    };
  }

  if (status === 404) {
    return {
      statusCode: 502,
      code: 'GEMINI_MODEL_UNAVAILABLE',
      message:
        'The configured Gemini model is not available for this key. Check your Google AI Studio access and try again.',
    };
  }

  if (status === 500 || status === 502 || status === 503 || status === 504) {
    return {
      statusCode: 503,
      code: 'GEMINI_UNAVAILABLE',
      message: `Gemini is temporarily unavailable (HTTP ${status}). Wait a moment and try again.`,
    };
  }

  if (error.name === 'AbortError' || status === 408 || /timed?\s*out|aborted/i.test(raw)) {
    return {
      statusCode: 504,
      code: 'GEMINI_TIMEOUT',
      message: 'Gemini took too long to respond. Try again shortly.',
    };
  }

  return null;
}

/** Short safe detail for server logs (never includes API keys). */
function describeGeminiError(error) {
  const mapped = mapGeminiError(error);
  if (mapped) return `${mapped.code}: ${mapped.message}`;
  const message = error?.message || String(error || 'Unknown error');
  return message.slice(0, 300);
}

/**
 * Message sent back to channel end-users (Discord/Telegram) when Gemini is
 * unavailable. Keep operational details (keys, quotas, billing) in server logs.
 */
function channelMessageForGeminiError(mapped) {
  if (mapped?.code === 'GEMINI_RATE_LIMITED') {
    return "I'm temporarily limited by the AI provider's quota. Please try again in a minute or contact the event organizer.";
  }
  if (mapped?.code === 'GEMINI_KEY_MISSING' || mapped?.code === 'GEMINI_KEY_INVALID') {
    return "This workspace's AI assistant isn't configured yet. Please contact the event organizer.";
  }
  return 'The AI assistant is temporarily unavailable. Please try again shortly or contact the event organizer.';
}

module.exports = {
  requireGeminiKey,
  createGeminiChatModel,
  extractMessageText,
  getGeminiErrorStatus,
  mapGeminiError,
  describeGeminiError,
  channelMessageForGeminiError,
};
