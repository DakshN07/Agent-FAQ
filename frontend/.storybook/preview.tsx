import { definePreview } from '@storybook/nextjs-vite'

import '../src/app/globals.css'

/** Apply the per-story `parameters.api` object to the `@/lib/api` mock. */
const withApiMock = (Story: any, context: any) => {
  (globalThis as any).__STORYBOOK_API_HANDLERS__ = context.parameters.api ?? {};
  return <Story />;
};

export default definePreview({
  addons: [],
  decorators: [withApiMock],
  parameters: {
    controls: {
      matchers: {
       color: /(background|color)$/i,
       date: /Date$/i,
      },
    },
    // Snapshot every story at a phone and a desktop width.
    chromatic: { viewports: [390, 1280] },
  },
});
