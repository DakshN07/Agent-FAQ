// Centralized API Client for Agent-FAQ

// Must match the backend port (4000 locally — see ../.env). This fallback only
// applies if .env.local is missing; keeping it on 4000 means the frontend
// still reaches the API instead of accidentally calling the Next.js dev server
// on port 3000.
const API_BASE_URL = process.env.NEXT_PUBLIC_API_URL || 'http://localhost:4000';

// --------------------------------------------------------------------------
// Token handling
//
// The access token lives ONLY in JS memory (never localStorage, so a DOM XSS
// can't exfiltrate it). It expires after 15 minutes; when a request returns
// 401 the client transparently calls POST /api/auth/refresh, which rotates
// the refresh token stored in the httpOnly `rf` cookie on the API origin,
// then retries the original request once.
// --------------------------------------------------------------------------
export const USER_KEY = 'agent_faq_user';
export const EVENT_KEY = 'agent_faq_active_event';

/**
 * Connection state for one channel, as returned by
 * `GET /api/events/:id/integrations`. Mirrors
 * `services/integrationCredentials.toPublicJSON`.
 *
 * Note the deliberate absence of any credential field: the backend never
 * serialises bot tokens into an API response.
 */
export type IntegrationState = {
  /** Credentials are stored. */
  connected: boolean;
  /** The adapter's socket is actually open — `connected && !running` means the
   *  connection was saved but the bot is not answering. */
  running: boolean;
  /** Display name of the server/workspace/bot, when known. */
  label?: string | null;
  connectedAt?: string;
  lastError?: string | null;
  runtimeError?: string | null;
  /** Telegram only: true when BotFather still has privacy mode enabled. */
  privacyModeEnabled?: boolean;
  /** Channel IDs the bot is allowed to answer in. Empty = all channels. */
  channels?: string[];
};

export type OnboardingData = {
  buildingType?: string;
  orgName?: string;
  channels?: string[];
  expectedMessages?: string;
  aiGoals?: string[];
};

export type OAuthPlatformStatus = {
  platform: string;
  configured: boolean;
  usesOauth: boolean;
  callbackUrl?: string | null;
  envNames?: string[];
  webhookUrlTemplate?: string | null;
};

let accessToken: string | null = null;
let refreshPromise: Promise<boolean> | null = null;

export const getToken = (): string | null => (typeof window === 'undefined' ? null : accessToken);

export const setToken = (token: string): void => {
  accessToken = token;
};

export const removeToken = (): void => {
  accessToken = null;
  if (typeof window !== 'undefined') {
    localStorage.removeItem(USER_KEY);
  }
};

export const getStoredUser = () => {
  if (typeof window === 'undefined') return null;
  const stored = localStorage.getItem(USER_KEY);
  if (!stored) return null;
  try {
    return JSON.parse(stored);
  } catch {
    return null;
  }
};

export const setStoredUser = (user: any) => {
  if (typeof window !== 'undefined') {
    localStorage.setItem(USER_KEY, JSON.stringify(user));
  }
};

export const getStoredActiveEventId = (): string | null => {
  if (typeof window === 'undefined') return null;
  return localStorage.getItem(EVENT_KEY);
};

export const setStoredActiveEventId = (eventId: string): void => {
  if (typeof window !== 'undefined') {
    localStorage.setItem(EVENT_KEY, eventId);
  }
};

function tokenIsFresh(token: string | null): boolean {
  if (!token) return false;
  try {
    const part = token.split('.')[1];
    if (!part) return false;
    const base64 = part.replace(/-/g, '+').replace(/_/g, '/');
    const padded = base64.padEnd(base64.length + ((4 - (base64.length % 4)) % 4), '=');
    const payload = JSON.parse(atob(padded));
    return typeof payload?.exp === 'number' && payload.exp * 1000 > Date.now() + 5000;
  } catch {
    return false;
  }
}

/** Refresh the access token via the httpOnly refresh cookie. Dedupes concurrent calls. */
async function refreshAccessToken(): Promise<boolean> {
  if (refreshPromise) return refreshPromise;
  refreshPromise = (async () => {
    try {
      const response = await fetch(`${API_BASE_URL}/api/auth/refresh`, {
        method: 'POST',
        credentials: 'include',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({}),
      });
      if (!response.ok) return false;
      const data = await response.json();
      if (data.token) {
        accessToken = data.token;
        return true;
      }
      return false;
    } catch {
      return false;
    }
  })().finally(() => {
    refreshPromise = null;
  });
  return refreshPromise;
}

