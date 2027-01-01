// What a person typed about the expectations and did not save, as plain values: what differs from what is saved, and what is
// sent. Nothing here knows the page. The server decides everything, and checks it again (AD-3).
import { lookOfText } from '../../../../00_foundation/02_code/packages/browser/looks.mjs';

/** In one save, of each kind, as in the contract. */
export const MOST = 40;
const LONGEST = { text: 2000, raised_by: 80 };
const TEXTS = {
  text: 'Write what is wanted, in up to 2,000 characters.',
  raised_by: 'Write a name of up to 80 characters.',
};

/**
 * added: [{ key, text, raised_by }]. changed: { 'EXP-005': { version, text, raised_by } }. removed: { 'EXP-006': { version } }.
 * version: of the entry that the person saw. next: what stands in the fields for another one. dialogs: what was typed in a
 * dialog, by its name. key: of the next save. sent: of a save without an answer, { body, keys: of what it added, after: the
 * highest number before it }.
 */
export const nothingTyped = (name) => ({
  ...{ added: [], changed: {}, removed: {}, dialogs: {} },
  ...{ next: { text: '', raised_by: name }, key: crypto.randomUUID(), sent: null },
});

const isText = (value) => typeof value === 'string';
const areWords = (one) => isText(one?.text) && isText(one.raised_by);
const isVersion = (one) => Number.isInteger(one?.version);
/** What is stored in the browser can be of another version of this page. */
export const isTyped = (typed) =>
  Array.isArray(typed?.added) &&
  typed.added.every((one) => areWords(one) && isText(one.key)) &&
  Object.values(typed.changed ?? { none: 0 }).every((one) => areWords(one) && isVersion(one)) &&
  Object.values(typed.removed ?? { none: 0 }).every(isVersion) &&
  Object.values(typed.dialogs ?? { none: 0 }).every(isText) &&
  areWords(typed.next) &&
  isText(typed.key) &&
  (typed.sent === null || (Array.isArray(typed.sent?.keys) && Array.isArray(typed.sent.body?.added)));

const hasNext = ({ next }) => next.text.trim() !== '';
/** Changed words of an expectation that is removed are kept until the save: the person can still keep it. */
const changedOf = ({ changed, removed }) => Object.entries(changed).filter(([id]) => !(id in removed));
const counts = ({ added, changed, removed }) => [
  added.length,
  changedOf({ changed, removed }).length,
  Object.keys(removed).length,
];
/** Whether there is something to save. */
export const hasChanges = (typed) => hasNext(typed) || counts(typed).some((count) => count > 0);
export const isUnsaved = (typed) => hasChanges(typed) || Object.keys(typed.dialogs).length > 0;
/** What can be saved, for a sentence: ["2 new expectations", "EXP-005"]. */
export function namesOf(typed) {
  const added = typed.added.length + (hasNext(typed) ? 1 : 0);
  return [
    ...(added > 0 ? [added === 1 ? 'one new expectation' : `${added} new expectations`] : []),
    ...changedOf(typed).map(([id]) => id),
    ...Object.keys(typed.removed),
  ];
}
/** The server takes at most 40 of each kind. kind: added, changed or removed. */
export const isFull = (typed, kind) =>
  (kind === 'changed' ? changedOf(typed) : Object.keys(typed[kind])).length >= MOST;

/** { text: what is wrong, raised_by }, empty when nothing is. */
export const problemsOf = (words) =>
  Object.fromEntries(
    Object.entries(LONGEST)
      .filter(([name, most]) => words[name].trim() === '' || [...words[name].replace(/\r\n?/g, '\n')].length > most)
      .map(([name]) => [name, TEXTS[name]]),
  );

/** What stands in the fields becomes an entry. name: of the person, for the next one. */
export const withNext = (typed, name) => ({
  ...typed,
  added: [...typed.added, { key: crypto.randomUUID(), ...typed.next }],
  next: { text: '', raised_by: name },
});
const without = (list, id) => Object.fromEntries(Object.entries(list).filter(([one]) => one !== id));
const isSame = (one, other) => ['text', 'raised_by'].every((name) => lookOfText(one[name]) === lookOfText(other[name]));
const wordsOf = ({ text, raised_by }) => ({ text, raised_by });
/** saved: the entry as the server gave it. The same words again are no change. */
export function withChange(typed, saved, words) {
  const version = typed.changed[saved.id]?.version ?? saved.version;
  const others = without(typed.changed, saved.id);
  return {
    ...typed,
    changed: isSame(words, saved) ? others : { ...others, [saved.id]: { version, ...wordsOf(words) } },
  };
}
export const withAdded = (typed, key, words) => ({
  ...typed,
  added: typed.added.map((one) => (one.key === key ? { key, ...wordsOf(words) } : one)),
});
export const withoutAdded = (typed, key) => ({ ...typed, added: typed.added.filter((one) => one.key !== key) });
export const withRemoved = (typed, { id, version }) => ({
  ...typed,
  removed: { ...typed.removed, [id]: { version } },
});
export const withoutRemoved = (typed, id) => ({ ...typed, removed: without(typed.removed, id) });
export const withDialog = (typed, name, text) => ({
  ...typed,
  dialogs: text === '' ? without(typed.dialogs, name) : { ...typed.dialogs, [name]: text },
});

