/**
 * Normalize a FAQ question for duplicate detection.
 *
 * Two questions that differ only by case, punctuation, or whitespace are
 * treated as the same entry. This is deliberately conservative: it is only
 * used to avoid adding the same question twice, never to replace an answer.
 */
function normalizeQuestionKey(value) {
  return String(value || '')
    .normalize('NFKC')
    .toLowerCase()
    .replace(/[^\p{L}\p{N}]+/gu, ' ')
    .trim();
}

module.exports = { normalizeQuestionKey };
