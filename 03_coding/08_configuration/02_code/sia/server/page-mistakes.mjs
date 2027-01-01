// The mistakes of a draft, as [{ place, text }] for a page. What is wrong is decided by the same checks as for a file, see
// check.mjs and compare.mjs. Only what a page alone can do wrong is checked here. Pure functions.
import { mistakesIn } from './check.mjs';
import { mistakesAgainst } from './compare.mjs';
import { hashOf, keyOf, libraryFrom, placeOf } from './items.mjs';
import { PROMPT_NAMES } from './page-content.mjs';

/**
 * items: what the library says now, as a Map by keyOf. changed: [{ kind, code, content }] of the draft. packs: what all packs
 * said before, see mistakesAgainst. fixed: of templates, { set, template } with which the draft began. isOwn: of one project.
 */
export function mistakesOfDraft({ items: known, changed, packs, now, fixed, isOwn = false }) {
  // An own template stays as it began, whatever the platform has by now (RULE-CFG-53).
  const begun = new Map(
    (isOwn && fixed ? changed : []).map(({ kind, code }) => {
      const content = kind === 'template' ? fixed.template : fixed.set;
      return [keyOf({ kind, code }), { ...known.get(keyOf({ kind, code })), content, hash: hashOf(content) }];
    }),
  );
  const items = new Map([...known, ...begun]);
  const after = new Map(items);
  for (const { kind, code, content } of changed) {
    const before = items.get(keyOf({ kind, code }));
    after.set(keyOf({ kind, code }), {
      ...(before ?? { kind, code, offered: true, order: items.size + 1 }),
      ...{ content, hash: hashOf(content) },
    });
  }
  const own = changed.map(({ code }) => code);
  const found = [
    ...mistakesIn(libraryFrom(after.values()), now),
    ...mistakesAgainst({ items }, { items: after }, packs),
  ]
    // What the platform brought later can be in the way of another pack of the project. That one says so itself.
    .filter((problem) => !isOwn || changed.some((item) => isAbout(problem, item)))
    .map((problem) => forPeople(problem, own, isOwn));
  const all = [
    ...found,
    ...(fixed ? lostParts(fixed.template, changed.find(({ kind }) => kind === 'template').content) : []),
  ];
  const seen = new Set();
  return all.filter(({ place, text }) => {
    const both = `${place}\n${text}`;
    return !seen.has(both) && seen.add(both);
  });
}

/* ---- In the words of the pages ---- */
/** Field: how a page calls it, and what it says when nothing is there. */
const FIELDS = {
  short_name: ['Short name', 'Enter a short name.'],
  name: ['Name', 'Enter a name.'],
  standard: ['Standard', 'Enter what the pack is about, with its edition or year.'],
  scope: ['For whom', 'Enter for whom the pack is.'],
  reason: ['Reason of a suggestion', 'Enter why the pack is suggested.'],
  domains: ['Domains'],
  data_types: ['Kinds of data'],
  regions: ['Regions'],
  confirmed: ['Confirmation'],
  rules: ['Rules', 'A pack needs at least one rule.'],
  title: ['Title', 'Enter a title.'],
  stages: ['Stages', 'It names no stage.'],
  artifacts: ['Documents', 'It names no document.'],
  instructions: ['What is asked in particular', 'Enter what is asked in particular.'],
  example: ['Example', 'Enter an example.'],
};
/** A pack of one project is never suggested. */
const OF_OWN = { reason: ['Reason', 'Enter why the project has this pack.'] };
const IS_EMPTY = /^is (?:an )?empty(?: list)?$/;
const SUGGESTED = 'Suggested for';

/** The checks begin with the item, or with a rule that is there twice: "Rule DPDP-03: the id is there twice, in the packs a and b". */
function isAbout(problem, item) {
  const end = problem.indexOf(': ');
  const [first] = problem.slice(0, end).split(', ');
  if (!/^Rule \S+$/.test(first)) return first === placeOf(item);
  return item.kind === 'pack' && / in the packs? (.*)$/.exec(problem)[1].split(' and ').includes(item.code);
}