const AUTH_ENDPOINTS = [
  '/api/auth/login',
  '/api/auth/register',
  '/api/auth/refresh',
  '/api/auth/logout',
  '/api/auth/forgot-password',
  '/api/auth/reset-password',
  '/api/auth/accept-invite',
  '/api/auth/accept-invite-existing',
];

async function apiRequest<T>(endpoint: string, options: RequestInit = {}, retried = false): Promise<T> {
  const headers: Record<string, string> = {
    'Content-Type': 'application/json',
    ...((options.headers as Record<string, string>) || {}),
  };

  if (accessToken) {
    headers['Authorization'] = `Bearer ${accessToken}`;
  }

  const url = endpoint.startsWith('http') ? endpoint : `${API_BASE_URL}${endpoint}`;

  let response: Response;
  try {
    response = await fetch(url, {
      ...options,
      headers,
      credentials: 'include', // round-trip the httpOnly refresh cookie
    });
  } catch (err: any) {
    if (typeof window !== 'undefined') {
      const isHttps = window.location.protocol === 'https:';
      const isLocalhostTarget = API_BASE_URL.includes('localhost') || API_BASE_URL.includes('127.0.0.1');
      if (isHttps && isLocalhostTarget) {
        throw new Error(
          `Configuration Error: Backend API URL is set to '${API_BASE_URL}'. On your Vercel deployment, please add the 'NEXT_PUBLIC_API_URL' environment variable pointing to your deployed backend (e.g. https://your-backend.onrender.com) and redeploy.`
        );
      }
      throw new Error(
        `Unable to connect to backend at ${API_BASE_URL}. Ensure your backend server is awake and CORS allows this origin (${window.location.origin}).`
      );
    }
    throw err;
  }

  // Transparent session refresh: on 401 (except for auth endpoints
  // themselves), refresh then retry the original request once.
  if (response.status === 401 && !retried && !AUTH_ENDPOINTS.some((e) => endpoint.startsWith(e))) {
    const refreshed = await refreshAccessToken();
    if (refreshed) {
      return apiRequest<T>(endpoint, options, true);
    }
    removeToken();
    if (typeof window !== 'undefined') {
      window.location.href = '/login';
    }
    throw new Error('Session expired. Please sign in again.');
  }

  if (!response.ok) {
    let errorMsg = `API Error ${response.status}: ${response.statusText}`;
    try {
      const data = await response.json();
      if (data.error) errorMsg = data.error;
      else if (data.message) errorMsg = data.message;
    } catch {}
    throw new Error(errorMsg);
  }

  // Check if content-type is json
  const contentType = response.headers.get('content-type');
  if (contentType && contentType.includes('application/json')) {
    return (await response.json()) as T;
  }

  return (await response.text()) as unknown as T;
}

