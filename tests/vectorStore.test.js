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
const { GEMINI_EMBEDDING_DIMENSIONS } = require('../config/ai');

const unit = (index = 0) => {
  const vector = new Array(GEMINI_EMBEDDING_DIMENSIONS).fill(0);
  vector[index] = 1;
  return vector;
};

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
          embedding: unit(1),
        },
        {
          _id: 'faq-b',
          eventId: 'evt1',
          question: 'Where is the schedule?',
          answer: 'Check the events page.',
          embedding: unit(0),
        },
      ]);

      const results = await vectorStore.searchSimilar('evt1', unit(0), 3);

      expect(Faq.find).toHaveBeenCalledWith({
        eventId: 'evt1',
        embedding: { $size: GEMINI_EMBEDDING_DIMENSIONS },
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

    it('ignores legacy vectors with incompatible dimensions', async () => {
      const legacyEmbedding = new Array(1024).fill(0);
      legacyEmbedding[0] = 1;
      mockFaqList([
        {
          _id: 'legacy',
          eventId: 'evt1',
          question: 'Old FAQ',
          answer: 'Old answer',
          embedding: legacyEmbedding,
        },
        {
          _id: 'gemini',
          eventId: 'evt1',
          question: 'Gemini FAQ',
          answer: 'Gemini answer',
          embedding: unit(0),
        },
      ]);

      const results = await vectorStore.searchSimilar('evt1', unit(0), 3);

      expect(results).toHaveLength(1);
      expect(results[0].id).toBe('gemini');
      expect(results[0].score).toBeCloseTo(1, 10);
    });

    it('respects the result limit', async () => {
      mockFaqList([
        { _id: 'a', eventId: 'evt1', question: 'A', answer: 'A', embedding: unit(0) },
        { _id: 'b', eventId: 'evt1', question: 'B', answer: 'B', embedding: unit(0) },
        { _id: 'c', eventId: 'evt1', question: 'C', answer: 'C', embedding: unit(0) },
      ]);

      const results = await vectorStore.searchSimilar('evt1', unit(0), 2);
      expect(results).toHaveLength(2);
    });

    it('rejects a search without a valid Gemini-dimension vector', async () => {
      await expect(vectorStore.searchSimilar('evt1', [], 3)).rejects.toThrow(
        /valid 768-dimensional embedding vector/
      );
      await expect(
        vectorStore.searchSimilar('evt1', new Array(1024).fill(0.01), 3)
      ).rejects.toThrow(/valid 768-dimensional embedding vector/);
    });
  });

  describe('syncFaqVector / deleteFaq', () => {
    it('reports whether the FAQ has a compatible Gemini embedding', async () => {
      await expect(vectorStore.syncFaqVector({ _id: 'a', embedding: unit(0) })).resolves.toBe(true);
      await expect(vectorStore.syncFaqVector({ _id: 'b', embedding: [] })).resolves.toBe(false);
      await expect(
        vectorStore.syncFaqVector({ _id: 'c', embedding: new Array(1024).fill(0) })
      ).resolves.toBe(false);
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
        .mockResolvedValueOnce(1); // FAQs with compatible Gemini embeddings

      const health = await vectorStore.getHealth();

      expect(health).toMatchObject({
        backend: 'mongodb',
        collection: 'faqs',
        status: 'ok',
        totalFaqs: 2,
        points: 1,
        missingEmbeddings: 1,
        embeddingDimensions: GEMINI_EMBEDDING_DIMENSIONS,
        embeddingModel: 'gemini-embedding-001',
      });
      expect(Faq.countDocuments).toHaveBeenNthCalledWith(2, {
        embedding: { $size: GEMINI_EMBEDDING_DIMENSIONS },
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
      expect(health.message).toMatch(/Gemini/);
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
