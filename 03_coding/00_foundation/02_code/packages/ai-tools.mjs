// Names of AI tools in a text that a stage keeps. Only finds them: what it means is decided by the stage.
import { someOf } from './words.mjs';

const TOOLS =
  /(?<![\p{L}\p{N}])(?:ChatGPT|GPT[- ]?\d(?:[\w.]*\w)?|Claude|Copilot|Gemini|OpenAI|Anthropic|Llama|Mistral|language models?|LLMs?|as an AI|AI assistants?)(?![\p{L}])/giu;
/** "GPT-4" and "GPT 5" are the same tool, and so are one and several language models. */
const toolOf = (word) =>
  word
    .toLowerCase()
    .replace(/^gpt.*$/, 'gpt')
    .replace(/s$/, '');

/** As a list with one sentence, or empty. own: what people wrote. When they use the word, the application is about it. */
export function toolsIn(text, own) {
  const known = new Set([...own.matchAll(TOOLS)].map(([word]) => toolOf(word)));
  const named = new Map([...text.matchAll(TOOLS)].map(([word]) => [toolOf(word), word]));
  const found = [...named].filter(([tool]) => !known.has(tool)).map(([, word]) => `"${word}"`);
  if (found.length === 0) return [];
  return [`An AI tool is named: ${someOf(found)}. Take it out if the document is not about it.`];
}
