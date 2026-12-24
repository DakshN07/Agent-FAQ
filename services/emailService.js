const nodemailer = require('nodemailer');
const jwt = require('jsonwebtoken');
const config = require('../config/env');

const INVITE_TTL = '7d';
const INVITE_TTL_LABEL = '7 days';
const RESET_TTL_MINUTES = 30;
const SEND_TIMEOUT_MS = 15000;

function escapeHtml(value = '') {
  return String(value).replace(/[&<>"']/g, (ch) => {
    switch (ch) {
      case '&': return '&amp;';
      case '<': return '&lt;';
      case '>': return '&gt;';
      case '"': return '&quot;';
      default: return '&#39;';
    }
  });
}

function oneLine(value = '') {
  return String(value).replace(/[\r\n]+/g, ' ').trim();
}

function splitAddress(from) {
  const raw = oneLine(from || '');
  const match = /^\s*(.*?)\s*<([^>]+)>\s*$/.exec(raw);
  if (match) {
    return { name: match[1].replace(/^"|"$/g, '').trim(), address: match[2].trim() };
  }
  return { name: '', address: raw };
}

function formatFrom(from, displayName) {
  const parsed = splitAddress(from);
  if (!parsed.address) return '';
  const name = oneLine(displayName || parsed.name).replace(/"/g, '');
  return name ? `"${name}" <${parsed.address}>` : parsed.address;
}

/**
 * Email delivery is configured exclusively through environment variables.
 * Resend and Brevo both use HTTPS (port 443), which works on hosts that block
 * outbound SMTP ports. Raw SMTP remains supported.
 *
 * Provider priority: Resend, then Brevo, then SMTP.
 * - Resend requires a verified sending domain.
 * - Brevo supports verifying a single sender address, so it works without
 *   owning a domain.
 */
function getEmailConfig() {
  const from = (process.env.EMAIL_FROM || process.env.SMTP_FROM || '').trim();
  const resendKey = (process.env.RESEND_API_KEY || '').trim();
  const brevoKey = (process.env.BREVO_API_KEY || '').trim();

  if (resendKey) {
    return {
      provider: 'resend',
      apiKey: resendKey,
      // Resend's onboarding sender is accepted for quick tests. For real
      // traffic, set EMAIL_FROM to an address on a verified domain.
      from: from || 'Agent-FAQ <onboarding@resend.dev>',
    };
  }

  if (brevoKey && from) {
    return {
      provider: 'brevo',
      apiKey: brevoKey,
      // Brevo requires EMAIL_FROM to match a verified sender address.
      from,
    };
  }

  const host = (process.env.SMTP_HOST || '').trim();
  const user = (process.env.SMTP_USER || '').trim();
  const pass = (process.env.SMTP_PASS || '').trim();
  if (host && user && pass) {
    const port = Number(process.env.SMTP_PORT || 587);
    return {
      provider: 'smtp',
      host,
      port,
      secure: port === 465,
      user,
      pass,
      from: from || user,
    };
  }

  return null;
}

function isEmailConfigured() {
  return Boolean(getEmailConfig());
}

function publicEmailFailure(result = {}) {
  if (result.code === 'EMAIL_NOT_CONFIGURED') {
    return 'Email delivery is not configured on the server yet. Copy the invite link and send it directly.';
  }
  return 'The email could not be sent right now. Please try again or copy the invite link and share it directly.';
}

async function sendEmail({ to, subject, html, text, replyTo, fromName }) {
  const cfg = getEmailConfig();
  if (!cfg) {
    return {
      ok: false,
      code: 'EMAIL_NOT_CONFIGURED',
      error: 'Email delivery is not configured. Add RESEND_API_KEY or BREVO_API_KEY with EMAIL_FROM, or SMTP_HOST/SMTP_USER/SMTP_PASS.',
    };
  }

  const from = formatFrom(cfg.from, fromName);
  const recipients = Array.isArray(to) ? to : [to];
  const safeSubject = oneLine(subject);

  try {
    if (cfg.provider === 'resend') {
      const response = await fetch('https://api.resend.com/emails', {
        method: 'POST',
        headers: {
          Authorization: `Bearer ${cfg.apiKey}`,
          'Content-Type': 'application/json',
        },
        body: JSON.stringify({
          from,
          to: recipients,
          subject: safeSubject,
          html,
          text,
          ...(replyTo ? { reply_to: replyTo } : {}),
        }),
        signal: AbortSignal.timeout(SEND_TIMEOUT_MS),
      });

      let payload = null;
      try {
        payload = await response.json();
      } catch {
        payload = null;
      }

      if (!response.ok) {
        console.error(
          `[email] Resend rejected the request (${response.status}): ${oneLine(payload?.message || 'unknown error')}`
        );
        return {
          ok: false,
          code: 'EMAIL_SEND_FAILED',
          error: 'The email provider rejected the message.',
        };
      }

      return { ok: true, provider: 'resend', messageId: payload?.id || null };
    }

    if (cfg.provider === 'brevo') {
      const sender = splitAddress(from);
      const reply = replyTo ? splitAddress(replyTo) : null;
      const response = await fetch('https://api.brevo.com/v3/smtp/email', {
        method: 'POST',
        headers: {
          'api-key': cfg.apiKey,
          'Content-Type': 'application/json',
          Accept: 'application/json',
        },
        body: JSON.stringify({
          sender: {
            name: sender.name || oneLine(fromName) || 'Agent-FAQ',
            email: sender.address,
          },
          to: recipients.map((email) => ({ email })),
          subject: safeSubject,
          htmlContent: html,
          textContent: text,
          ...(reply?.address
            ? {
                replyTo: {
                  email: reply.address,
                  ...(reply.name ? { name: reply.name } : {}),
                },
              }
            : {}),
        }),
        signal: AbortSignal.timeout(SEND_TIMEOUT_MS),
      });

      let payload = null;
      try {
        payload = await response.json();
      } catch {
        payload = null;
      }

      if (!response.ok) {
        console.error(
          `[email] Brevo rejected the request (${response.status}): ${oneLine(payload?.message || payload?.error || 'unknown error')}`
        );
        return {
          ok: false,
          code: 'EMAIL_SEND_FAILED',
          error: 'The email provider rejected the message.',
        };
      }

      return {
        ok: true,
        provider: 'brevo',
        messageId: payload?.messageId || payload?.messageIds?.[0] || null,
      };
    }

    const transporter = nodemailer.createTransport({
      host: cfg.host,
      port: cfg.port,
      secure: cfg.secure,
      auth: { user: cfg.user, pass: cfg.pass },
      connectionTimeout: SEND_TIMEOUT_MS,
      greetingTimeout: SEND_TIMEOUT_MS,
      socketTimeout: SEND_TIMEOUT_MS,
    });

    const info = await transporter.sendMail({
      from,
      to: recipients.join(', '),
      subject: safeSubject,
      html,
      text,
      ...(replyTo ? { replyTo } : {}),
    });

    return { ok: true, provider: 'smtp', messageId: info.messageId || null };
  } catch (error) {
    console.error(`[email] ${cfg.provider} send failed: ${oneLine(error?.message || 'unknown error')}`);
    return {
      ok: false,
      code: 'EMAIL_SEND_FAILED',
      error: 'The email could not be sent right now.',
    };
  }
}

/**
 * Dark, table-based transactional layout with inline styles so it renders
 * consistently in Gmail, Outlook, Apple Mail and mobile clients.
 */
function renderEmailLayout({
  preheader,
  eyebrow,
  heading,
  introHtml,
  details = [],
  ctaLabel,
  ctaUrl,
  fallbackNote,
  footerNote,
}) {
  const safePreheader = escapeHtml(preheader);
  const safeEyebrow = escapeHtml(eyebrow);
  const safeHeading = escapeHtml(heading);
  const safeCtaLabel = escapeHtml(ctaLabel);
  const safeCtaUrl = escapeHtml(ctaUrl);

  const detailRows = details
    .map(
      ({ label, value }) => `
        <tr>
          <td style="padding:7px 0;font-family:'SFMono-Regular',Consolas,'Liberation Mono',Menlo,monospace;font-size:10px;letter-spacing:1.5px;text-transform:uppercase;color:#7c8194;white-space:nowrap;vertical-align:top;">${escapeHtml(label)}</td>
          <td style="padding:7px 0 7px 18px;font-family:-apple-system,BlinkMacSystemFont,'Segoe UI',Roboto,Helvetica,Arial,sans-serif;font-size:13px;line-height:1.55;color:#e6e8f0;word-break:break-word;">${escapeHtml(value)}</td>
        </tr>`
    )
    .join('');

  return `<!DOCTYPE html>
<html lang="en">
<head>
  <meta charset="UTF-8">
  <meta name="viewport" content="width=device-width, initial-scale=1.0">
  <meta name="color-scheme" content="dark">
  <meta name="supported-color-schemes" content="dark">
  <title>${safeHeading}</title>
</head>
<body style="margin:0;padding:0;background-color:#f2f3f7;">
  <div style="display:none;max-height:0;overflow:hidden;opacity:0;color:transparent;mso-hide:all;">${safePreheader}</div>
  <table role="presentation" width="100%" cellspacing="0" cellpadding="0" border="0" style="width:100%;background-color:#f2f3f7;">
    <tr>
      <td align="center" style="padding:36px 16px;">
        <table role="presentation" width="100%" cellspacing="0" cellpadding="0" border="0" style="width:100%;max-width:620px;background-color:#0b0c10;border:1px solid #222433;border-radius:20px;overflow:hidden;">
          <tr>
            <td style="height:4px;background-color:#6366f1;background-image:linear-gradient(90deg,#818cf8 0%,#6366f1 52%,#8b5cf6 100%);font-size:0;line-height:0;">&nbsp;</td>
          </tr>
          <tr>
            <td style="padding:34px 38px 30px 38px;">
              <table role="presentation" width="100%" cellspacing="0" cellpadding="0" border="0">
                <tr>
                  <td style="padding-bottom:28px;">
                    <table role="presentation" cellspacing="0" cellpadding="0" border="0">
                      <tr>
                        <td style="width:30px;height:30px;background-color:#141625;border:1px solid #2b2e44;border-radius:9px;text-align:center;vertical-align:middle;font-family:-apple-system,BlinkMacSystemFont,'Segoe UI',Roboto,Helvetica,Arial,sans-serif;font-size:14px;font-weight:700;color:#c7d2fe;">A</td>
                        <td style="padding-left:10px;font-family:-apple-system,BlinkMacSystemFont,'Segoe UI',Roboto,Helvetica,Arial,sans-serif;font-size:14px;font-weight:600;letter-spacing:-0.2px;color:#ffffff;">Agent-FAQ</td>
                      </tr>
                    </table>
                  </td>
                </tr>
                <tr>
                  <td style="font-family:'SFMono-Regular',Consolas,'Liberation Mono',Menlo,monospace;font-size:10px;letter-spacing:2px;text-transform:uppercase;color:#a5b4fc;padding-bottom:12px;">${safeEyebrow}</td>
                </tr>
                <tr>
                  <td style="font-family:-apple-system,BlinkMacSystemFont,'Segoe UI',Roboto,Helvetica,Arial,sans-serif;font-size:28px;line-height:1.22;font-weight:650;letter-spacing:-0.7px;color:#ffffff;padding-bottom:18px;">${safeHeading}</td>
                </tr>
                <tr>
                  <td style="font-family:-apple-system,BlinkMacSystemFont,'Segoe UI',Roboto,Helvetica,Arial,sans-serif;font-size:15px;line-height:1.7;color:#b6bac8;">
                    ${introHtml}
                  </td>
                </tr>
                ${detailRows ? `
                <tr>
                  <td style="padding-top:22px;">
                    <table role="presentation" width="100%" cellspacing="0" cellpadding="0" border="0" style="width:100%;background-color:#11131d;border:1px solid #23263a;border-radius:14px;">
                      <tr>
                        <td style="padding:12px 20px;">
                          <table role="presentation" width="100%" cellspacing="0" cellpadding="0" border="0">
                            ${detailRows}
                          </table>
                        </td>
                      </tr>
                    </table>
                  </td>
                </tr>` : ''}
                <tr>
                  <td align="left" style="padding-top:28px;">
                    <table role="presentation" cellspacing="0" cellpadding="0" border="0">
                      <tr>
                        <td align="center" style="border-radius:12px;background-color:#5b5cf0;background-image:linear-gradient(135deg,#6366f1 0%,#7c3aed 100%);">
                          <a href="${safeCtaUrl}" target="_blank" rel="noopener noreferrer" style="display:inline-block;padding:14px 28px;font-family:-apple-system,BlinkMacSystemFont,'Segoe UI',Roboto,Helvetica,Arial,sans-serif;font-size:14px;font-weight:600;line-height:1;letter-spacing:0.1px;color:#ffffff;text-decoration:none;border-radius:12px;">${safeCtaLabel} &rarr;</a>
                        </td>
                      </tr>
                    </table>
                  </td>
                </tr>
                <tr>
                  <td style="padding-top:22px;font-family:-apple-system,BlinkMacSystemFont,'Segoe UI',Roboto,Helvetica,Arial,sans-serif;font-size:12px;line-height:1.65;color:#7e8396;">
                    If the button doesn't work, copy and paste this link into your browser:<br>
                    <a href="${safeCtaUrl}" target="_blank" rel="noopener noreferrer" style="color:#a5b4fc;text-decoration:underline;word-break:break-all;">${safeCtaUrl}</a>
                  </td>
                </tr>
                <tr>
                  <td style="padding-top:20px;font-family:-apple-system,BlinkMacSystemFont,'Segoe UI',Roboto,Helvetica,Arial,sans-serif;font-size:12px;line-height:1.65;color:#8a8fa2;">
                    ${fallbackNote}
                  </td>
                </tr>
              </table>
            </td>
          </tr>
          <tr>
            <td style="padding:18px 38px 22px 38px;border-top:1px solid #1b1e2c;font-family:-apple-system,BlinkMacSystemFont,'Segoe UI',Roboto,Helvetica,Arial,sans-serif;font-size:11px;line-height:1.65;color:#676c7d;">
              ${footerNote}
            </td>
          </tr>
        </table>
        <div style="height:18px;font-size:0;line-height:0;">&nbsp;</div>
        <div style="font-family:-apple-system,BlinkMacSystemFont,'Segoe UI',Roboto,Helvetica,Arial,sans-serif;font-size:10px;line-height:1.5;color:#9a9eac;">
          Sent by Agent-FAQ &middot; Event support, grounded in your FAQs.
        </div>
      </td>
    </tr>
  </table>
</body>
</html>`;
}

function frontendBaseUrl() {
  return (config.frontendUrl || 'http://localhost:3000').replace(/\/+$/, '');
}

function roleLabel(role) {
  return String(role || '').toLowerCase() === 'admin' ? 'Admin' : 'Agent';
}

/**
 * Creates and sends a signed team invitation.
 * The email is sent through Agent-FAQ's verified sender with the inviter's
 * display name and Reply-To, so provider anti-spoofing rules are respected
 * while replies and branding still point at the person who clicked Invite.
 */
async function sendTeamInvite({
  to,
  orgName,
  eventId,
  role,
  inviterName,
  inviterEmail,
  hasAccount = false,
}) {
  const inviter = oneLine(inviterName) || 'A teammate';
  const workspace = oneLine(orgName) || 'an Agent-FAQ workspace';
  const roleText = roleLabel(role);
  const replyTo = oneLine(inviterEmail || '');
  const recipient = oneLine(to);

  const token = jwt.sign(
    {
      email: recipient,
      organization: workspace,
      eventId,
      role: String(role || 'agent').toLowerCase() === 'admin' ? 'admin' : 'agent',
      inviterName: inviter,
      inviterEmail: replyTo,
      hasAccount: Boolean(hasAccount),
    },
    config.jwt.secret,
    { expiresIn: INVITE_TTL }
  );

  const inviteLink = `${frontendBaseUrl()}/invite?token=${encodeURIComponent(token)}`;
  const introHtml = `
    <p style="margin:0 0 12px 0;">Hi there,</p>
    <p style="margin:0 0 12px 0;">
      <strong style="color:#ffffff;">${escapeHtml(inviter)}</strong> invited you to join
      <strong style="color:#ffffff;">${escapeHtml(workspace)}</strong> on Agent-FAQ as an
      <strong style="color:#ffffff;">${escapeHtml(roleText)}</strong>.
    </p>
    <p style="margin:0;">
      ${hasAccount
        ? 'You already have an account for this email. Open the invitation, sign in, and you will be added to the workspace.'
        : 'Accept the invitation to set up your account and start collaborating with the team.'}
    </p>`;

  const html = renderEmailLayout({
    preheader: `${inviter} invited you to join ${workspace} on Agent-FAQ`,
    eyebrow: 'Team invitation',
    heading: `${inviter} invited you to join ${workspace}`,
    introHtml,
    details: [
      { label: 'Workspace', value: workspace },
      { label: 'Role', value: roleText },
      { label: 'Invited by', value: replyTo ? `${inviter} (${replyTo})` : inviter },
      { label: 'Invite sent to', value: recipient },
    ],
    ctaLabel: 'Accept invitation',
    ctaUrl: inviteLink,
    fallbackNote: `This invitation expires in ${INVITE_TTL_LABEL}. If you weren't expecting it, you can safely ignore this email.`,
    footerNote: replyTo
      ? `Sent by ${escapeHtml(inviter)} via Agent-FAQ. Replies to this email go to ${escapeHtml(replyTo)}.`
      : `Sent by ${escapeHtml(inviter)} via Agent-FAQ.`,
  });

  const text = [
    `Hi there,`,
    '',
    `${inviter} invited you to join ${workspace} on Agent-FAQ as ${roleText}.`,
    hasAccount
      ? 'You already have an account for this email. Open the invitation link, sign in, and you will be added to the workspace.'
      : 'Accept the invitation to set up your account and start collaborating with the team.',
    '',
    `Accept invitation: ${inviteLink}`,
    '',
    `This invitation expires in ${INVITE_TTL_LABEL}. If you weren't expecting it, you can ignore this email.`,
    replyTo ? `Replies to this email go to ${replyTo}.` : '',
  ]
    .filter((line) => line !== '')
    .join('\n');

  const result = await sendEmail({
    to: recipient,
    subject: `${inviter} invited you to join ${workspace} on Agent-FAQ`,
    html,
    text,
    replyTo: replyTo || undefined,
    fromName: `${inviter} via Agent-FAQ`,
  });

  return { ...result, token, inviteLink };
}

async function sendPasswordReset({ to, name, resetLink }) {
  const recipient = oneLine(to);
  const displayName = oneLine(name) || 'there';
  const introHtml = `
    <p style="margin:0 0 12px 0;">Hi ${escapeHtml(displayName)},</p>
    <p style="margin:0 0 12px 0;">
      We received a request to reset the password for your Agent-FAQ account
      (<strong style="color:#ffffff;">${escapeHtml(recipient)}</strong>).
    </p>
    <p style="margin:0;">
      Choose a new password using the button below. This link can only be used once.
    </p>`;

  const html = renderEmailLayout({
    preheader: `Reset your Agent-FAQ password (link expires in ${RESET_TTL_MINUTES} minutes)`,
    eyebrow: 'Password reset',
    heading: 'Reset your Agent-FAQ password',
    introHtml,
    details: [
      { label: 'Account', value: recipient },
      { label: 'Expires in', value: `${RESET_TTL_MINUTES} minutes` },
    ],
    ctaLabel: 'Reset password',
    ctaUrl: resetLink,
    fallbackNote:
      "If you didn't request a password reset, you can ignore this email - your password will stay the same.",
    footerNote: 'This is an automated security email from Agent-FAQ.',
  });

  const text = [
    `Hi ${displayName},`,
    '',
    `We received a request to reset the password for your Agent-FAQ account (${recipient}).`,
    'Choose a new password using the link below. This link can only be used once.',
    '',
    `Reset password: ${resetLink}`,
    '',
    `This link expires in ${RESET_TTL_MINUTES} minutes.`,
    "If you didn't request a password reset, you can ignore this email - your password will stay the same.",
  ].join('\n');

  return sendEmail({
    to: recipient,
    subject: 'Reset your Agent-FAQ password',
    html,
    text,
    fromName: 'Agent-FAQ',
  });
}

module.exports = {
  RESET_TTL_MINUTES,
  escapeHtml,
  formatFrom,
  getEmailConfig,
  isEmailConfigured,
  publicEmailFailure,
  sendEmail,
  sendTeamInvite,
  sendPasswordReset,
};
