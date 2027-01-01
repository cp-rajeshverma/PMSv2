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

/* ---- Trying a draft ---- */
const JOURNEY = 'journey'; // a chunk that stands for every journey of a run
/** What can be tried, [{ id, name }]. data: of readTemplate. A template without chunks has one prompt, for what comes next. */
export const promptsOf = ({ sections, draft }) =>
  sections.length === 0
    ? [{ id: 'next', name: 'What is translated next' }]
    : [
        ...sections.map(({ chunk, title, for_each: each }) => ({
          id: chunk,
          name: each === JOURNEY ? title : `Chunk ${chunk}, ${title}`,
        })),
        ...(draft.content.missing === null ? [] : [{ id: 'missing', name: 'What is missing' }]),
      ];
/** Whether this prompt is made for one journey of the run, so that the person has to choose one (RULE-CFG-50). */
export const needsJourney = ({ sections }, prompt) =>
  sections.some(({ chunk, for_each: each }) => chunk === prompt && each === JOURNEY);
/** answer: of readJourneys. { list: [{ id, name }], hint: what a person has to know, or undefined }. */
export function journeysToTry({ data: { journeys } }) {
  return {
    list: journeys.map(({ id, name }) => ({ id, name: `${id}, ${name}` })),
    hint:
      journeys.length === 0
        ? 'This run has no plan with a journey yet. Save a plan in it first, or try the prompt of the plan.'
        : undefined,
  };
}

/** The first words of a text, for a table. */
export const shortText = (text, most = 90) => {
  const letters = [...text.replace(/\s+/g, ' ').trim()];
  return letters.length > most ? `${letters.slice(0, most).join('')}…` : letters.join('');
};
