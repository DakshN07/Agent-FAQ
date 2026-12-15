import preview from '../../.storybook/preview';

import { fn, userEvent } from 'storybook/test';

import TelegramConnectDialog from './TelegramConnectDialog';

const TOKEN = '123456789:AAE-storybook-token';

const meta = preview.meta({
  title: 'Components/TelegramConnectDialog',
  component: TelegramConnectDialog,
  parameters: { layout: 'fullscreen' },
  args: {
    eventId: 'event_123',
    onClose: fn(),
    onConnected: fn(),
  },
});

export const Default = meta.story({});

export const InvalidToken = meta.story({
  parameters: {
    api: {
      verifyTelegramToken: { valid: false, error: 'Telegram did not accept that token.' },
    },
  },
  play: async ({ canvas }) => {
    await userEvent.type(canvas.getByPlaceholderText(/^123456789:/), TOKEN);
    await userEvent.click(canvas.getByRole('button', { name: 'Check token' }));
    await canvas.findByText('Telegram did not accept that token.');
  },
});

export const VerifiedBot = meta.story({
  parameters: {
    api: {
      verifyTelegramToken: { valid: true, botUsername: 'agentfaq_bot' },
    },
  },
  play: async ({ canvas }) => {
    await userEvent.type(canvas.getByPlaceholderText(/^123456789:/), TOKEN);
    await userEvent.click(canvas.getByRole('button', { name: 'Check token' }));
    await canvas.findByText('@agentfaq_bot');
  },
});
