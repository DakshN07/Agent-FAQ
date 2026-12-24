/**
 * Password reset UI stays parked until email delivery is ready.
 * Set NEXT_PUBLIC_PASSWORD_RESET_ENABLED=true in Vercel and redeploy to bring
 * back the "Forgot password?" link and the reset pages. The backend endpoints
 * remain in place for when that happens.
 */
export const passwordResetEnabled =
  process.env.NEXT_PUBLIC_PASSWORD_RESET_ENABLED === "true";
