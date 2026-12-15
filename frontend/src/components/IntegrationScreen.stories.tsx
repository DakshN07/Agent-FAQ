import preview from '../../.storybook/preview';

import { fn } from 'storybook/test';

import IntegrationScreen from './IntegrationScreen';

// Uses `useRouter` from next/navigation; the Next.js framework mock only
// activates when `parameters.nextjs.appDirectory` is set.
const meta = preview.meta({
  title: 'Components/IntegrationScreen',
  component: IntegrationScreen,
  parameters: {
    layout: 'fullscreen',
    nextjs: { appDirectory: true },
  },
  args: {
    selectedChannels: ['Discord', 'Telegram'],
    orgName: 'Acme Inc.',
    onComplete: fn(),
  },
});

export const Setup = meta.story({});

export const NoChannelsSelected = meta.story({
  args: { selectedChannels: [] },
});

// Long workspace names must not break the header paragraph.
export const LongWorkspaceName = meta.story({
  args: {
    orgName: 'Northwind International Customer Experience Team',
    selectedChannels: ['Discord', 'Telegram', 'Slack'],
  },
});
