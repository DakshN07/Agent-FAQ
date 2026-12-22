const mongoose = require('mongoose');

const EventSchema = new mongoose.Schema({
  name: { type: String, required: true },
  description: { type: String, default: '' },
  // Raw setup-form facts (date, venue, prizes, etc.). Kept so starter FAQ
  // generation can use them even when the organizer writes their own
  // description instead of asking the AI to draft one.
  details: {
    date: { type: String, default: '' },
    time: { type: String, default: '' },
    venue: { type: String, default: '' },
    eventType: { type: String, default: '' },
    goodies: { type: String, default: '' },
  },
  managerId: { type: mongoose.Schema.Types.ObjectId, ref: 'User', required: true },
  // Optional per-event override for the auto-answer threshold. When unset,
  // the effective threshold falls back to the global Settings
  // (similarityThreshold, default 0.85). No schema default is used so a
  // stored 0.8 can never shadow the user-facing global knob silently.
  faqThreshold: { type: Number, min: 0, max: 1 },
  inviteCode: { type: String, unique: true },
  // Answers captured during the landing-page onboarding wizard. Persisted so
  // the dashboard and channel setup do not have to ask for them again.
  preferences: {
    buildingType: { type: String, default: '' },
    channels: { type: [String], default: [] },
    expectedMessages: { type: String, default: '' },
    aiGoals: { type: [String], default: [] },
  },
  instagramHandle: { type: String, default: '' },
  websiteUrl: { type: String, default: '' },
  contactNumber: { type: String, default: '' },
  appointmentLink: { type: String, default: '' },
  createdAt: { type: Date, default: Date.now },
});

module.exports = mongoose.models.Event || mongoose.model('Event', EventSchema);
