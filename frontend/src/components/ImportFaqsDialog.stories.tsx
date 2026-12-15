import preview from '../../.storybook/preview';

import { fn, userEvent } from 'storybook/test';

import ImportFaqsDialog from './ImportFaqsDialog';

const SOURCES = [
  { id: '1', name: 'support', topic: 'Customer questions' },
  { id: '2', name: 'general', topic: 'Announcements and chatter' },
  { id: '3', name: 'billing' },
  { id: '4', name: 'random' },
];

const meta = preview.meta({
  title: 'Components/ImportFaqsDialog',
  component: ImportFaqsDialog,
  parameters: { layout: 'fullscreen' },
  args: {
    eventId: 'event_123',
    platform: 'discord',
    platformName: 'Discord',
    onClose: fn(),
    onImported: fn(),
  },
});

// The channel picker, with the first three channels pre-selected by default.
export const Channels = meta.story({
  parameters: { api: { getImportSources: { sources: SOURCES } } },
  play: async ({ canvas }) => {
    await canvas.findByText('support');
  },
});

export const NoReadableChannels = meta.story({
  parameters: { api: { getImportSources: { sources: [] } } },
  play: async ({ canvas }) => {
    await canvas.findByText(/No readable channels found/);
  },
});

// The result panel after a successful import.
export const Imported = meta.story({
  parameters: {
    api: {
      getImportSources: { sources: SOURCES },
      importFaqs: { imported: 2, skipped: 1, message: 'Imported 2 FAQs from Discord.' },
    },
  },
  play: async ({ canvas }) => {
    await canvas.findByText('support');
    await userEvent.click(canvas.getByRole('button', { name: /Import from 3/ }));
    await canvas.findByText('Imported 2 FAQs from Discord.');
  },
});

export const LoadFailed = meta.story({
  parameters: {
    api: {
      getImportSources: () => Promise.reject(new Error('Missing permissions to list channels.')),
    },
  },
  play: async ({ canvas }) => {
    await canvas.findByText('Missing permissions to list channels.');
  },
});

// A pending request keeps the spinner up; the promise intentionally never settles.
export const Loading = meta.story({
  parameters: {
    api: { getImportSources: () => new Promise(() => {}) },
  },
});
