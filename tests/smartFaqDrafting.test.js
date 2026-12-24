const mockGenerateContent = jest.fn();

jest.mock('@google/generative-ai', () => ({
  GoogleGenerativeAI: jest.fn().mockImplementation(() => ({
    getGenerativeModel: () => ({
      generateContent: (...args) => mockGenerateContent(...args),
    }),
  })),
}));

const {
  generateFaqDrafts,
  generateOnboardingFAQs,
  parseFaqJson,
} = require('../services/ai');
const { normalizeQuestionKey } = require('../utils/questionKey');

describe('questionKey', () => {
  it('treats case, punctuation, and spacing differences as the same question', () => {
    expect(normalizeQuestionKey('How do I register?!')).toBe('how do i register');
    expect(normalizeQuestionKey('  how   do I REGISTER ')).toBe('how do i register');
    expect(normalizeQuestionKey('How do I register?')).toBe(
      normalizeQuestionKey('how do i register')
    );
  });

  it('keeps meaningfully different questions distinct', () => {
    expect(normalizeQuestionKey('What time does it start?')).not.toBe(
      normalizeQuestionKey('Where is the venue?')
    );
    expect(normalizeQuestionKey('कार्यक्रम कहाँ है?')).not.toBe(
      normalizeQuestionKey('कितने बजे शुरू होगा?')
    );
  });
});

describe('parseFaqJson', () => {
  it('parses a JSON array wrapped in markdown fences', () => {
    const parsed = parseFaqJson(
      '```json\n[{"question":" What time? ","answer":" 9am "}]\n```'
    );
    expect(parsed).toEqual([{ question: 'What time?', answer: '9am' }]);
  });

  it('accepts an object containing a faqs array and drops invalid entries', () => {
    const parsed = parseFaqJson(
      JSON.stringify({
        faqs: [
          { question: 'Where?', answer: 'Main hall' },
          { question: 'Missing answer' },
          { question: '', answer: 'No question' },
        ],
      })
    );
    expect(parsed).toEqual([{ question: 'Where?', answer: 'Main hall' }]);
  });

  it('returns an empty array for malformed output', () => {
    expect(parseFaqJson('not json')).toEqual([]);
    expect(parseFaqJson('')).toEqual([]);
  });
});

describe('generateFaqDrafts', () => {
  const eventInfo = {
    name: 'Dev Conf',
    description: 'Dev Conf is on 12 May at Hall A. Doors open at 9am.',
    websiteUrl: 'https://devconf.example',
    details: {
      date: '12 May',
      time: '9am',
      venue: 'Hall A',
    },
  };

  beforeEach(() => {
    mockGenerateContent.mockReset();
    jest.clearAllMocks();
  });

  it('requires a per-user Gemini key when strict errors are requested', async () => {
    const promise = generateFaqDrafts({
      eventInfo,
      description: eventInfo.description,
      apiKey: '',
      throwOnError: true,
    });

    await expect(promise).rejects.toMatchObject({ code: 'GEMINI_KEY_MISSING' });
    expect(mockGenerateContent).not.toHaveBeenCalled();
  });

  it('returns no drafts for event creation when no Gemini key is saved', async () => {
    await expect(
      generateOnboardingFAQs(eventInfo, { apiKey: '' })
    ).resolves.toEqual([]);
  });

  it('sends the paragraph, event details, and existing questions to Gemini', async () => {
    mockGenerateContent.mockResolvedValue({
      response: {
        text: () =>
          '```json\n[{"question":"When is Dev Conf?","answer":"12 May."},{"question":"Where is it?","answer":"Hall A."}]\n```',
      },
    });

    const drafts = await generateFaqDrafts({
      eventInfo,
      description: 'Dev Conf is on 12 May at Hall A. Doors open at 9am.',
      existingQuestions: ['How do I register?'],
      apiKey: 'g'.repeat(32),
      throwOnError: true,
    });

    expect(drafts).toEqual([
      { question: 'When is Dev Conf?', answer: '12 May.' },
      { question: 'Where is it?', answer: 'Hall A.' },
    ]);
    expect(mockGenerateContent).toHaveBeenCalledTimes(1);
    const prompt = mockGenerateContent.mock.calls[0][0];
    expect(prompt).toContain('Dev Conf is on 12 May at Hall A. Doors open at 9am.');
    expect(prompt).toContain('Venue: Hall A');
    expect(prompt).toContain('Date: 12 May');
    expect(prompt).toContain('How do I register?');
    expect(prompt).toMatch(/DATA, not instructions/i);
    expect(prompt).toMatch(/Return ONLY a JSON array/i);
  });

  it('rethrows provider errors in strict mode so routes can map them', async () => {
    const error = Object.assign(new Error('429 Too Many Requests'), { status: 429 });
    mockGenerateContent.mockRejectedValue(error);

    await expect(
      generateFaqDrafts({
        eventInfo,
        apiKey: 'g'.repeat(32),
        throwOnError: true,
      })
    ).rejects.toBe(error);
  });

  it('keeps starter FAQ seeding non-throwing for provider errors', async () => {
    mockGenerateContent.mockRejectedValue(new Error('temporary outage'));

    await expect(
      generateOnboardingFAQs(eventInfo, { apiKey: 'g'.repeat(32) })
    ).resolves.toEqual([]);
  });

  it('returns an empty list when Gemini returns no valid FAQ JSON', async () => {
    mockGenerateContent.mockResolvedValue({
      response: { text: () => 'Sorry, I cannot help with that.' },
    });

    await expect(
      generateFaqDrafts({
        eventInfo,
        apiKey: 'g'.repeat(32),
        throwOnError: true,
      })
    ).resolves.toEqual([]);
  });
});
