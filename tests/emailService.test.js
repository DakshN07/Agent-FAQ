const jwt = require('jsonwebtoken');
const config = require('../config/env');
const {
  escapeHtml,
  formatFrom,
  getEmailConfig,
  isEmailConfigured,
  sendTeamInvite,
  sendPasswordReset,
} = require('../services/emailService');

const ENV_KEYS = [
  'RESEND_API_KEY',
  'BREVO_API_KEY',
  'EMAIL_FROM',
  'SMTP_HOST',
  'SMTP_PORT',
  'SMTP_USER',
  'SMTP_PASS',
  'SMTP_FROM',
];

describe('Email service', () => {
  const originalEnv = {};
  const originalFetch = global.fetch;

  beforeAll(() => {
    ENV_KEYS.forEach((key) => {
      originalEnv[key] = process.env[key];
    });
  });

  beforeEach(() => {
    ENV_KEYS.forEach((key) => delete process.env[key]);
    jest.spyOn(console, 'error').mockImplementation(() => {});
    global.fetch = jest.fn();
  });

  afterEach(() => {
    jest.restoreAllMocks();
    global.fetch = originalFetch;
  });

  afterAll(() => {
    ENV_KEYS.forEach((key) => {
      if (originalEnv[key] === undefined) delete process.env[key];
      else process.env[key] = originalEnv[key];
    });
    global.fetch = originalFetch;
  });

  it('treats email as unconfigured when no provider env is present', () => {
    expect(getEmailConfig()).toBeNull();
    expect(isEmailConfigured()).toBe(false);
  });

  it('prefers Resend and formats the inviter as the sender name with Reply-To', async () => {
    process.env.RESEND_API_KEY = 're_test_key';
    process.env.EMAIL_FROM = 'Agent-FAQ <noreply@example.com>';
    global.fetch.mockResolvedValue({
      ok: true,
      json: async () => ({ id: 'email_123' }),
    });

    const result = await sendTeamInvite({
      to: 'New.Member@Example.com',
      orgName: 'Acme & Sons <HQ>',
      eventId: 'event-1',
      role: 'admin',
      inviterName: 'Daksh',
      inviterEmail: 'daksh@example.com',
      hasAccount: true,
    });

    expect(result.ok).toBe(true);
    expect(result.provider).toBe('resend');
    expect(result.messageId).toBe('email_123');
    expect(result.inviteLink).toContain('/invite?token=');

    const token = new URL(result.inviteLink).searchParams.get('token');
    const decoded = jwt.verify(token, config.jwt.secret);
    expect(decoded).toMatchObject({
      email: 'New.Member@Example.com',
      organization: 'Acme & Sons <HQ>',
      eventId: 'event-1',
      role: 'admin',
      inviterName: 'Daksh',
      inviterEmail: 'daksh@example.com',
      hasAccount: true,
    });

    expect(global.fetch).toHaveBeenCalledTimes(1);
    const [url, options] = global.fetch.mock.calls[0];
    expect(url).toBe('https://api.resend.com/emails');
    expect(options.method).toBe('POST');
    expect(options.headers.Authorization).toBe('Bearer re_test_key');

    const body = JSON.parse(options.body);
    expect(body.from).toBe('"Daksh via Agent-FAQ" <noreply@example.com>');
    expect(body.to).toEqual(['New.Member@Example.com']);
    expect(body.reply_to).toBe('daksh@example.com');
    expect(body.subject).toContain('Daksh');
    expect(body.html).toContain('Acme &amp; Sons &lt;HQ&gt;');
    expect(body.html).not.toContain('Acme & Sons <HQ>');
    expect(body.text).toContain(result.inviteLink);
  });

  it('uses Brevo when no Resend key is set, supporting a single verified sender without a domain', async () => {
    process.env.BREVO_API_KEY = 'xkeysib_test_key';
    process.env.EMAIL_FROM = 'Agent-FAQ <admin@example.com>';
    global.fetch.mockResolvedValue({
      ok: true,
      json: async () => ({ messageId: '<brevo_123@example.com>' }),
    });

    const result = await sendTeamInvite({
      to: 'New.Member@Example.com',
      orgName: 'Acme',
      eventId: 'event-3',
      role: 'agent',
      inviterName: 'Daksh',
      inviterEmail: 'daksh@example.com',
    });

    expect(result).toMatchObject({
      ok: true,
      provider: 'brevo',
      messageId: '<brevo_123@example.com>',
    });
    expect(result.inviteLink).toContain('/invite?token=');

    expect(global.fetch).toHaveBeenCalledTimes(1);
    const [url, options] = global.fetch.mock.calls[0];
    expect(url).toBe('https://api.brevo.com/v3/smtp/email');
    expect(options.method).toBe('POST');
    expect(options.headers['api-key']).toBe('xkeysib_test_key');
    expect(options.headers.Accept).toBe('application/json');

    const body = JSON.parse(options.body);
    expect(body.sender).toEqual({ name: 'Daksh via Agent-FAQ', email: 'admin@example.com' });
    expect(body.to).toEqual([{ email: 'New.Member@Example.com' }]);
    expect(body.replyTo).toEqual({ email: 'daksh@example.com' });
    expect(body.subject).toContain('Daksh');
    expect(body.htmlContent).toContain('Accept invitation');
    expect(body.textContent).toContain('/invite?token=');
  });

  it('requires EMAIL_FROM for Brevo and prefers Resend when both HTTPS keys are present', () => {
    process.env.BREVO_API_KEY = 'xkeysib_test_key';
    expect(getEmailConfig()).toBeNull();

    process.env.EMAIL_FROM = 'Agent-FAQ <admin@example.com>';
    expect(getEmailConfig()).toMatchObject({
      provider: 'brevo',
      apiKey: 'xkeysib_test_key',
      from: 'Agent-FAQ <admin@example.com>',
    });

    process.env.RESEND_API_KEY = 're_test_key';
    expect(getEmailConfig()).toMatchObject({ provider: 'resend' });
  });

  it('sends a password reset through Brevo and does not leak rejected key details', async () => {
    process.env.BREVO_API_KEY = 'xkeysib_test_key';
    process.env.EMAIL_FROM = 'Agent-FAQ <admin@example.com>';
    global.fetch.mockResolvedValue({
      ok: false,
      status: 401,
      json: async () => ({ message: 'Key not found: xkeysib_test_key' }),
    });

    const result = await sendPasswordReset({
      to: 'member@example.com',
      name: 'Member',
      resetLink: 'https://app.example.com/reset-password?token=abc123',
    });

    expect(result.ok).toBe(false);
    expect(result.code).toBe('EMAIL_SEND_FAILED');
    expect(result.error).toBe('The email provider rejected the message.');
    expect(result.error).not.toContain('xkeysib_test_key');

    const [url, options] = global.fetch.mock.calls[0];
    expect(url).toBe('https://api.brevo.com/v3/smtp/email');
    const body = JSON.parse(options.body);
    expect(body.subject).toBe('Reset your Agent-FAQ password');
    expect(body.htmlContent).toContain('https://app.example.com/reset-password?token=abc123');
    expect(body.textContent).toContain('30 minutes');
  });

  it('returns a shareable invite link and honest failure when unconfigured', async () => {
    const result = await sendTeamInvite({
      to: 'person@example.com',
      orgName: 'Workspace',
      eventId: 'event-2',
      role: 'agent',
      inviterName: 'Ayush',
      inviterEmail: 'ayush@example.com',
    });

    expect(result.ok).toBe(false);
    expect(result.code).toBe('EMAIL_NOT_CONFIGURED');
    expect(result.inviteLink).toContain('/invite?token=');
    expect(global.fetch).not.toHaveBeenCalled();
  });

  it('sends a password reset email through Resend', async () => {
    process.env.RESEND_API_KEY = 're_test_key';
    process.env.EMAIL_FROM = 'Agent-FAQ <noreply@example.com>';
    global.fetch.mockResolvedValue({
      ok: true,
      json: async () => ({ id: 'email_reset' }),
    });

    const result = await sendPasswordReset({
      to: 'member@example.com',
      name: 'Member',
      resetLink: 'https://app.example.com/reset-password?token=abc123',
    });

    expect(result).toMatchObject({ ok: true, provider: 'resend', messageId: 'email_reset' });
    const body = JSON.parse(global.fetch.mock.calls[0][1].body);
    expect(body.to).toEqual(['member@example.com']);
    expect(body.subject).toBe('Reset your Agent-FAQ password');
    expect(body.html).toContain('https://app.example.com/reset-password?token=abc123');
    expect(body.text).toContain('30 minutes');
  });

  it('surfaces provider failures without leaking provider details to the caller', async () => {
    process.env.RESEND_API_KEY = 're_test_key';
    process.env.EMAIL_FROM = 'Agent-FAQ <noreply@example.com>';
    global.fetch.mockResolvedValue({
      ok: false,
      status: 422,
      json: async () => ({ message: 'domain is not verified for re_test_key' }),
    });

    const result = await sendPasswordReset({
      to: 'member@example.com',
      name: 'Member',
      resetLink: 'https://app.example.com/reset-password?token=abc123',
    });

    expect(result.ok).toBe(false);
    expect(result.code).toBe('EMAIL_SEND_FAILED');
    expect(result.error).toBe('The email provider rejected the message.');
    expect(result.error).not.toContain('re_test_key');
  });

  it('escapes HTML and sanitizes display names', () => {
    expect(escapeHtml(`<img src="x" onerror='x'>&`)).toBe(
      '&lt;img src=&quot;x&quot; onerror=&#39;x&#39;&gt;&amp;'
    );
    expect(formatFrom('Agent-FAQ <noreply@example.com>', 'Daksh\r\nvia Agent-FAQ')).toBe(
      '"Daksh via Agent-FAQ" <noreply@example.com>'
    );
  });
});
