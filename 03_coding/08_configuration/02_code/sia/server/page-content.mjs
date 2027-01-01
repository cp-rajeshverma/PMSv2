// Packs and templates as the pages have them, and as the library keeps them. Pure functions.
import { cleanLine, cleanText } from '../../../../00_foundation/02_code/packages/text.mjs';
import { hashOf } from './items.mjs';

const CONDITIONS = ['domains', 'data_types', 'regions'];
/** What an expert confirms (RULE-CFG-46). */
const CONFIRMED_TEXT = ['standard', 'scope', 'rules'];

/** A text of one line. Who pastes one from a document gets spaces for its line breaks. */
export const oneLine = (text) => cleanLine(text.replace(/\s+/g, ' '));
const evenLines = (text) => text.replace(/\r\n?/g, '\n');
/** What nobody changed stays exactly as it is, also when a file has it in another way than a page would save it. */
const keptOr = (clean) => (text, before) => (evenLines(text) === before ? before : clean(text));
const line = keptOr(oneLine);
const lines = keptOr(cleanText);

/* ---- Packs ---- */
export const EMPTY_PACK = { name: '', standard: '', scope: '', reason: '', confirmed: null, rules: [] };

/** As in the contract. A list that is not there and an empty one mean the same. */
export const shownPack = ({
  short_name,
  name,
  standard,
  scope,
  reason,
  for_any_project = false,
  rules,
  ...content
}) => ({
  ...{ short_name, name, standard, scope, reason, for_any_project },
  ...Object.fromEntries(CONDITIONS.map((field) => [field, content[field] ?? []])),
  rules,
});

/** Whether an expert would have to look again. */
export const hasOtherText = (one, other) => CONFIRMED_TEXT.some((field) => hashOf(one[field]) !== hashOf(other[field]));

/** A pack of one project is never suggested, so nothing points to it (RULE-CFG-51, RULE-CFG-03). */
const neverSuggested = (given) => ({
  ...{ ...given, for_any_project: true },
  ...Object.fromEntries(CONDITIONS.map((field) => [field, []])),
});

/**
 * sent: PackContent of the contract. before: what the library has now, or undefined. Nobody can keep a confirmation by hand.
 * isOwn: it belongs to one project.
 */
export function packFrom(sent, before, isOwn = false) {
  const { for_any_project: isForAny, rules, ...given } = isOwn ? neverSuggested(sent) : sent;
  const texts = ['short_name', 'name', 'standard', 'scope', 'reason'].map((field) => [
    field,
    line(given[field], before?.[field]),
  ]);
  const content = {
    ...Object.fromEntries(texts),
    ...(isForAny ? { for_any_project: true } : {}),
    ...Object.fromEntries(CONDITIONS.filter((field) => given[field].length > 0).map((field) => [field, given[field]])),
    rules: rules.map((rule) => {
      const earlier = before?.rules.find(({ id }) => id === rule.id);
      return {
        ...{ id: rule.id, title: line(rule.title, earlier?.title), text: line(rule.text, earlier?.text) },
        ...{ stages: [...rule.stages].sort((a, b) => a - b), artifacts: rule.artifacts },
      };
    }),
  };
  return withConfirmation(content, before);
}
/** The confirmation stays only with the text that the expert has seen. */
export const withConfirmation = (content, before) => ({
  ...content,
  confirmed: before && !hasOtherText(content, before) ? before.confirmed : null,
});

/* ---- Templates: the questions of a stage and its template are one thing for people ---- */
export const questionsIn = (set) => (set ? set.steps.flatMap(({ questions }) => questions) : []);

export const shownTemplate = ({ set, template }) => ({
  questions: questionsIn(set).map(({ id, text, example }) => ({ id, text, example })),
  chunks: template.chunks.map(({ code, instructions, text }) => ({ code, instructions, text })),
  ...{ missing: template.missing ?? null, draft: template.draft }, // null: this stage never asks
});

const hasSame = (one, other) => one.length === other.length && one.every((value, index) => value === other[index]);
/** RULE-CFG-47: everything except the texts belongs to the code of the stage. */
export const hasSameParts = ({ questions, chunks, missing }, { set, template }) =>
  (missing === null) === (template.missing === undefined) &&
  hasSame(
    questions.map(({ id }) => id),
    questionsIn(set).map(({ id }) => id),
  ) &&
  hasSame(
    chunks.map(({ code }) => code),
    template.chunks.map(({ code }) => code),
  );

/** given: TemplateContent of the contract, with the same parts. before: { set, template } with which the draft began. */
export function templateFrom(given, { set, template }) {
  const questions = new Map(given.questions.map((one) => [one.id, one]));
  const chunks = new Map(given.chunks.map((one) => [one.code, one]));
  return {
    set: set && {
      ...set,
      steps: set.steps.map((step) => ({
        ...step,
        questions: step.questions.map((before) => {
          const { text, example } = questions.get(before.id);
          return { ...before, text: line(text, before.text), example: line(example, before.example) };
        }),
      })),
    },
    template: {
      ...template,
      ...(template.missing === undefined ? {} : { missing: lines(given.missing, template.missing) }),
      draft: lines(given.draft, template.draft),
      chunks: template.chunks.map((before) => {
        const { instructions, text } = chunks.get(before.code);
        return { ...before, instructions: line(instructions, before.instructions), text: lines(text, before.text) };
      }),
    },
  };
}

/** What differs, as people know it: ["Question Q09", "Chunk B", "Prompt for a draft"]. */
export function changedParts(before, after) {
  const [then, now] = [before, after].map(shownTemplate);
  const other = (list, earlier) => list.filter((one, index) => hashOf(one) !== hashOf(earlier[index] ?? null));
  return [
    ...other(now.questions, then.questions).map(({ id }) => `Question ${id}`),
    ...other(now.chunks, then.chunks).map(({ code }) => `Chunk ${code}`),
    ...Object.entries(PROMPT_NAMES)
      .filter(([field]) => now[field] !== then[field])
      .map(([, name]) => name),
  ];
}
export const PROMPT_NAMES = { draft: 'Prompt for a draft', missing: 'Prompt for what is missing' };
