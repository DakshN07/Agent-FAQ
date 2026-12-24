/**
 * Standalone FAQ seeder (development / one-off operator helper).
 * Usage: node seed.js
 *
 * Requires MONGO_URI in `.env` and your own GEMINI_API_KEY exported in your
 * shell for this single run. The running API never reads a shared AI key;
 * normal accounts save their own Gemini keys encrypted in MongoDB.
 */
require('dotenv').config();
const mongoose = require('mongoose');
const Faq = require('./models/Faq');
const { getEmbedding } = require('./services/embedding');
const { GEMINI_TASK_TYPES } = require('./config/ai');

const MONGO_URI = process.env.MONGO_URI;
const guildId = process.env.SEED_GUILD_ID || '1377306965872611388';

const faqs = [
  {
    question: 'Is coffee provided in the hackathon?',
    answer: 'Yes, coffee will be available throughout the event.',
  },
  {
    question: 'Will there be Wi-Fi at the venue?',
    answer: 'Yes, high-speed Wi-Fi will be provided to all participants.',
  },
  {
    question: 'Are there resting areas at the hackathon?',
    answer: 'Yes, there will be designated rest zones with bean bags and beds.',
  },
  {
    question: 'Are goodies provided in the hackathon?',
    answer: 'Yes, participants will receive goodies during the event.',
  },
  {
    question: 'Will we receive goodies?',
    answer: 'Yes, each participant receives a goodie bag.',
  },
];

async function seed() {
  if (!MONGO_URI) {
    console.error('MONGO_URI is not set.');
    process.exit(1);
  }

  const apiKey = process.env.GEMINI_API_KEY;
  if (!apiKey) {
    console.error(
      'GEMINI_API_KEY is required for this one-off seeder. Export your own Gemini key in the shell first.'
    );
    process.exit(1);
  }

  await mongoose.connect(MONGO_URI);
  console.log('Connected to MongoDB');

  await Faq.deleteMany({ guildId });

  for (const item of faqs) {
    const embedding = await getEmbedding(item.question, {
      apiKey,
      taskType: GEMINI_TASK_TYPES.DOCUMENT,
      throwOnError: true,
    });
    await Faq.create({
      guildId,
      question: item.question,
      answer: item.answer,
      embedding: embedding || undefined,
    });
    console.log(`Seeded: ${item.question}`);
  }

  console.log('Seeding complete.');
}

seed()
  .catch((err) => {
    console.error('Error seeding DB:', err);
    process.exitCode = 1;
  })
  .finally(() => mongoose.connection.close());
