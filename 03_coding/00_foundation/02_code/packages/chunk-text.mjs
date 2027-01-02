// What is wrong or right with the text of any chunk, whichever stage it belongs to: its sections, its length, what stands around it, and
// what a reader has to look at. Pure functions, which go through the text a few times and never nested.
import { toolsIn } from './ai-tools.mjs';
import { dividingLineIn, hasPlainHeadings, NO_MARKS } from './answer.mjs';
import { headingsOf, linesUnder, short } from './tables.mjs';
import { keyOf, saysSomething } from './text.mjs';
import { revisionNumber, revisionText, someOf } from './words.mjs';

export const LONGEST = 60_000; // as in the contracts of the stages

/** [{ number: '5', title }] of one chunk of a template. */
export const sectionsIn = ({ first = 1, sections }) =>
  sections.map((title, index) => ({ number: String(first + index), title }));

export const quoted = (name) => `"${short(name)}"`;
export const once = (list) => [...new Set(list)];
/** Every value that is there more than once. */
export function twiceIn(list) {
  const seen = new Set();
  return once(
    list.filter((one) => {
      if (seen.has(one)) return true;
      seen.add(one);
      return false;
    }),
  );
}
export const isOrAre = (list) => (list.length === 1 ? 'is' : 'are');
const sectionsText = (numbers) => `${numbers.length === 1 ? 'Section' : 'Sections'} ${someOf(numbers)}`;

/**
 * Exactly the sections of this chunk, each once and in order, in words. what: "the vision". chunkOf: a Map from the number of a section
 * to the chunk that has it, for a document whose sections are counted through.
 */
function wrongSections(parts, sections, { what, chunkOf = new Map() }) {
  const own = sections.map(({ number }) => number);
  const top = parts.headings.filter(({ level }) => level <= 2);
  const mine = top.filter(({ number }) => own.includes(number));
  const found = mine.map(({ number }) => number);
  const missing = own.filter((number) => !found.includes(number));
  if (missing.length > 0 && hasPlainHeadings(parts.lines, sections))
    return [`${NO_MARKS} Copy it again with the copy button of the code block.`];
  const twice = twiceIn(found);
  const inOrder = own.filter((number) => found.includes(number));
  const others = top.filter(({ number }) => !own.includes(number));
  const elsewhere = Map.groupBy(
    others.filter(({ number }) => chunkOf.has(number)),
    ({ number }) => chunkOf.get(number),
  );
  const unknown = once(others.filter(({ number }) => !chunkOf.has(number)).map(({ name }) => quoted(name)));
  const titles = new Map(sections.map(({ number, title }) => [number, title]));
  return [
    missing.length > 0 && `${sectionsText(missing)} ${isOrAre(missing)} missing. Add the heading and its text.`,
    twice.length > 0 && `${sectionsText(twice)} ${isOrAre(twice)} there twice. Keep only one.`,
    ...[...elsewhere].map(([code, list]) => {
      const numbers = once(list.map(({ number }) => number));
      return `${sectionsText(numbers)} ${numbers.length === 1 ? 'belongs' : 'belong'} to chunk ${code}. Take it out here.`;
    }),
    unknown.length > 0 &&
      `${someOf(unknown)} ${isOrAre(unknown)} no section of ${what}. A part of a section has three "#".`,
    twice.length === 0 &&
      found.join() !== inOrder.join() &&
      `The sections are in another order. They have to be ${someOf(own)}.`,
    ...mine
      .filter(
        ({ number, title }, index) => found.indexOf(number) === index && keyOf(title) !== keyOf(titles.get(number)),
      )
      .map(
        ({ number, title }) => `Section ${number} is called ${quoted(title)}. It has to be "${titles.get(number)}".`,
      ),
    mine.some(({ level }) => level === 1) && 'The heading of a section has one "#". It needs two.',
  ].filter(Boolean);
}

const isEmpty = (lines) => !lines.some((line) => !/^\s*#/.test(line) && saysSomething(line));

/** given: the template of this chunk. */
export function leftFromTemplate(text, given) {
  const left = once(given.match(/<[^<>\n]+>/g) ?? []).filter((place) => text.includes(place));
  return left.length === 0 ? [] : [`Something from the template was not replaced: ${someOf(left.map(short))}.`];
}

export function assumedIn(text) {
  const count = [...text.matchAll(/\(assumed\)/gi)].length;
  if (count === 0) return [];
  return [
    `${count === 1 ? 'One thing is' : `${count} things are`} marked with "(assumed)". Read ${count === 1 ? 'it' : 'them'} with care.`,
  ];
}

/** undefined: it is not too long. */
export function tooLong(text) {
  const { length } = [...text.trimEnd()]; // the line break at the end is of SIA
  return length > LONGEST
    ? `The text has ${length.toLocaleString('en-US')} characters. It can have up to 60,000.`
    : undefined;
}

/**
 * What keeps a text from being saved, in words: { blocking, wrong: those about its sections }. parts: of partsIn. sections: of
 * sectionsIn. about: see wrongSections.
 */
export function blockingIn({ text, parts, sections, ...about }) {
  const wrong = wrongSections(parts, sections, about);
  const there = sections.map(({ number }) => headingsOf(parts, number)[0]);
  const empty = sections.filter((_, index) => there[index] && isEmpty(linesUnder(parts, there[index])));
  const dividing = dividingLineIn(text.split('\n'));
  const blocking = [
    dividing && `The line "${dividing}" does not belong into the text. Take it out.`,
    parts.isOpen &&
      'A code block has no end. Close it with a line of its own that has ```, or take its first line out.',
    ...wrong,
    empty.length > 0 &&
      `${sectionsText(empty.map(({ number }) => number))} ${empty.length === 1 ? 'has' : 'have'} no text. Write it, or "Not applicable:" with the reason.`,
    tooLong(text),
  ].filter(Boolean);
  return { blocking, wrong };
}

/** A warning about what stands before the first section: [] or one. */
export function beforeSections({ lines, headings }) {
  const before = headings.find(({ level }) => level <= 2)?.index;
  if (!(before > 0) || !lines.slice(0, before).some(saysSomething)) return [];
  return ['There is text before the first section. Take it out if it does not belong to the document.'];
}

/** What a reader has to look at, in words. template: the text of this chunk in it. own: what people wrote themselves. */
export const warningsIn = ({ text, template, own }) => [
  ...leftFromTemplate(text, template),
  ...toolsIn(text, own),
  ...assumedIn(text),
];

/** As the contracts have them: [{ result: blocking, warning or passed, text }], blocking first. */
export const asChecks = ({ blocking, warning, passed }) =>
  Object.entries({ blocking, warning, passed }).flatMap(([result, texts]) => texts.map((text) => ({ result, text })));

/** Which revision each button writes. A locked text never changes, so both start the next one. state: of readChunk, or null. */
export function savesOf(state) {
  if (!state) return { update: revisionText(1), revision: revisionText(1), locked: false };
  const next = revisionText(revisionNumber(state.revision) + 1);
  return { update: state.locked ? next : state.revision, revision: next, locked: state.locked };
}
