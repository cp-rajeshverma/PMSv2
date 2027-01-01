// What an import does with each item when pages can change the library too (RULE-CFG-49). Pure functions.
import { keyOf } from './items.mjs';

/** Questions are decided together with their template, because a chunk needs its questions. */
const nameOf = ({ kind, code }) => `${kind === 'question_set' ? 'template' : kind}/${code}`;
const [NEW, SAME, STAYS, FROM_FILE, BOTH] = ['new', 'same', 'stays', 'file', 'both'];

/** before: what is in use, undefined when there is nothing. ofPage: made on a page and never in use, see unusedItems. */
function stateOf(item, before, ofPage) {
  if (!before) {
    if (!ofPage || ofPage.is_active === 0) return NEW; // discarded: nobody wants it any more
    return item.hash === ofPage.file_hash ? STAYS : BOTH; // decided once, and the file says the same as then
  }
  if (before.hash === item.hash) return SAME;
  if (item.hash === before.fileHash) return STAYS;
  return before.hash === before.fileHash ? FROM_FILE : BOTH;
}
/** "No longer offered" is compared in the same way. Without an earlier file the decision about the item counts. */
function offeredOf(item, before, isTaken) {
  if (!before) return item.offered;
  if (before.fileOffered === null) return isTaken ? item.offered : before.offered;
  const hasPageChanged = before.offered !== before.fileOffered;
  return hasPageChanged ? before.offered : item.offered;
}

/**
 * earlier: what is loaded, see loadedState, or undefined. delivered: of stateOf. unused: Map by keyOf of the items that were
 * never in use, see unusedItems. keep, take: names like pack/dpdp. Gives { steps: [{ item, before, id, content, hash, offered,
 * isChanged, isMoved }], toDecide: names, needless: names, stays: items, result: items that count afterwards, by keyOf,
 * shown: the same of the file only, moved: keys }. Without a decision an item stays as it is.
 */
export function planOf({ earlier, delivered, unused, keep = [], take = [] }) {
  const found = [...delivered.items.values()].map((item) => {
    const before = earlier?.items.get(keyOf(item));
    const ofPage = unused.get(keyOf(item));
    return {
      item,
      before,
      id: before?.id ?? ofPage?.id,
      name: nameOf(item),
      state: stateOf(item, before, ofPage),
    };
  });
  const conflicts = new Set(found.filter(({ state }) => state === BOTH).map(({ name }) => name));
  const steps = found.map((one) => {
    const { item, before, name, state } = one;
    const isConflict = conflicts.has(name) && state !== SAME;
    const isTaken = isConflict && take.includes(name);
    const isFromFile = isTaken || state === NEW || (!isConflict && state === FROM_FILE);
    const offered = offeredOf(item, before, isTaken);
    const { content, hash } = isFromFile || !before ? item : before;
    const isChanged = isFromFile && before?.hash !== item.hash;
    return { ...one, content, hash, offered, isChanged, isLeft: !before && !isFromFile };
  });
  // For people a template and its questions are one thing with one revision, so it moves with them.
  const questions = new Set(
    steps.filter(({ item, isChanged }) => item.kind === 'question_set' && isChanged).map(({ item }) => item.code),
  );
  for (const step of steps)
    step.isMoved = step.item.kind === 'template' && !step.isChanged && !step.isLeft && questions.has(step.item.code);

  const inUse = steps.filter(({ isLeft }) => !isLeft);
  const resultOf = ({ item, content, hash, offered }) => [keyOf(item), { ...item, content, hash, offered }];
  const shown = new Map(inUse.map(resultOf));
  const onlyOnPages = [...(earlier?.items.values() ?? [])].filter(({ fileHash }) => fileHash === null);
  const decided = [...keep, ...take];
  return {
    steps,
    toDecide: [...conflicts].filter((name) => !decided.includes(name)),
    needless: decided.filter((name, index) => !conflicts.has(name) || decided.indexOf(name) !== index),
    stays: steps
      .filter(({ before, state, name }) => before && state === STAYS && !conflicts.has(name))
      .map(({ before }) => before),
    ...{ shown, result: new Map([...onlyOnPages.map((item) => [keyOf(item), item]), ...shown]) },
    moved: new Set(steps.filter(({ isMoved }) => isMoved).map(({ item }) => keyOf(item))),
  };
}
