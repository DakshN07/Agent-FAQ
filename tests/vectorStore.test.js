jest.mock('mongoose', () => ({
  connection: { readyState: 0 },
}));

jest.mock('../models/Faq', () => ({
  find: jest.fn(),
  countDocuments: jest.fn(),
}));

const mongoose = require('mongoose');
const Faq = require('../models/Faq');
const vectorStore = require('../services/vectorStore');

function mockFaqList(faqs) {
  Faq.find.mockReturnValue({
    select: jest.fn().mockReturnValue({
      lean: jest.fn().mockResolvedValue(faqs),
    }),
  });
}

beforeEach(() => {
  jest.clearAllMocks();
  mongoose.connection.readyState = 0;
});

describe('vectorStore (MongoDB embeddings)', () => {
  describe('searchSimilar', () => {
    it('ranks the event FAQs by cosine similarity and returns result objects for the FAQ agent', async () => {
      mockFaqList([
        {
          _id: 'faq-a',
          eventId: 'evt1',
          question: 'How do I reset my password?',
          answer: 'Use the forgot password link.',
          embedding: [0, 1],
        },
        {
          _id: 'faq-b',
          eventId: 'evt1',
          question: 'Where is the schedule?',
          answer: 'Check the events page.',
          embedding: [1, 0],
        },
      ]);

      const results = await vectorStore.searchSimilar('evt1', [0.9, 0.1], 3);

      expect(Faq.find).toHaveBeenCalledWith({
        eventId: 'evt1',
        'embedding.0': { $exists: true },
      });
      expect(results).toHaveLength(2);
      expect(results[0].id).toBe('faq-b');
      expect(results[0].score).toBeGreaterThan(0.99);
      expect(results[0].payload).toMatchObject({
        faqId: 'faq-b',
        eventId: 'evt1',
        question: 'Where is the schedule?',
        answer: 'Check the events page.',
      });
      expect(results[1].id).toBe('faq-a');
    });

    it('respects the result limit', async () => {
      mockFaqList([
        { _id: 'a', eventId: 'evt1', question: 'A', answer: 'A', embedding: [1, 0] },
        { _id: 'b', eventId: 'evt1', question: 'B', answer: 'B', embedding: [1, 0] },
        { _id: 'c', eventId: 'evt1', question: 'C', answer: 'C', embedding: [1, 0] },
      ]);

      const results = await vectorStore.searchSimilar('evt1', [1, 0], 2);
      expect(results).toHaveLength(2);
    });

    it('rejects a search without a valid vector', async () => {
      await expect(vectorStore.searchSimilar('evt1', [], 3)).rejects.toThrow(
        /valid embedding vector/
      );
    });
  });

  describe('syncFaqVector / deleteFaq', () => {
    it('reports whether the FAQ has an embedding', async () => {
      await expect(vectorStore.syncFaqVector({ _id: 'a', embedding: [0.1, 0.2] })).resolves.toBe(true);
      await expect(vectorStore.syncFaqVector({ _id: 'b', embedding: [] })).resolves.toBe(false);
      await expect(vectorStore.syncFaqVector(null)).resolves.toBe(false);
    });

    it('deleteFaq is a safe no-op because vectors live on the Mongo document', async () => {
      await expect(vectorStore.deleteFaq('faq-a')).resolves.toBe(true);
    });
  });

  describe('getHealth', () => {
    it('reports the MongoDB-backed FAQ index when connected', async () => {
      mongoose.connection.readyState = 1;
      Faq.countDocuments
        .mockResolvedValueOnce(2) // total FAQs
        .mockResolvedValueOnce(1); // FAQs with embeddings

      const health = await vectorStore.getHealth();

      expect(health).toMatchObject({
        backend: 'mongodb',
        collection: 'faqs',
        status: 'ok',
        totalFaqs: 2,
        points: 1,
        missingEmbeddings: 1,
      });
    });

    it('reports uninitialized when FAQs exist without embeddings', async () => {
      mongoose.connection.readyState = 1;
      Faq.countDocuments
        .mockResolvedValueOnce(3)
        .mockResolvedValueOnce(0);

      const health = await vectorStore.getHealth();

      expect(health.status).toBe('uninitialized');
      expect(health.message).toMatch(/backfill-embeddings/);
    });

    it('returns an error object when MongoDB is disconnected', async () => {
      mongoose.connection.readyState = 0;
      const health = await vectorStore.getHealth();

      expect(health).toMatchObject({
        backend: 'mongodb',
        status: 'error',
        exists: false,
      });
    });
  });
});
