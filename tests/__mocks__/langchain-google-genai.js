// Jest CJS stub for the ESM-only @langchain/google-genai package.
// Unit tests never make real Gemini calls; these classes provide predictable
// local behavior and a 768-dim unit embedding matching config/ai.js.
const { GEMINI_EMBEDDING_DIMENSIONS } = require('../../config/ai');

function mockEmbedding() {
  const vector = new Array(GEMINI_EMBEDDING_DIMENSIONS).fill(0);
  vector[0] = 1;
  return vector;
}

class ChatGoogleGenerativeAI {
  constructor(opts = {}) {
    this.opts = opts;
  }
  async invoke() {
    return { content: 'SAFE' };
  }
}

class GoogleGenerativeAIEmbeddings {
  constructor(opts = {}) {
    this.opts = opts;
  }
  async embedQuery() {
    return mockEmbedding();
  }
  async embedDocuments(texts = []) {
    return texts.map(() => mockEmbedding());
  }
}

module.exports = { ChatGoogleGenerativeAI, GoogleGenerativeAIEmbeddings };
