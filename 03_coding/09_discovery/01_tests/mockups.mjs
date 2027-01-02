// What the tests of the mockups share.

/** The text of a chunk: one sentence, and the code. */
export const mockupText = (code, sentence = 'The screen with invented data.') =>
  `${sentence}\n\n\`\`\`html\n${code}\n\`\`\`\n`;
