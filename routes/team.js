const express = require('express');
const router = express.Router({ mergeParams: true });
const EventMember = require('../models/EventMember');
const Event = require('../models/Event');
const User = require('../models/User');
const { authenticate } = require('../middleware/auth');

// Middleware to check if user is admin of the event
const checkEventAdmin = async (req, res, next) => {
    try {
        const event = await Event.findById(req.params.eventId);
        if (!event) return res.status(404).json({ error: 'Event not found' });

        // Simplification: In a full app, check if req.user is manager OR has EventMember role='admin'
        if (event.managerId.toString() !== req.user.id.toString()) {
            return res.status(403).json({ error: 'Only event managers can manage the team' });
        }

        req.event = event;
        next();
    } catch (error) {
        res.status(500).json({ error: error.message });
    }
};

router.use(authenticate, checkEventAdmin);

// GET all team members for an event
router.get('/', async (req, res) => {
    try {
        const members = await EventMember.find({ eventId: req.params.eventId }).populate('userId', 'username email');
        res.json(members);
    } catch (error) {
        res.status(500).json({ error: error.message });
    }
});

const logger = require('../utils/logger');
const { sendTeamInvite, publicEmailFailure } = require('../services/emailService');

const normalizeEmail = (value) => String(value || '').trim().toLowerCase();
const escapeRegex = (value) => String(value).replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
const emailLookup = (email) => ({ $regex: new RegExp(`^${escapeRegex(email)}$`, 'i') });

// POST invite/add team member
router.post('/invite', async (req, res) => {
  try {
    const email = normalizeEmail(req.body.email);
    if (!email || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) {
      return res.status(400).json({ error: 'Enter a valid email address to send the invitation.' });
    }

    const requestedRole = String(req.body.role || 'agent').toLowerCase();
    if (!['admin', 'agent'].includes(requestedRole)) {
      return res.status(400).json({ error: 'Role must be either admin or agent.' });
    }

    const orgName = req.event.name || 'Agent-FAQ workspace';
    const platformAccess = Array.isArray(req.body.platformAccess)
      ? req.body.platformAccess.filter((item) => typeof item === 'string').slice(0, 10)
      : undefined;

    // Existing accounts are linked immediately; new invitees are linked when
    // they accept the signed invitation.
    const existingUser = await User.findOne({ email: emailLookup(email) }).select('_id');
    let member = await EventMember.findOne({
      eventId: req.params.eventId,
      email: emailLookup(email),
    });

    if (member) {
      if (member.status === 'Active') {
        return res.status(400).json({ error: 'User is already an active team member' });
      }
      // If pending or removed, update status to pending and re-send the invite.
      member.status = 'Pending';
      member.email = email;
      member.role = requestedRole;
      if (platformAccess !== undefined) member.platformAccess = platformAccess;
      if (existingUser && !member.userId) member.userId = existingUser._id;
      await member.save();
    } else {
      member = new EventMember({
        eventId: req.params.eventId,
        userId: existingUser ? existingUser._id : null,
        email,
        role: requestedRole,
        status: 'Pending',
        platformAccess: platformAccess || [],
      });
      await member.save();
    }

    const inviter = await User.findById(req.user.id).select('username email');
    const emailResult = await sendTeamInvite({
      to: email,
      orgName,
      eventId: req.params.eventId,
      role: requestedRole,
      inviterName: inviter?.username || 'A teammate',
      inviterEmail: inviter?.email || '',
      hasAccount: Boolean(existingUser),
    });

    const memberPayload = typeof member.toObject === 'function' ? member.toObject() : member;

    if (!emailResult.ok) {
      logger.warn(
        `[team] Invite for ${email} created but email was not sent (${emailResult.code}) for event ${req.params.eventId}`
      );
      // Keep the pending member so the inviter can safely retry or share the
      // signed link directly, but never claim the email was delivered.
      return res.status(201).json({
        message: 'Invitation created, but the email could not be sent.',
        emailSent: false,
        emailError: publicEmailFailure(emailResult),
        inviteLink: emailResult.inviteLink,
        member: memberPayload,
      });
    }

    res.status(201).json({
      message: 'Invitation sent successfully',
      emailSent: true,
      member: memberPayload,
    });
  } catch (error) {
    logger.error(`[team] invite failed: ${error.message}`);
    res.status(500).json({ error: error.message });
  }
});

// PUT update team member access/role
router.put('/:memberId', async (req, res) => {
    try {
        const { role, platformAccess } = req.body;
        const member = await EventMember.findOneAndUpdate(
            { _id: req.params.memberId, eventId: req.params.eventId },
            { $set: { role, platformAccess } },
            { new: true }
        ).populate('userId', 'username email');

        if (!member) return res.status(404).json({ error: 'Member not found' });
        res.json(member);
    } catch (error) {
        res.status(500).json({ error: error.message });
    }
});

// DELETE remove team member
router.delete('/:memberId', async (req, res) => {
    try {
        const member = await EventMember.findOneAndUpdate(
            { _id: req.params.memberId, eventId: req.params.eventId },
            { $set: { status: 'Removed' } },
            { new: true }
        );
        if (!member) return res.status(404).json({ error: 'Member not found' });
        res.json({ message: 'Team member removed', member });
    } catch (error) {
        res.status(500).json({ error: error.message });
    }
});

module.exports = router;
