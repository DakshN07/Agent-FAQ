/**
 * Re-embed FAQ and UnknownQuestion documents with Gemini embeddings.
 *
 * Run with:
 *   node scripts/backfill-embeddings.js           # missing + incompatible vectors
 *   node scripts/backfill-embeddings.js --all     # force a full refresh
 *
 * Gemini vectors are 768-dimensional. FAQs/UnknownQuestions written by an
 * earlier provider (for example legacy 1024-dimensional vectors) are
 * incompatible and are automatically selected for re-embedding.
 *
 * Strict BYOK: this script uses each event manager's own saved Gemini API key
 * (decrypted with JWT_SECRET), never a shared/server-wide key. Managers must
 * have added a Gemini key in Settings -> API Keys first. Requires MONGO_URI and
 * JWT_SECRET in the environment.
 */
require('dotenv').config();
const mongoose = require('mongoose');
const Event = require('../models/Event');
const Faq = require('../models/Faq');
const UnknownQuestion = require('../models/UnknownQuestion');
const { getEmbedding, isValidEmbedding } = require('../services/embedding');
const { resolveGeminiKey } = require('../services/geminiKey');
const { mapGeminiError, describeGeminiError } = require('../services/gemini');
const {
  GEMINI_EMBEDDING_DIMENSIONS,
  GEMINI_EMBEDDING_MODEL,
  GEMINI_TASK_TYPES,
} = require('../config/ai');

const FORCE_ALL = process.argv.includes('--all');
const DELAY_MS = Math.max(0, Number(process.env.BACKFILL_DELAY_MS) || 500);

const sleep = (ms) => new Promise((resolve) => setTimeout(resolve, ms));
const short = (text, max = 60) => {
  const value = String(text || '').replace(/\s+/g, ' ').trim();
  return value.length > max ? `${value.slice(0, max - 3)}...` : value;
};

async function backfill() {
  if (!process.env.MONGO_URI) {
    console.error('MONGO_URI is required.');
    process.exit(1);
  }
  if (!process.env.JWT_SECRET) {
    console.error('JWT_SECRET is required to decrypt each manager\'s saved Gemini key.');
    process.exit(1);
  }

  await mongoose.connect(process.env.MONGO_URI);
  console.log('Connected to MongoDB');
  console.log(
    `Target model: ${GEMINI_EMBEDDING_MODEL} (${GEMINI_EMBEDDING_DIMENSIONS} dims), ` +
      `mode: ${FORCE_ALL ? 're-embed all' : 'missing/incompatible only'}`
  );

  const [faqs, unknowns] = await Promise.all([
    Faq.find({}).lean(),
    UnknownQuestion.find({}).lean(),
  ]);

  const targets = [];
  for (const faq of faqs) {
    if (FORCE_ALL || !isValidEmbedding(faq.embedding)) {
      targets.push({ kind: 'FAQ', model: Faq, doc: faq, text: faq.question });
    }
  }
  for (const unknown of unknowns) {
    if (FORCE_ALL || !isValidEmbedding(unknown.embedding)) {
      targets.push({
        kind: 'UnknownQuestion',
        model: UnknownQuestion,
        doc: unknown,
        text: unknown.text,
      });
    }
  }

  console.log(
    `Found ${faqs.length} FAQs and ${unknowns.length} unknown questions; ` +
      `${targets.length} need Gemini re-embedding.\n`
  );
  if (targets.length === 0) {
    console.log('Nothing to do: all stored vectors are already compatible Gemini vectors.');
    return;
  }

  // Resolve owners once. Every document belongs to an event, and the event
  // manager's saved Gemini key pays for that event's embeddings.
  const eventIds = [...new Set(targets.map((t) => String(t.doc.eventId || '')).filter(Boolean))];
  const events = await Event.find({ _id: { $in: eventIds } }).select('managerId').lean();
  const ownerByEvent = new Map(events.map((event) => [String(event._id), String(event.managerId)]));

  const keyByOwner = new Map();
  async function keyForEvent(eventId) {
    const key = String(eventId || '');
    if (!key) return { key: null, reason: 'document has no eventId' };
    const ownerId = ownerByEvent.get(key);
    if (!ownerId) return { key: null, reason: 'event/manager not found' };

    if (!keyByOwner.has(ownerId)) {
      const resolved = await resolveGeminiKey({ userId: ownerId });
      keyByOwner.set(ownerId, resolved.key || null);
      if (!resolved.key) {
        console.warn(
          `Manager ${ownerId} has no saved Gemini key. They need to add one in Settings -> API Keys before their events can be re-embedded.`
        );
      }
    }
    const ownerKey = keyByOwner.get(ownerId);
    return ownerKey ? { key: ownerKey } : { key: null, reason: `manager ${ownerId} has no saved Gemini key` };
  }

  let success = 0;
  let failed = 0;
  let skipped = 0;
  let aborted = false;

  for (let index = 0; index < targets.length; index += 1) {
    const target = targets[index];
    const label = `${target.kind} ${target.doc._id}: "${short(target.text)}"`;
    const { key, reason } = await keyForEvent(target.doc.eventId);
    if (!key) {
      skipped += 1;
      console.warn(`  SKIP ${label} (${reason})`);
      continue;
    }

    try {
      const embedding = await getEmbedding(target.text, {
        apiKey: key,
        taskType: GEMINI_TASK_TYPES.DOCUMENT,
        throwOnError: true,
      });
      if (!embedding) throw new Error('Gemini returned no embedding.');

      await target.model.updateOne({ _id: target.doc._id }, { $set: { embedding } });
      success += 1;
      console.log(`  OK   ${label}`);
    } catch (err) {
      failed += 1;
      const mapped = mapGeminiError(err);
      console.error(`  FAIL ${label}: ${mapped ? `${mapped.code}: ${mapped.message}` : describeGeminiError(err)}`);

      // A quota/rate-limit error will fail every remaining call too. Stop early
      // so the operator sees the quota guidance instead of dozens of failures.
      if (mapped?.code === 'GEMINI_RATE_LIMITED') {
        aborted = true;
        const remaining = targets.length - index - 1;
        console.error(
          `Stopping early after ${remaining} unprocessed document${remaining === 1 ? '' : 's'} ` +
            'because the Gemini key hit its rate limit/quota. Wait for the quota window to reset and rerun.'
        );
        break;
      }
    }

    if (DELAY_MS > 0 && index < targets.length - 1) await sleep(DELAY_MS);
  }

  console.log(
    `\nSummary: ${success} re-embedded, ${skipped} skipped, ${failed} failed` +
      `${aborted ? ' (stopped early on Gemini quota/rate limit)' : ''}.`
  );

  if (skipped > 0 || failed > 0 || aborted) {
    process.exitCode = 1;
  }
}

backfill()
  .catch((err) => {
    console.error('Fatal error:', describeGeminiError(err));
    process.exitCode = 1;
  })
  .finally(async () => {
    await mongoose.disconnect().catch(() => {});
  });