/* ---- Saving ---- */
const numberOf = (id) => Number(id.slice('EXP-'.length));
const highest = ({ expectations }) => Math.max(0, ...expectations.map(({ id }) => numberOf(id)));
/**
 * What is sent: { body, sent }. data: of readExpectations. as: update or revision. The same again has to be exactly the same,
 * so that it is saved only once (S03-5).
 */
export function sendingOf(typed, data, as) {
  const body = {
    ...{ as, seen: data.version },
    added: typed.added.map(wordsOf),
    changed: changedOf(typed).map(([id, one]) => ({ id, version: one.version, ...wordsOf(one) })),
    removed: Object.entries(typed.removed).map(([id, { version }]) => ({ id, version })),
  };
  const contentOf = ({ seen: _seen, ...content }) => JSON.stringify(content);
  if (typed.sent && contentOf(typed.sent.body) === contentOf(body)) return { body: typed.sent.body, sent: typed.sent };
  return { body, sent: { body, keys: typed.added.map(({ key }) => key), after: highest(data) } };
}

/** A save whose answer got lost can be there by now. Then only what was typed after it is left. */
function afterSending(data, typed) {
  const { sent } = typed;
  if (!sent) return typed;
  const free = data.expectations.filter(({ id }) => numberOf(id) > sent.after);
  const take = (words) => {
    const index = free.findIndex((one) => isSame(one, words));
    return index < 0 ? undefined : free.splice(index, 1)[0];
  };
  const isHere = (id) => data.expectations.find((one) => one.id === id);
  let next = typed;
  let isSaved = false;
  sent.body.added.forEach((words, index) => {
    const saved = take(words);
    if (!saved) return;
    isSaved = true;
    const mine = next.added.find(({ key }) => key === sent.keys[index]);
    next = withoutAdded(next, sent.keys[index]);
    if (mine) next = withChange(next, saved, mine);
  });
  for (const words of sent.body.changed) {
    const saved = isHere(words.id);
    if (!saved || saved.version === words.version || !isSame(saved, words)) continue;
    isSaved = true;
    const mine = next.changed[words.id];
    next = { ...next, changed: without(next.changed, words.id) };
    if (mine) next = withChange(next, saved, mine);
  }
  for (const { id } of sent.body.removed) {
    if (isHere(id)) continue;
    isSaved = true;
    next = withoutRemoved(next, id);
  }
  return isSaved ? { ...next, sent: null, key: crypto.randomUUID() } : next;
}

/**
 * What was typed, on top of what is saved now: { typed, differs }. differs: only the entries that somebody else has changed since
 * (RULE-DIS-05), as [{ id, saved: the entry or null, mine: the words or null for removed, isOpen: whether the words can still be
 * changed there }].
 */
export function ontoSaved(data, before) {
  let typed = afterSending(data, before);
  const savedOf = (id) => data.expectations.find((one) => one.id === id) ?? null;
  const isOpen = (saved) => saved !== null && saved.status === 'draft' && saved.requirements.length === 0;
  const differs = [];
  for (const [id, { version, ...mine }] of changedOf(typed)) {
    const saved = savedOf(id);
    if (saved?.version === version) continue;
    if (saved && isSame(saved, mine)) typed = { ...typed, changed: without(typed.changed, id) };
    else differs.push({ id, saved, mine, isOpen: isOpen(saved) });
  }
  for (const [id, { version }] of Object.entries(typed.removed)) {
    const saved = savedOf(id);
    if (saved?.version === version) continue;
    if (saved) differs.push({ id, saved, mine: null, isOpen: isOpen(saved) });
    else typed = withoutRemoved(typed, id);
  }
  return { typed, differs: differs.sort((a, b) => numberOf(a.id) - numberOf(b.id)) };
}

/** The person takes what is saved. Everything that does not differ stays typed. */
export function withSaved(typed, differs) {
  const ids = new Set(differs.map(({ id }) => id));
  const rest = (list) => Object.fromEntries(Object.entries(list).filter(([id]) => !ids.has(id)));
  return { ...typed, changed: rest(typed.changed), removed: rest(typed.removed) };
}
/** The person keeps the own text. Where the words cannot change any more, it becomes an expectation of its own (RULE-DIS-03). */
export function withMine(typed, differs) {
  const next = withSaved(typed, differs);
  for (const { id, saved, mine, isOpen } of differs) {
    if (isOpen && mine) next.changed[id] = { version: saved.version, ...mine };
    else if (isOpen) next.removed[id] = { version: saved.version };
    else if (mine) next.added = [...next.added, { key: crypto.randomUUID(), ...mine }];
  }
  return next;
}