// --------------------------------------------------------------------------
// Auth
// --------------------------------------------------------------------------
export const api = {
  // Auth
  /**
   * Restore an in-memory access token from the httpOnly refresh cookie.
   * Returns false when there is no valid session (never redirects).
   */
  async restoreSession() {
    if (tokenIsFresh(accessToken)) return true;
    return refreshAccessToken();
  },

  async login(credentials: { email: string; password?: string }) {
    const data = await apiRequest<{ token: string; user: any }>('/api/auth/login', {
      method: 'POST',
      body: JSON.stringify(credentials),
    });
    if (data.token) setToken(data.token);
    if (data.user) setStoredUser(data.user);
    return data;
  },

  async register(userData: {
    username: string;
    email: string;
    password?: string;
    role?: string;
    orgName?: string;
    onboarding?: OnboardingData;
  }) {
    const data = await apiRequest<{ token: string; user: any; event?: any }>('/api/auth/register', {
      method: 'POST',
      body: JSON.stringify(userData),
    });
    if (data.token) setToken(data.token);
    if (data.user) setStoredUser(data.user);
    // The backend creates the user's first workspace during registration.
    // Select it immediately so the dashboard never opens without an event.
    if (data.event?._id) setStoredActiveEventId(data.event._id);
    return data;
  },

  async acceptInvite(inviteData: { token: string; name: string; password: string }) {
    const data = await apiRequest<{ token: string; user: any; eventId?: string }>('/api/auth/accept-invite', {
      method: 'POST',
      body: JSON.stringify(inviteData),
    });
    if (data.token) setToken(data.token);
    if (data.user) setStoredUser(data.user);
    if (data.eventId) setStoredActiveEventId(data.eventId);
    return data;
  },

  /** Existing accounts accept an invitation while signed in. */
  async acceptInviteExisting(token: string) {
    const data = await apiRequest<{ message: string; eventId?: string; user?: any }>(
      '/api/auth/accept-invite-existing',
      {
        method: 'POST',
        body: JSON.stringify({ token }),
      }
    );
    if (data.user) setStoredUser(data.user);
    if (data.eventId) setStoredActiveEventId(data.eventId);
    return data;
  },

  async forgotPassword(email: string) {
    return apiRequest<{ message: string }>('/api/auth/forgot-password', {
      method: 'POST',
      body: JSON.stringify({ email }),
    });
  },

  async resetPassword(resetData: { token: string; password: string }) {
    return apiRequest<{ message: string }>('/api/auth/reset-password', {
      method: 'POST',
      body: JSON.stringify(resetData),
    });
  },

  async getMe() {
    const data = await apiRequest<{ user: any }>('/api/auth/me');
    if (data.user) setStoredUser(data.user);
    return data;
  },

  // Gemini API key (bring-your-own-key; the sole AI provider)
  /** Whether AI is usable: 'user' = your own key, 'none' = not configured. */
  async getGeminiKeyStatus() {
    return apiRequest<{ configured: boolean; source: 'user' | 'none'; verifiedAt: string | null }>(
      '/api/auth/gemini-key'
    );
  },

  /** Verifies the key against Google server-side, then stores it encrypted. */
  async saveGeminiKey(apiKey: string) {
    return apiRequest<{ message: string; source: string; verifiedAt: string }>('/api/auth/gemini-key', {
      method: 'PUT',
      body: JSON.stringify({ apiKey }),
    });
  },

  async removeGeminiKey() {
    return apiRequest<{ message: string }>('/api/auth/gemini-key', {
      method: 'DELETE',
    });
  },

  /** Changes the password; clears the session (server revokes all refresh sessions). */
  async changePassword(body: { currentPassword: string; newPassword: string }) {
    return apiRequest<{ message: string }>('/api/auth/password', {
      method: 'PUT',
      body: JSON.stringify(body),
    });
  },

  async logout() {
    try {
      await apiRequest<{ message: string }>('/api/auth/logout', {
        method: 'POST',
        body: JSON.stringify({}),
      });
    } finally {
      removeToken();
    }
  },

  // Events
  async getEvents() {
    return apiRequest<any[]>('/api/events');
  },

  async getEventById(eventId: string) {
    return apiRequest<any>(`/api/events/${eventId}`);
  },

  async createEvent(eventData: {
    name: string;
    description?: string;
    faqThreshold?: number;
    instagramHandle?: string;
    websiteUrl?: string;
    contactNumber?: string;
    appointmentLink?: string;
    useAIIntro?: boolean;
    details?: any;
  }) {
    return apiRequest<{ event: any; aiPrompts?: any[] }>('/api/events', {
      method: 'POST',
      body: JSON.stringify(eventData),
    });
  },

  async joinEvent(inviteCode: string) {
    return apiRequest<{ message: string; event: any }>('/api/events/join', {
      method: 'POST',
      body: JSON.stringify({ inviteCode }),
    });
  },

  // FAQs
  async getFaqs(eventId: string) {
    return apiRequest<any[]>(`/api/faqs?eventId=${eventId}`);
  },

  async createFaq(faq: { question: string; answer: string; eventId: string; platforms?: string[] }) {
    return apiRequest<any>('/api/faqs', {
      method: 'POST',
      body: JSON.stringify(faq),
    });
  },

  async updateFaq(id: string, faq: { question?: string; answer?: string; platforms?: string[] }) {
    return apiRequest<any>(`/api/faqs/${id}`, {
      method: 'PUT',
      body: JSON.stringify(faq),
    });
  },

  /** Adds several FAQs in one request (used by the Smart FAQ builder). */
  async createFaqsBulk(
    eventId: string,
    faqs: { question: string; answer: string; platforms?: string[] }[],
    platforms?: string[]
  ) {
    return apiRequest<{
      created: number;
      skipped: number;
      skippedFaqs: { question: string; reason?: string }[];
      failed: number;
      failedFaqs: { question: string; reason?: string }[];
      truncated: boolean;
      faqs: any[];
      embeddingWarning?: string;
      message: string;
    }>('/api/faqs/bulk', {
      method: 'POST',
      body: JSON.stringify({ eventId, faqs, ...(platforms ? { platforms } : {}) }),
    });
  },

  async deleteFaq(id: string) {
    return apiRequest<{ message: string }>(`/api/faqs/${id}`, {
      method: 'DELETE',
    });
  },

  // Analytics
  async getAnalytics(eventId: string) {
    return apiRequest<any>(`/api/analytics?eventId=${eventId}`);
  },

  // Settings
  async getSettings() {
    return apiRequest<any>('/api/settings');
  },

  async updateSettings(settings: {
    similarityThreshold?: number;
    maxSuggestions?: number;
    autoRespond?: boolean;
    notificationEmail?: string;
  }) {
    return apiRequest<any>('/api/settings', {
      method: 'PUT',
      body: JSON.stringify(settings),
    });
  },

  // Unknown Questions & Suggestions
  async getUnknownQuestions(eventId: string) {
    return apiRequest<any[]>(`/api/unknown-questions?eventId=${eventId}`);
  },

  async getSuggestions(eventId: string) {
    return apiRequest<any[]>(`/api/suggestions?eventId=${eventId}`);
  },

  // Moderation
  async getModerationEvents(eventId: string) {
    return apiRequest<any[]>(`/api/events/${eventId}/moderation`);
  },

  // Conversations & Messages (paginated)
  async getConversations(eventId: string, status?: string, page = 1, limit = 20) {
    const params = new URLSearchParams({ page: String(page), limit: String(limit) });
    if (status && status !== 'All') params.set('status', status);
    return apiRequest<{ data: any[]; total: number; page: number; totalPages: number }>(
      `/api/events/${eventId}/conversations?${params.toString()}`
    );
  },

  async getMessages(eventId: string, conversationId: string, page = 1, limit = 50) {
    const params = new URLSearchParams({ page: String(page), limit: String(limit) });
    return apiRequest<{ data: any[]; total: number; page: number; totalPages: number }>(
      `/api/events/${eventId}/conversations/${conversationId}/messages?${params.toString()}`
    );
  },

  /** Sends a human (manual) reply through the conversation's channel bot. */
  async sendManualReply(eventId: string, conversationId: string, text: string) {
    return apiRequest<any>(`/api/events/${eventId}/conversations/${conversationId}/reply`, {
      method: 'POST',
      body: JSON.stringify({ text }),
    });
  },

  /**
   * Live inbox stream URL (Server-Sent Events). EventSource can't set an
   * Authorization header, so the short-lived access token is passed via
   * ?token=. Callers must close the EventSource on unmount.
   */
  getConversationStreamUrl(eventId: string): string {
    const token = getToken() || '';
    return `${API_BASE_URL}/api/events/${encodeURIComponent(eventId)}/conversations/stream?token=${encodeURIComponent(token)}`;
  },

  // --------------------------------------------------------------------------
  // Channel integrations (Discord / Slack / Telegram)
  //
  // Connections are established by redirecting the browser to the provider, so
  // there is no "save credentials" call — the backend performs the OAuth
  // round-trip and stores the tokens itself.
  // --------------------------------------------------------------------------

  /** Per-platform connection state, keyed by platform. Never includes tokens. */
  async getIntegrationStatus(eventId: string) {
    return apiRequest<Record<string, IntegrationState>>(`/api/events/${eventId}/integrations`);
  },

  /**
   * Step 1 of connecting Discord/Slack. Returns the provider's consent URL; the
   * caller navigates there. Deliberately a POST so the access token stays in the
   * Authorization header rather than the query string.
   */
  async beginOAuthConnect(platform: 'discord' | 'slack', eventId: string) {
    return apiRequest<{ authorizeUrl: string }>(`/api/oauth/${platform}/connect`, {
      method: 'POST',
      body: JSON.stringify({ eventId }),
    });
  },

  /** Whether the server has app credentials configured for this platform. */
  async getOAuthStatus(platform: 'discord' | 'slack' | 'telegram') {
    return apiRequest<OAuthPlatformStatus>(`/api/oauth/${platform}/status`);
  },

  /**
   * Telegram has no bot OAuth, so it uses a token from @BotFather instead.
   * `verifyTelegramToken` checks the token against Telegram before the user
   * commits to it, so a typo isn't discovered after saving.
   */
  async verifyTelegramToken(token: string) {
    return apiRequest<{
      valid: boolean;
      botUsername: string | null;
      error?: string;
      privacyModeEnabled?: boolean;
    }>('/api/oauth/telegram/verify', {
      method: 'POST',
      body: JSON.stringify({ token }),
    });
  },

  async connectTelegramBot(eventId: string, token: string) {
    return apiRequest<{
      connected: boolean;
      botUsername: string;
      privacyModeEnabled?: boolean;
      warning?: string;
    }>('/api/oauth/telegram/connect', {
      method: 'POST',
      body: JSON.stringify({ eventId, token }),
    });
  },

  /** Restarts a saved connection whose socket failed to open. */
  async reconnectIntegration(eventId: string, platform: string) {
    return apiRequest<IntegrationState>(`/api/events/${eventId}/integrations/${platform}/reconnect`, {
      method: 'POST',
      body: JSON.stringify({}),
    });
  },

  /** Stops the adapter and deletes the stored (encrypted) credentials. */
  async disconnectIntegration(eventId: string, platform: string) {
    return apiRequest<{ disconnected: boolean }>(`/api/oauth/${platform}/disconnect`, {
      method: 'DELETE',
      body: JSON.stringify({ eventId }),
    });
  },

  /** Lists the channels a connected bot can see + the current allow-list. */
  async getIntegrationChannels(eventId: string, platform: 'discord' | 'slack') {
    return apiRequest<{
      platform: string;
      channels: { id: string; name: string; topic?: string }[];
      selected: string[];
    }>(`/api/events/${eventId}/integrations/${platform}/channels`);
  },

  /** Restricts a connected bot to specific channels (empty = all channels). */
  async setIntegrationChannels(eventId: string, platform: string, channelIds: string[]) {
    return apiRequest<{ platform: string; channels: string[]; status: IntegrationState }>(
      `/api/events/${eventId}/integrations/${platform}/channels`,
      {
        method: 'PUT',
        body: JSON.stringify({ channelIds }),
      }
    );
  },

  // --------------------------------------------------------------------------
  // FAQ import — pull existing Q&A out of a connected channel
  // --------------------------------------------------------------------------

  /**
   * Channels that FAQs can be imported from. Only Discord and Slack support
   * this: the Telegram Bot API gives bots no access to chat history.
   */
  async getImportSources(eventId: string, platform: string) {
    return apiRequest<{ platform: string; sources: { id: string; name: string; topic?: string }[] }>(
      `/api/events/${eventId}/integrations/${platform}/import-sources`
    );
  },

  /** Imports pinned Q&A from the chosen channels as FAQs. */
  async importFaqs(eventId: string, platform: string, sourceIds: string[], limit?: number) {
    return apiRequest<{
      imported: number;
      skipped: number;
      failed: number;
      truncated: boolean;
      faqs: { id: string; question: string }[];
      embeddingWarning?: string;
      message: string;
    }>(`/api/events/${eventId}/integrations/${platform}/import-faqs`, {
      method: 'POST',
      body: JSON.stringify({ sourceIds, limit }),
    });
  },

  // Team
  async getTeamMembers(eventId: string) {
    return apiRequest<any[]>(`/api/events/${eventId}/team`);
  },

  async inviteTeamMember(eventId: string, data: { email: string; role?: string; platformAccess?: string[] }) {
    return apiRequest<any>(`/api/events/${eventId}/team/invite`, {
      method: 'POST',
      body: JSON.stringify(data),
    });
  },

  async removeTeamMember(eventId: string, memberId: string) {
    return apiRequest<any>(`/api/events/${eventId}/team/${memberId}`, {
      method: 'DELETE',
    });
  },

  // AI Ask - runs the same LangGraph pipeline as the channel bots
  async askAI(question: string, eventId?: string) {
    const params = new URLSearchParams({ question });
    if (eventId) params.set('eventId', eventId);
    return apiRequest<{ answer: string; confidence: number; matched: boolean }>(
      `/api/ai/ask?${params.toString()}`
    );
  },

  /**
   * Draft FAQs from an event paragraph using the user's Gemini key. Drafts are
   * not saved until the user selects them and calls createFaqsBulk.
   */
  async generateFaqDrafts(eventId: string, description: string) {
    return apiRequest<{
      faqs: { question: string; answer: string; duplicate?: boolean }[];
      generated: number;
      message?: string;
    }>('/api/ai/faq-drafts', {
      method: 'POST',
      body: JSON.stringify({ eventId, description }),
    });
  },
};