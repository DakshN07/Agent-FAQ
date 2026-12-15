/**
 * Storybook stand-in for `src/lib/api.ts`.
 *
 * `.storybook/main.ts` aliases `@/lib/api` to this file, so stories never hit
 * the real backend (localhost:4000) or depend on network timing. Each story
 * declares the responses it needs:
 *
 *   parameters: {
 *     api: {
 *       getImportSources: { sources: [...] },          // static value
 *       verifyTelegramToken: async () => ({ valid: true }), // or function
 *     },
 *   }
 *
 * A decorator in `.storybook/preview.tsx` copies that object onto
 * `globalThis.__STORYBOOK_API_HANDLERS__` before the story renders.
 *
 * Calling a method with no mock fails loudly instead of hanging or rendering
 * a fake-success state, so missing mocks show up in the first build.
 */

export const USER_KEY = 'agent_faq_user';
export const EVENT_KEY = 'agent_faq_active_event';

const handlers = (): Record<string, unknown> => {
  const globalStore = globalThis as unknown as {
    __STORYBOOK_API_HANDLERS__?: Record<string, unknown>;
  };
  return globalStore.__STORYBOOK_API_HANDLERS__ ?? {};
};

const call = (method: string, args: unknown[]): Promise<unknown> => {
  const mock = handlers();
  if (!(method in mock)) {
    return Promise.reject(
      new Error(
        `[storybook] api.${method}() was called but has no mock. ` +
          `Add parameters.api.${method} to the story.`
      )
    );
  }
  const handler = mock[method];
  return Promise.resolve(typeof handler === 'function' ? handler(...args) : handler);
};

/** Proxy that behaves like the real `api` object, backed by story parameters. */
export const api = new Proxy({} as Record<string, (...args: unknown[]) => Promise<unknown>>, {
  get: (_target, property: string) => (...args: unknown[]) => call(property, args),
});

// The remaining runtime exports are unused by the stories, but keeping them
// here means any component that imports `@/lib/api` keeps working.
export const getToken = (): string | null => 'storybook-token';
export const setToken = (_token: string): void => {};
export const removeToken = (): void => {};
export const getStoredUser = (): unknown => ({ id: 'storybook-user', email: 'story@example.com' });
export const setStoredUser = (_user: unknown): void => {};
export const getStoredActiveEventId = (): string | null => 'event_storybook';
export const setStoredActiveEventId = (_eventId: string): void => {};
