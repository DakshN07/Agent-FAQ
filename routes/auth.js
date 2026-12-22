const express = require('express');
const router = express.Router();
const jwt = require('jsonwebtoken');
const User = require('../models/User');
const Event = require('../models/Event');
const config = require('../config/env');
const logger = require('../utils/logger');

const JWT_SECRET = config.jwt.secret;
const { authenticate } = require('../middleware/auth');
const { createAuthLimiter } = require('../middleware/authLimiter');
const validate = require('../middleware/validate');
const authValidation = require('../validations/auth.validation');
const redisClient = require('../libs/redis');
const tokenService = require('../services/tokenService');

// Brute-force protection specifically for credential endpoints.
const loginLimiter = createAuthLimiter({ max: 10 });
const passwordLimiter = createAuthLimiter({ max: 5, message: 'Too many password attempts. Please try again in 15 minutes.' });

// GET /api/auth/me
router.get('/me', authenticate, async (req, res) => {
  try {
    // Cached copies are only written by this route, and we deliberately strip
    // the (select:false) Mistral/Gemini keys plus anything else sensitive before
    // caching, so the cached payload is safe to serve verbatim.
    const cacheKey = `user:${req.user.id}`;
    if (redisClient) {
      const cachedUser = await redisClient.get(cacheKey);
      if (cachedUser) {
        return res.json(JSON.parse(cachedUser));
      }
    }

    // mistralApiKey and geminiApiKey carry `select: false` in the schema, so
    // they are never returned even if we forget to exclude them.
    const user = await User.findById(req.user.id).select('-password');

    if (redisClient && user) {
      await redisClient.setEx(cacheKey, 3600, JSON.stringify(user));
    }

    res.json(user);
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

// PUT /api/auth/me
router.put('/me', authenticate, validate(authValidation.updateMe), async (req, res) => {
  try {
    const { phoneNumber, linkedinProfile } = req.body;
    const user = await User.findByIdAndUpdate(req.user.id, { phoneNumber, linkedinProfile }, { new: true }).select('-password');
    
    // Invalidate cache
    if (redisClient) {
      await redisClient.del(`user:${req.user.id}`);
    }
    
    res.json(user);
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

/**
 * @swagger
 * /api/auth/register:
 *   post:
 *     summary: Register a new user
 *     tags: [Auth]
 *     requestBody:
 *       required: true
 *       content:
 *         application/json:
 *           schema:
 *             type: object
 *             required:
 *               - username
 *               - email
 *               - password
 *             properties:
 *               username:
 *                 type: string
 *               email:
 *                 type: string
 *               password:
 *                 type: string
 *     responses:
 *       201:
 *         description: User created
 *       400:
 *         description: Validation error
 */
/** Unique 6-character invite code for a freshly created workspace. */
const generateInviteCode = async () => {
  for (let attempt = 0; attempt < 10; attempt++) {
    const code = Math.random().toString(36).substring(2, 8).toUpperCase();
    const existing = await Event.findOne({ inviteCode: code }).select('_id');
    if (!existing) return code;
  }
  return `${Date.now().toString(36).slice(-6)}`.toUpperCase();
};

// POST /api/auth/register
router.post('/register', validate(authValidation.register), async (req, res) => {
  try {
    const { username, email, password, orgName, onboarding, role } = req.body;

    const existingUser = await User.findOne({ $or: [{ email }, { username }] });
    if (existingUser) {
      return res.status(400).json({ error: 'User already exists' });
    }

    const workspaceName =
      (orgName || onboarding?.orgName || '').trim() || `${username}'s workspace`;
    const isOrgSignup = Boolean(orgName || onboarding);
    const user = new User({
      username,
      email,
      password,
      role: role || (isOrgSignup ? 'admin' : 'user'),
      organizationName: workspaceName,
    });
    await user.save();

    // Every account starts with a workspace so the dashboard is usable
    // immediately. Without this, a new user landed on an empty dashboard with
    // no active event and every integration endpoint 404'd.
    let event = null;
    try {
      event = await Event.create({
        name: workspaceName,
        description: onboarding?.buildingType ? `${onboarding.buildingType} support workspace` : '',
        managerId: user._id,
        inviteCode: await generateInviteCode(),
        preferences: {
          buildingType: onboarding?.buildingType || '',
          channels: Array.isArray(onboarding?.channels) ? onboarding.channels : [],
          expectedMessages: onboarding?.expectedMessages || '',
          aiGoals: Array.isArray(onboarding?.aiGoals) ? onboarding.aiGoals : [],
        },
      });
    } catch (eventErr) {
      // Do not fail the account because workspace creation hiccuped; the user
      // can create one from the dashboard.
      logger.error(`[auth] Could not create default workspace for ${user._id}: ${eventErr.message}`);
    }

    const { accessToken, refreshToken } = await tokenService.issueSession(user);
    tokenService.setRefreshCookie(res, refreshToken);

    res.status(201).json({
      token: accessToken,
      user: {
        id: user._id,
        username: user.username,
        email: user.email,
        role: user.role,
        org: user.organizationName || workspaceName,
      },
      event,
    });
  } catch (error) {
    res.status(500).json({ error: error.message });
  }
});

/**
 * @swagger
 * /api/auth/login:
 *   post:
 *     summary: Log in a user
 *     tags: [Auth]
 *     requestBody:
 *       required: true
 *       content:
 *         application/json:
 *           schema:
 *             type: object
 *             required:
 *               - email
 *               - password
 *             properties:
 *               email:
 *                 type: string
 *               password:
 *                 type: string
 *     responses:
 *       200:
 *         description: Login successful
 *       401:
 *         description: Invalid credentials
 */
// POST /api/auth/login
router.post('/login', loginLimiter, validate(authValidation.login), async (req, res) => {
  try {
    const { email, password } = req.body;

    const user = await User.findOne({ email });
    if (!user) {
      return res.status(401).json({ error: 'Invalid credentials' });
    }

    const isMatch = await user.comparePassword(password);
    if (!isMatch) {
      return res.status(401).json({ error: 'Invalid credentials' });
    }

    const { accessToken, refreshToken } = await tokenService.issueSession(user);
    tokenService.setRefreshCookie(res, refreshToken);

    res.json({
      token: accessToken,
      user: {
        id: user._id,
        username: user.username,
        email: user.email,
        role: user.role,
        org: user.organizationName || '',
      },
    });
  } catch (error) {
    res.status(500).json({ error: error.message });
  }
});

// POST /api/auth/accept-invite
router.post('/accept-invite', validate(authValidation.acceptInvite), async (req, res) => {
  try {
    const { token, name, password } = req.body;

    // Verify and decode the invite token (signed by config.jwt.secret)
    let payload;
    try {
      payload = jwt.verify(token, JWT_SECRET);
    } catch {
      return res.status(400).json({ error: 'Invalid or expired invitation token' });
    }

    const { email, eventId } = payload;
    if (!email || !eventId) {
      return res.status(400).json({ error: 'Invitation token is malformed' });
    }

    // Look up the pending invite
    const EventMember = require('../models/EventMember');
    const member = await EventMember.findOne({ eventId, email, status: 'Pending' });
    if (!member) {
      return res.status(400).json({ error: 'No pending invitation found for this email' });
    }

    // Reject if email is already registered (must not silently overwrite an account)
    const existingUser = await User.findOne({ email });
    if (existingUser) {
      return res.status(409).json({ error: 'An account already exists for this email. Please sign in instead.' });
    }

    const user = new User({ username: name || email.split('@')[0], email, password });
    await user.save();

    member.userId = user._id;
    member.status = 'Active';
    await member.save();

    const { accessToken, refreshToken } = await tokenService.issueSession(user);
    tokenService.setRefreshCookie(res, refreshToken);

    res.status(201).json({ token: accessToken, user: { id: user._id, username: user.username, email: user.email } });
  } catch (error) {
    res.status(500).json({ error: error.message });
  }
});

// POST /api/auth/refresh — rotate the refresh token into a fresh access token
router.post('/refresh', validate(authValidation.refresh), async (req, res) => {
  try {
    const refreshToken = tokenService.refreshTokenFromRequest(req);
    if (!refreshToken) {
      return res.status(401).json({ error: 'No refresh token provided' });
    }

    const result = await tokenService.refreshAccessToken(refreshToken);
    if (!result.ok) {
      return res.status(401).json({ error: 'Invalid or expired session' });
    }

    // Rotated refresh token goes back into the httpOnly cookie.
    tokenService.setRefreshCookie(res, result.refreshToken);
    res.json({ token: result.accessToken });
  } catch (error) {
    res.status(500).json({ error: error.message });
  }
});

// POST /api/auth/logout — revoke the refresh session and clear the cookie
router.post('/logout', async (req, res) => {
  const refreshToken = tokenService.refreshTokenFromRequest(req);
  if (refreshToken) {
    await tokenService.revokeSession(refreshToken).catch(() => {});
  }
  tokenService.clearRefreshCookie(res);
  res.json({ message: 'Logged out' });
});

// ---------------------------------------------------------------------------
// Bring-your-own Mistral API key
//
// The AI features (embeddings + the LangGraph agents) need a Mistral API key.
// Rather than requiring one deployment-wide secret, each user supplies their own
// during onboarding. The key is verified live against Mistral before it is
// accepted, then stored encrypted (AES-256-GCM).
// ---------------------------------------------------------------------------

/**
 * GET /api/auth/mistral-key
 * Status only — never returns the key itself, just whether one is stored, which
 * source AI calls will actually bill, and when it was last verified.
 */
router.get('/mistral-key', authenticate, async (req, res) => {
  try {
    const user = await User.findById(req.user.id).select('+mistralApiKey mistralKeyVerifiedAt');
    const hasUserKey = Boolean(user?.mistralApiKey?.ciphertext);

    res.json({
      // The UI prompts for a key unless the user has saved their own.
      configured: hasUserKey,
      source: hasUserKey ? 'user' : 'none',
      // A stored-but-never-verified key should still nag the user.
      verifiedAt: user?.mistralKeyVerifiedAt || null,
    });
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

/**
 * PUT /api/auth/mistral-key
 * Verifies the submitted key against Mistral, then stores it encrypted.
 * A key that fails verification is never persisted.
 */
router.put('/mistral-key', authenticate, async (req, res) => {
  try {
    const { apiKey } = req.body || {};

    if (typeof apiKey !== 'string' || !apiKey.trim()) {
      return res.status(400).json({ error: 'apiKey is required' });
    }

    const mistralKey = require('../services/mistralKey');

    const check = await mistralKey.verifyKey(apiKey);
    if (!check.ok) {
      return res.status(400).json({ error: check.error });
    }

    const { encrypt } = require('../utils/crypto');
    const user = await User.findById(req.user.id);
    if (!user) {
      return res.status(404).json({ error: 'User not found' });
    }

    user.mistralApiKey = encrypt(apiKey.trim());
    user.mistralKeyVerifiedAt = new Date();
    await user.save();

    // The /me response is cached for an hour and now carries a stale
    // `mistralKeyVerifiedAt`, so drop it.
    if (redisClient) {
      await redisClient.del(`user:${req.user.id}`);
    }

    res.json({
      message: 'Mistral API key saved.',
      source: 'user',
      verifiedAt: user.mistralKeyVerifiedAt,
    });
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

// DELETE /api/auth/mistral-key - remove this user's key (no shared fallback)
router.delete('/mistral-key', authenticate, async (req, res) => {
  try {
    const user = await User.findById(req.user.id).select('+mistralApiKey');
    if (user) {
      user.mistralApiKey = null;
      user.mistralKeyVerifiedAt = null;
      await user.save();
    }

    if (redisClient) {
      await redisClient.del(`user:${req.user.id}`);
    }

    res.json({ message: 'Mistral API key removed.' });
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

// ---------------------------------------------------------------------------
// Bring-your-own Google Gemini API key (optional)
//
// Gemini turns an event description into starter FAQs. It is free at the time
// of writing, so the UI recommends it, but the app still works without it:
// users can add FAQs manually and Mistral keeps handling matching/answering.
// ---------------------------------------------------------------------------

/**
 * GET /api/auth/gemini-key
 * Status only - never returns the key itself.
 */
router.get('/gemini-key', authenticate, async (req, res) => {
  try {
    const user = await User.findById(req.user.id).select('+geminiApiKey geminiKeyVerifiedAt');
    const hasUserKey = Boolean(user?.geminiApiKey?.ciphertext);

    res.json({
      configured: hasUserKey,
      source: hasUserKey ? 'user' : 'none',
      verifiedAt: user?.geminiKeyVerifiedAt || null,
    });
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

/**
 * PUT /api/auth/gemini-key
 * Verifies the submitted key against Google, then stores it encrypted.
 * A key that fails verification is never persisted.
 */
router.put('/gemini-key', authenticate, async (req, res) => {
  try {
    const { apiKey } = req.body || {};

    if (typeof apiKey !== 'string' || !apiKey.trim()) {
      return res.status(400).json({ error: 'apiKey is required' });
    }

    const geminiKey = require('../services/geminiKey');

    const check = await geminiKey.verifyKey(apiKey);
    if (!check.ok) {
      return res.status(400).json({ error: check.error });
    }

    const { encrypt } = require('../utils/crypto');
    const user = await User.findById(req.user.id);
    if (!user) {
      return res.status(404).json({ error: 'User not found' });
    }

    user.geminiApiKey = encrypt(apiKey.trim());
    user.geminiKeyVerifiedAt = new Date();
    await user.save();

    if (redisClient) {
      await redisClient.del(`user:${req.user.id}`);
    }

    res.json({
      message: 'Gemini API key saved.',
      source: 'user',
      verifiedAt: user.geminiKeyVerifiedAt,
    });
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

// DELETE /api/auth/gemini-key - remove this user's key (no shared fallback)
router.delete('/gemini-key', authenticate, async (req, res) => {
  try {
    const user = await User.findById(req.user.id).select('+geminiApiKey');
    if (user) {
      user.geminiApiKey = null;
      user.geminiKeyVerifiedAt = null;
      await user.save();
    }

    if (redisClient) {
      await redisClient.del(`user:${req.user.id}`);
    }

    res.json({ message: 'Gemini API key removed.' });
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

// PUT /api/auth/password — change password; revokes all refresh sessions
router.put('/password', authenticate, passwordLimiter, validate(authValidation.changePassword), async (req, res) => {
  try {
    const { currentPassword, newPassword } = req.body;

    const user = await User.findById(req.user.id);
    if (!user) {
      return res.status(404).json({ error: 'User not found' });
    }

    const isMatch = await user.comparePassword(currentPassword);
    if (!isMatch) {
      return res.status(400).json({ error: 'Current password is incorrect' });
    }

    if (newPassword === currentPassword) {
      return res.status(400).json({ error: 'New password must be different from the current password' });
    }

    user.password = newPassword; // pre-save hook re-hashes
    await user.save();

    // Invalidate all other devices/sessions; this session's 15-min access
    // token remains valid until it naturally expires.
    await tokenService.revokeAllUserSessions(user._id);
    tokenService.clearRefreshCookie(res);

    res.json({ message: 'Password updated. Please sign in again.' });
  } catch (error) {
    res.status(500).json({ error: error.message });
  }
});

module.exports = router;
