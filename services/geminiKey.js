const logger = require('../utils/logger');

/**
 * Google Gemini API key resolution.
 *
 * Agent-FAQ is strictly bring-your-own-key (BYOK). The server never owns or
 * spends a shared Gemini key: it only stores each user's own key, encrypted,
 * and uses it when that user asks us to generate starter FAQs.
 *
 * Gemini is optional. Mistral still handles matching and answering; Gemini is
 * only used once per event to turn the organizer's description into FAQs.
 */

// Google AI Studio keys are opaque strings. Keep the shape check broad so a
// future key format is not rejected before the live verification can run.
const KEY_SHAPE = /^[A-Za-z0-9._-]{20,}$/;

const PLACEHOLDERS = new Set([
  'your_gemini_api_key',
  'your-gemini-api-key',
  'changeme',
  'none',
  'null',
  'undefined',
]);

function isPlausibleKey(key) {
  if (typeof key !== 'string') return false;
  const trimmed = key.trim();
  if (!trimmed) return false;
  if (PLACEHOLDERS.has(trimmed.toLowerCase())) return false;
  return KEY_SHAPE.test(trimmed);
}

/**
 * Verify a key against Google's Generative Language API.
 *
 * Listing models is a cheap, read-only call that proves the key is valid
 * without spending tokens. The key is sent as a header, not a query string,
 * so it does not end up in URL logs.
 *
 * @param {string} apiKey
 * @returns {Promise<{ ok: boolean, error?: string, status?: number }>}
 */
async function verifyKey(apiKey) {
  if (!isPlausibleKey(apiKey)) {
    return { ok: false, error: 'That does not look like a Google AI Studio key.' };
  }

  const controller = new AbortController();
  const timeout = setTimeout(() => controller.abort(), 15000);

  try {
    const res = await fetch(
      'https://generativelanguage.googleapis.com/v1beta/models?pageSize=1',
      {
        method: 'GET',
        signal: controller.signal,
        headers: {
          'x-goog-api-key': apiKey.trim(),
        },
      }
    );

    if (res.ok) return { ok: true };

    const status = res.status;
    if (status === 400 || status === 401 || status === 403) {
      return {
        ok: false,
        status,
        error: 'Google rejected this Gemini key. Check you copied the whole thing and that the API is enabled.',
      };
    }
    if (status === 429) {
      return {
        ok: false,
        status,
        error: 'This Gemini key hit its rate limit. Wait a moment and try again.',
      };
    }
    return { ok: false, status, error: `Google returned an unexpected error (HTTP ${status}).` };
  } catch (err) {
    if (err.name === 'AbortError') {
      return { ok: false, error: 'Google took too long to respond. Try again.' };
    }
    return { ok: false, error: `Could not reach Google: ${err.message}` };
  } finally {
    clearTimeout(timeout);
  }
}

/**
 * Resolve the Gemini key for a request. There is deliberately no server-wide
 * fallback: if the user has not saved their own key, we return null and the
 * optional FAQ-generation step is skipped.
 *
 * @param {object} [opts]
 * @param {string} [opts.userId] acting user - their stored key wins
 * @param {import('mongoose').Document} [opts.user] already-loaded user doc
 * @returns {Promise<{ key: string|null, source: 'user'|'none' }>}
 */
async function resolveGeminiKey({ userId, user } = {}) {
  let doc = user;

  if (!doc && userId) {
    try {
      const User = require('../models/User');
      doc = await User.findById(userId).select('geminiApiKey');
    } catch (err) {
      logger.error(`[geminiKey] Failed to load key for user ${userId}: ${err.message}`);
    }
  }

  if (doc && doc.geminiApiKey && doc.geminiApiKey.ciphertext) {
    const { decrypt } = require('../utils/crypto');
    const plaintext = decrypt(doc.geminiApiKey);
    if (plaintext && isPlausibleKey(plaintext)) {
      return { key: plaintext, source: 'user' };
    }
    logger.warn(`[geminiKey] Stored key for user ${doc._id} could not be decrypted; ask the user to re-enter it.`);
  }

  return { key: null, source: 'none' };
}

module.exports = { isPlausibleKey, verifyKey, resolveGeminiKey };
