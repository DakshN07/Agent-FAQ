import path from 'node:path';

import { defineMain } from '@storybook/nextjs-vite/node';

export default defineMain({
  "stories": [
    "../src/**/*.mdx",
    "../src/**/*.stories.@(js|jsx|mjs|ts|tsx)"
  ],
  "addons": [
    "@chromatic-com/storybook",
    "@storybook/addon-vitest",
    "@storybook/addon-a11y",
    "@storybook/addon-docs"
  ],
  "framework": "@storybook/nextjs-vite",
  "staticDirs": [
    "../public"
  ],
  async viteFinal(config) {
    // Components call `@/lib/api` on mount and on click. Point it at a
    // deterministic mock so stories never talk to the real backend.
    const apiMock = path.resolve(process.cwd(), '.storybook/api-mock.ts');

    const existing = config.resolve?.alias;
    const aliases = Array.isArray(existing)
      ? existing
      : typeof existing === 'object' && existing
        ? Object.entries(existing).map(([find, replacement]) => ({ find, replacement }))
        : [];

    return {
      ...config,
      resolve: {
        ...config.resolve,
        // Exact match, listed first: a generic `@` -> src alias must not win.
        alias: [{ find: /^@\/lib\/api$/, replacement: apiMock }, ...aliases],
      },
    };
  },
});
