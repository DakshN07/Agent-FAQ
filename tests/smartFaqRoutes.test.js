const express = require('express');
const request = require('supertest');
const jwt = require('jsonwebtoken');
const mongoose = require('mongoose');

const mockEventFindById = jest.fn();
jest.mock('../models/Event', () => ({
  findById: (...args) => mockEventFindById(...args),
}));

const mockFaqFind = jest.fn();
const mockFaqCreate = jest.fn();
jest.mock('../models/Faq', () => ({
  find: (...args) => mockFaqFind(...args),
  create: (...args) => mockFaqCreate(...args),
}));

const mockResolveGeminiKey = jest.fn();
jest.mock('../services/geminiKey', () => ({
  resolveGeminiKey: (...args) => mockResolveGeminiKey(...args),
}));

const mockGenerateFaqDrafts = jest.fn();
jest.mock('../services/ai', () => ({
  generateFaqDrafts: (...args) => mockGenerateFaqDrafts(...args),
}));

const mockGetEmbedding = jest.fn();
jest.mock('../services/embedding', () => ({
  getEmbedding: (...args) => mockGetEmbedding(...args),
}));

const mockSyncFaqVector = jest.fn();
jest.mock('../services/vectorStore', () => ({
  syncFaqVector: (...args) => mockSyncFaqVector(...args),
  deleteFaq: jest.fn(),
}));

const config = require('../config/env');
const aiRouter = require('../routes/ai');
const faqsRouter = require('../routes/faqs');

const app = express();
app.use(express.json());
app.use('/api/ai', aiRouter);
app.use('/api/faqs', faqsRouter);

const userId = new mongoose.Types.ObjectId().toString();
const eventId = new mongoose.Types.ObjectId().toString();
const token = jwt.sign({ id: userId }, config.jwt.secret, { expiresIn: '15m' });

function fakeEvent(overrides = {}) {
  return {
    _id: eventId,
    name: 'Dev Conf',
    description: 'Saved event paragraph with venue details.',
    details: { venue: 'Hall A', time: '9am' },
    managerId: userId,
    ...overrides,
  };
}

function emptyFaqQuery() {
  return { select: jest.fn().mockResolvedValue([]) };
}

function faqQueryWith(questions) {
  return {
    select: jest.fn().mockResolvedValue(
      questions.map((question) => ({ question }))
    ),
  };
}

function fakeEmbedding() {
  return Array.from({ length: 768 }, (_, index) => (index === 0 ? 1 : 0));
}

beforeEach(() => {
  mockEventFindById.mockReset().mockResolvedValue(fakeEvent());
  mockFaqFind.mockReset().mockReturnValue(emptyFaqQuery());
  mockFaqCreate.mockReset().mockImplementation(async (doc) => ({
    _id: new mongoose.Types.ObjectId(),
    ...doc,
    createdAt: new Date('2026-01-01T00:00:00.000Z'),
    updatedAt: new Date('2026-01-01T00:00:00.000Z'),
  }));
  mockResolveGeminiKey.mockReset().mockResolvedValue({
    key: 'g'.repeat(32),
    source: 'user',
  });
  mockGenerateFaqDrafts.mockReset();
  mockGetEmbedding.mockReset().mockImplementation(async () => fakeEmbedding());
  mockSyncFaqVector.mockReset().mockResolvedValue(true);
});

describe('POST /api/ai/faq-drafts', () => {
  const auth = (req) => req.set('Authorization', `Bearer ${token}`);

  it('requires authentication', async () => {
    const res = await request(app)
      .post('/api/ai/faq-drafts')
      .send({ eventId, description: 'Unused' });

    expect(res.status).toBe(401);
    expect(mockEventFindById).not.toHaveBeenCalled();
  });

  it('returns drafts marked as duplicates when they match existing FAQs', async () => {
    mockFaqFind.mockReturnValue(faqQueryWith(['How do I register?']));
    mockGenerateFaqDrafts.mockResolvedValue([
      { question: 'how do i register', answer: 'Use the form.' },
      { question: 'Where is the venue?', answer: 'Hall A.' },
    ]);

    const req = auth(
      request(app)
        .post('/api/ai/faq-drafts')
        .send({ eventId, description: 'Dev Conf is at Hall A. Register online.' })
    );
    const res = await req;

    expect(res.status).toBe(200);
    expect(res.body.faqs).toEqual([
      { question: 'how do i register', answer: 'Use the form.', duplicate: true },
      { question: 'Where is the venue?', answer: 'Hall A.', duplicate: false },
    ]);
    expect(res.body.generated).toBe(2);
    expect(mockGenerateFaqDrafts).toHaveBeenCalledWith(
      expect.objectContaining({
        description: 'Dev Conf is at Hall A. Register online.',
        existingQuestions: ['How do I register?'],
        apiKey: 'g'.repeat(32),
        throwOnError: true,
      })
    );
  });

  it('falls back to the saved event description when no paragraph is supplied', async () => {
    mockGenerateFaqDrafts.mockResolvedValue([]);

    const res = await auth(
      request(app).post('/api/ai/faq-drafts').send({ eventId })
    );

    expect(res.status).toBe(200);
    expect(res.body.faqs).toEqual([]);
    expect(res.body.message).toMatch(/did not return any usable FAQ drafts/i);
    expect(mockGenerateFaqDrafts).toHaveBeenCalledWith(
      expect.objectContaining({
        description: 'Saved event paragraph with venue details.',
      })
    );
  });

  it('rejects a paragraph that is too long', async () => {
    const res = await auth(
      request(app)
        .post('/api/ai/faq-drafts')
        .send({ eventId, description: 'x'.repeat(8001) })
    );

    expect(res.status).toBe(400);
    expect(res.body.error).toMatch(/maximum 8000 characters/i);
    expect(mockGenerateFaqDrafts).not.toHaveBeenCalled();
  });

  it('returns 503 with a clear code when the user has no Gemini key', async () => {
    mockResolveGeminiKey.mockResolvedValue({ key: null, source: 'none' });

    const res = await auth(
      request(app)
        .post('/api/ai/faq-drafts')
        .send({ eventId, description: 'A paragraph' })
    );

    expect(res.status).toBe(503);
    expect(res.body.code).toBe('GEMINI_KEY_MISSING');
    expect(res.body.error).toMatch(/Settings -> API Keys/i);
    expect(mockGenerateFaqDrafts).not.toHaveBeenCalled();
  });

  it('maps Gemini quota errors to actionable 429 responses', async () => {
    mockGenerateFaqDrafts.mockRejectedValue(
      Object.assign(new Error('429 Too Many Requests'), { status: 429 })
    );

    const res = await auth(
      request(app)
        .post('/api/ai/faq-drafts')
        .send({ eventId, description: 'A paragraph' })
    );

    expect(res.status).toBe(429);
    expect(res.body.code).toBe('GEMINI_RATE_LIMITED');
    expect(res.body.error).toMatch(/rate limit or quota/i);
  });
});