/** own: the codes of what is changed. The checks name a mistake as "Pack dpdp, rule DPDP-03, text: has more than 300 characters". */
function forPeople(problem, own, isOwn) {
  const end = problem.indexOf(': ');
  const [item, ...steps] = problem.slice(0, end).split(', ');
  const text = problem.slice(end + 2);
  const repeated = /^Rule (\S+)$/.exec(item);
  if (repeated) return { place: item, text: textOfRepeated(text, own) };
  if (steps.length === 0) return { place: SUGGESTED, text: textOfConditions(text) };
  const part = steps.findLast((step) => /^(?:rule|question|chunk) /.test(step));
  const field = steps.at(-1) === part ? undefined : steps.slice(steps.indexOf(part) + 1);
  if (!part) return inField(field, text, isOwn ? OF_OWN[field[0]] : undefined);
  const place = part[0].toUpperCase() + part.slice(1);
  if (!field) return { place, text: textOfId(text) };
  const { text: said } = inField(field, text, field[0] === 'text' ? NAMES_OF_TEXT[part.split(' ')[0]] : undefined);
  return { place, text: said };
}
const NAMES_OF_TEXT = {
  rule: ['What has to be true', 'Enter what has to be true.'],
  question: ['Question', 'Enter the question.'],
  chunk: ['Text', 'Enter the text of the chunk.'],
};

/** names: [field, and perhaps "line 4" or "entry 2"]. */
function inField([field, more], text, known = FIELDS[field] ?? [PROMPT_NAMES[field] ?? field, 'Enter the prompt.']) {
  const [name, whenEmpty] = known;
  if (IS_EMPTY.test(text) && whenEmpty) return { place: name, text: whenEmpty };
  if (field === 'id') return { place: name, text: 'The id has to look like DPDP-07.' };
  if (/^[^a-z]/.test(text)) return { place: name, text: sentence(text) }; // a sentence already, or begins with what is wrong
  const isLine = /^line \d+$/.test(more ?? '');
  const subject = isLine ? `L${more.slice(1)} of "${name}"` : `"${name}"`;
  return { place: name, text: sentence(`${subject} ${text}`) };
}
const sentence = (text) => (/[.]$/.test(text) ? text : `${text}.`);

const textOfRepeated = (text, own) => {
  const packs = /packs (\S+) and (\S+)$/.exec(text);
  return packs ? belongsTo(packs.slice(1).find((code) => !own.includes(code))) : 'This id is there twice.';
};
const belongsTo = (pack) => `This id belongs to the pack ${pack}. Take a new one.`;
function textOfId(text) {
  const owner = /belongs to the pack (\S+)\. /.exec(text)?.[1];
  if (owner) return belongsTo(owner);
  if (text.includes('was removed earlier')) return 'This id was used for another rule before. Take a new one.';
  return sentence(text[0].toUpperCase() + text.slice(1));
}
const textOfConditions = (text) => {
  if (text.startsWith('is for any project'))
    return 'A pack for any project names no domains, kinds of data or regions.';
  if (text.startsWith('needs either')) return 'Choose domains or kinds of data, or "For any project".';
  return sentence(text[0].toUpperCase() + text.slice(1));
};

/* ---- What SIA reads in the text of a chunk (RULE-CFG-47) ---- */
/** Headings below the sections, the first line of each table, and what SIA fills in. Sections are checked as in a file. */
function partsOf(text) {
  const all = text.split('\n').map((one) => one.trim());
  const cells = (one) => one.replace(/\s*\|\s*/g, '|');
  return all.flatMap((one, index) => {
    if (/^#{3,}\s/.test(one)) return [{ kind: 'heading', name: one }];
    if (/^\|?\s*:?-{3,}/.test(all[index + 1] ?? '') && one.includes('|')) return [{ kind: 'table', name: cells(one) }];
    return [...one.matchAll(/\{\{[^{}]*\}\}/g)].map(([name]) => ({ kind: 'placeholder', name }));
  });
}
function lostParts(before, after) {
  return before.chunks.flatMap(({ code, text }, index) => {
    const [wanted, found] = [text, after.chunks[index].text].map(partsOf);
    const names = (list) => list.map(({ name }) => name);
    if (names(wanted).join('\n') === names(found).join('\n')) return [];
    const place = `Chunk ${code}`;
    const isMissing = ({ name }) => !names(found).includes(name);
    const words = { heading: 'The heading', table: 'The table with the columns', placeholder: 'The place for' };
    const missing = wanted
      .filter(isMissing)
      .map(({ kind, name }) => ({ place, text: `${words[kind]} ${name} is missing. SIA reads it.` }));
    if (missing.length > 0) return missing;
    return [{ place, text: 'Headings and tables have to stay as they are, in the same order and without new ones.' }];
  });
}
