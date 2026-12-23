const joi = require('joi');

const onboardingSchema = joi
  .object({
    buildingType: joi.string().max(60).allow(''),
    orgName: joi.string().max(120).allow(''),
    channels: joi.array().items(joi.string().max(30)).max(10),
    expectedMessages: joi.string().max(40).allow(''),
    aiGoals: joi.array().items(joi.string().max(60)).max(10),
  })
  .optional();

const register = joi.object({
  username: joi.string().min(3).max(60).required(),
  email: joi.string().email().required(),
  password: joi.string().min(8).required(),
  // Optional org/onboarding context from the landing-page flow. Used to
  // pre-populate and create the user's first workspace at registration time.
  orgName: joi.string().max(120).allow(''),
  role: joi.string().valid('user', 'admin', 'moderator', 'owner'),
  onboarding: onboardingSchema,
});

const login = joi.object({
  email: joi.string().email().required(),
  password: joi.string().required(),
});

const updateMe = joi.object({
  phoneNumber: joi.string().optional().allow(''),
  linkedinProfile: joi.string().optional().allow(''),
});

const acceptInvite = joi.object({
  token: joi.string().required(),
  name: joi.string().min(1).max(100).required(),
  password: joi.string().min(8).required(),
});

const acceptInviteExisting = joi.object({
  token: joi.string().required(),
});

const forgotPassword = joi.object({
  email: joi.string().email().required(),
});

const resetPassword = joi.object({
  token: joi.string().min(16).max(512).required(),
  password: joi.string().min(8).max(128).required(),
});

const changePassword = joi.object({
  currentPassword: joi.string().required(),
  newPassword: joi.string().min(8).required(),
});

const refresh = joi.object({
  refreshToken: joi.string().optional(),
});

module.exports = {
  register,
  login,
  updateMe,
  acceptInvite,
  acceptInviteExisting,
  forgotPassword,
  resetPassword,
  changePassword,
  refresh,
};