describe('POST /api/faqs/bulk', () => {
  const auth = (req) => req.set('Authorization', `Bearer ${token}`);

  it('adds new FAQs, skips duplicate questions, and embeds with the user key', async () => {
    mockFaqFind.mockReturnValue(faqQueryWith(['How do I register?']));

    const res = await auth(
      request(app)
        .post('/api/faqs/bulk')
        .send({
          eventId,
          faqs: [
            { question: 'how do I register', answer: 'Old answer.' },
            { question: 'Where is the venue?', answer: 'Hall A.' },
            { question: 'What time does it start?', answer: '9am.' },
          ],
        })
    );

    expect(res.status).toBe(201);
    expect(res.body.created).toBe(2);
    expect(res.body.skipped).toBe(1);
    expect(res.body.failed).toBe(0);
    expect(res.body.faqs.map((faq) => faq.question)).toEqual([
      'Where is the venue?',
      'What time does it start?',
    ]);
    expect(res.body.faqs[0].embedding).toBeUndefined();
    expect(res.body.embeddingWarning).toBeUndefined();
    expect(mockGetEmbedding).toHaveBeenCalledTimes(2);
    expect(mockFaqCreate).toHaveBeenCalledTimes(2);
    expect(mockFaqCreate.mock.calls[0][0]).toMatchObject({
      eventId,
      question: 'Where is the venue?',
      answer: 'Hall A.',
      platforms: [],
    });
    expect(mockFaqCreate.mock.calls[0][0].embedding).toHaveLength(768);
    expect(mockSyncFaqVector).toHaveBeenCalledTimes(2);
  });

  it('returns 400 when no valid FAQ is provided', async () => {
    const res = await auth(
      request(app)
        .post('/api/faqs/bulk')
        .send({ eventId, faqs: [] })
    );

    expect(res.status).toBe(400);
    expect(res.body.error).toMatch(/non-empty array/i);
  });

  it('saves FAQs without embeddings and warns clearly when no key is saved', async () => {
    mockResolveGeminiKey.mockResolvedValue({ key: null, source: 'none' });

    const res = await auth(
      request(app)
        .post('/api/faqs/bulk')
        .send({
          eventId,
          faqs: [{ question: 'Where is the venue?', answer: 'Hall A.' }],
        })
    );

    expect(res.status).toBe(201);
    expect(res.body.created).toBe(1);
    expect(mockGetEmbedding).not.toHaveBeenCalled();
    expect(mockFaqCreate.mock.calls[0][0].embedding).toEqual([]);
    expect(res.body.embeddingWarning).toMatch(/no Gemini API key is saved/i);
  });

  it('stops embedding after a Gemini quota error but saves the remaining FAQs', async () => {
    mockGetEmbedding.mockRejectedValue(
      Object.assign(new Error('429 Too Many Requests'), { status: 429 })
    );

    const res = await auth(
      request(app)
        .post('/api/faqs/bulk')
        .send({
          eventId,
          faqs: [
            { question: 'Where is the venue?', answer: 'Hall A.' },
            { question: 'What time does it start?', answer: '9am.' },
          ],
        })
    );

    expect(res.status).toBe(201);
    expect(res.body.created).toBe(2);
    expect(mockGetEmbedding).toHaveBeenCalledTimes(1);
    expect(mockFaqCreate.mock.calls.every(([doc]) => doc.embedding.length === 0)).toBe(true);
    expect(res.body.embeddingWarning).toMatch(/rate limit or quota/i);
    expect(res.body.embeddingWarning).toMatch(/backfill-embeddings/i);
  });

  it('keeps the FAQ and reports the warning when an embedding fails for provider reasons', async () => {
    mockGetEmbedding.mockRejectedValue(
      Object.assign(new Error('503 Service Unavailable'), { status: 503 })
    );

    const res = await auth(
      request(app)
        .post('/api/faqs/bulk')
        .send({
          eventId,
          faqs: [{ question: 'Where is the venue?', answer: 'Hall A.' }],
        })
    );

    expect(res.status).toBe(201);
    expect(res.body.faqs).toHaveLength(1);
    expect(mockFaqCreate.mock.calls[0][0].embedding).toEqual([]);
    expect(res.body.embeddingWarning).toMatch(/could not be embedded/i);
  });
});
