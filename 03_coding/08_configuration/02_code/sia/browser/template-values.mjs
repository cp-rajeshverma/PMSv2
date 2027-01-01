// The texts of a template as plain values (RULE-CFG-47): questions, chunks and the prompts. Nothing here knows the page. A stage that
// never asks what is missing has null there.
// content: TemplateContent of the contract. A part is one text that a person changes in one dialog, for example "chunk B".
import { differentParts, mergedParts } from './parts.mjs';

const PROMPTS = { draft: 'Prompt for a draft', missing: 'Prompt for what is missing' };
const LABELS = {
  ...{ instructions: 'What is asked in particular', text: 'Text', example: 'Example', prompt: 'Prompt' },
};

/** [{ key, label, value: { name of a field: its text } }], in the order of the page. */
const partsOf = ({ questions, chunks, ...prompts }) => [
  ...chunks.map(({ code, ...value }) => ({ key: `chunk ${code}`, label: `Chunk ${code}`, value })),
  ...Object.entries(PROMPTS)
    .filter(([name]) => prompts[name] !== null)
    .map(([name, label]) => ({ key: `prompt ${name}`, label, value: { prompt: prompts[name] } })),
  ...questions.map(({ id, ...value }) => ({ key: `question ${id}`, label: `Question ${id}`, value })),
];
function fromParts(parts) {
  const named = (kind) =>
    parts.filter(({ key }) => key.startsWith(`${kind} `)).map(({ key, value }) => [key.slice(kind.length + 1), value]);
  return {
    questions: named('question').map(([id, value]) => ({ id, ...value })),
    chunks: named('chunk').map(([code, value]) => ({ code, ...value })),
    missing: null,
    ...Object.fromEntries(named('prompt').map(([name, { prompt }]) => [name, prompt])),
  };
}

/** One part, or undefined when a later template does not have it any more. */
export const partOf = (content, key) => partsOf(content).find((part) => part.key === key);
/** value: what was typed. Everything else of the part stays. */
export const withPart = (content, key, value) =>
  fromParts(
    partsOf(content).map((part) => (part.key === key ? { ...part, value: { ...part.value, ...value } } : part)),
  );

const textOf = ({ value }) =>
  Object.entries(value)
    .filter(([name]) => name in LABELS)
    .map(([name, text]) => (name === 'prompt' ? text : `${LABELS[name]}: ${text || 'Empty'}`))
    .join('\n\n');
/** Every text that differs, as [{ label, mine, now }]. */
export const differences = ({ mine, now }) => differentParts({ mine: partsOf(mine), now: partsOf(now) }, textOf);
/** The changes of a draft on top of the text in use. Chunks and questions are those of now, because the code needs them. */
export function merged({ base, mine, now }) {
  const known = new Set(partsOf(now).map(({ key }) => key));
  const parts = mergedParts({ base: partsOf(base), mine: partsOf(mine), now: partsOf(now) });
  return fromParts(parts.filter(({ key }) => known.has(key)));
}

/** The first words of a text, for a table. */
export const shortText = (text, most = 90) => {
  const letters = [...text.replace(/\s+/g, ' ').trim()];
  return letters.length > most ? `${letters.slice(0, most).join('')}…` : letters.join('');
};
