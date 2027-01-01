// "Needs regeneration" (BR-VIS-09, RULE-VIS-21 to 23): which chunks used something that changed, and why. The text stays.

import { questionsOf } from './answers.mjs';
import { rowsOf, tablesOf } from './named.mjs';
import { hasVolumes, inputsOfMissing, markOfNames, sectionsIn } from './prompts.mjs';
import { together } from './words.mjs';

const VOLUMES = 'volumes';
const isQuestion = (id) => id.startsWith('Q');
const isLater = (id) => id.startsWith('LA-');

/** The names of what differs. Both: as "inputs" in the contract. What came or went counts too. */
const changedIn = (earlier, now) =>
  [...new Set([...Object.keys(earlier), ...Object.keys(now)])].filter((id) => earlier[id] !== now[id]);

/** What changed since a prompt was made, in words that begin a sentence. Both: as "inputs" in the contract. */
export function changesSince(earlier, now, template) {
  const ids = changedIn(earlier, now);
  const questions = ids.filter(isQuestion).sort();
  return [
    questions.length > 0 && `The answers to ${together(questions)}`,
    ids.some(isLater) && 'What was answered later',
    ids.includes(VOLUMES) && 'The volumes',
    ...template.chunks
      .flatMap(tablesOf)
      .filter(({ part }) => ids.includes(part))
      .map(({ title, chunk }) => `The ${title.toLowerCase()} in chunk ${chunk}`),
  ].filter(Boolean);
}

/** Whose template it is: the two words of the contract. One that an earlier version of a page kept says nothing. */
export const ownerOf = ({ own }) => (own ? 'project' : 'platform');
/**
 * RULE-CFG-52 of 08_configuration: a project began or ended its own template since the prompt was made. The revisions of the two
 * say nothing about each other. Another revision of the same one is no warning.
 */
export const changedTemplate = ({ template_of: of = 'platform' }, template) =>
  of === ownerOf(template) ? [] : ['The template'];

/** The words for one chunk. used: what of the changes it uses, { questions: ids, sections: of answers given later, volumes }. */
const partsOf = ({ questions, sections, volumes }) =>
  [
    questions.length > 0 && `the ${questions.length === 1 ? 'answer' : 'answers'} to ${together(questions)}`,
    sections.length === 1 && `an answer to a later question about §${sections[0]}`,
    sections.length > 1 && `answers to later questions about ${together(sections.map((number) => `§${number}`))}`,
    volumes && 'the volumes',
  ].filter(Boolean);
const reasonOf = (parts) => {
  const what = together(parts);
  return `${what[0].toUpperCase()}${what.slice(1)} changed after this was drafted.`;
};

/** RULE-VIS-21: the chunks whose prompt has something that differs, as { chunk: reason }. before, after: see answers.mjs. */
export function outdatedByAnswers({ set, template }, before, after) {
  const ids = changedIn(inputsOfMissing(set, before), inputsOfMissing(set, after));
  const changed = questionsOf(set).filter(({ id }) => ids.includes(id));
  const later = [...before.later, ...after.later].filter(({ id }) => ids.includes(id));
  return Object.fromEntries(
    template.chunks.flatMap((chunk) => {
      const parts = partsOf({
        questions: changed.filter(({ used_by }) => used_by.includes(chunk.code)).map(({ id }) => id),
        sections: sectionsIn(chunk)
          .map(({ number }) => number)
          .filter((number) => later.some(({ section }) => section === number)),
        volumes: ids.includes(VOLUMES) && hasVolumes(chunk),
      });
      return parts.length > 0 ? [[chunk.code, reasonOf(parts)]] : [];
    }),
  );
}

/** RULE-VIS-22: the later chunks that name something of this one, when an id or a name differs. The texts: null for none. */
export function outdatedByText(template, chunk, before, after) {
  const tables = tablesOf(chunk);
  const isChanged = tables.some((table) => {
    const [then, now] = [before, after].map((text) => markOfNames(rowsOf(table, text)));
    return then === null || then !== now;
  });
  if (before === null || !isChanged) return {};
  const names = tables.map(({ title }) => title.toLowerCase()).join(' or ');
  const reason = reasonOf([`the ${names} in chunk ${chunk.code}`]);
  const later = template.chunks.filter(({ earlier = [] }) => earlier.includes(chunk.code));
  return Object.fromEntries(later.map(({ code }) => [code, reason]));
}

/**
 * Marks these chunks, inside the change that made them outdated. Only one with a text can be. One that is marked already keeps
 * its first reason, because its status cannot follow itself. states: of every chunk, as they were before the change.
 */
export function markOutdated(transaction, runs, { code, run, document, states, outdated }) {
  for (const [chunk, reason] of Object.entries(outdated)) {
    const state = states.get(chunk);
    if (!state || ['not_started', 'needs_regeneration'].includes(state.status)) continue;
    const given = { run, document, chunk, status: 'needs_regeneration', reason, version: state.version };
    runs.setStatus(transaction, null, code, given);
  }
}
