import preview from '../../.storybook/preview';

import { fn } from 'storybook/test';

import ConnectButton from './ConnectButton';

// The four states the button can be in, plus the redirect-failure path.
// `onConnect` / `onRefresh` are spy args: the parent owns the real behaviour
// (redirect vs. dialog), so stories only need to prove the UI reacts.
const meta = preview.meta({
  title: 'Components/ConnectButton',
  component: ConnectButton,
  parameters: { layout: 'centered' },
  args: {
    platform: 'discord',
    eventId: 'event_123',
    state: { connected: false, running: false },
    redirectReason: null,
    onConnect: fn(),
    onRefresh: fn(),
  },
});

export const Disconnected = meta.story({});

export const Connected = meta.story({
  args: {
    state: { connected: true, running: true, label: 'Acme HQ' },
  },
});

// Credentials saved but the adapter socket is down - the amber warning state.
export const SavedButNotRunning = meta.story({
  args: {
    state: {
      connected: true,
      running: false,
      label: 'Acme HQ',
      runtimeError: 'Bot is offline - reconnect to bring it back.',
    },
  },
});

// Returning from the provider with ?connected=none&reason=declined.
export const RedirectDeclined = meta.story({
  args: { redirectReason: 'declined' },
  play: async ({ canvas }) => {
    await canvas.findByText('You cancelled the authorization.');
  },
});

export const NoEventSelected = meta.story({
  args: { eventId: null },
});
