// What differs between two versions of the library, and what must not differ.
import { hashOf, KINDS, keyOf, placeOf } from './items.mjs';

const CONFIRMED_TEXT = ['standard', 'scope', 'rules'];
const isEqual = (one, other) => hashOf(one) === hashOf(other);

/**
 * RULE-CFG-10. Gives what is wrong with the version, or undefined. earlier and delivered: see stateOf.
 * where: "loaded" or "on the branch main".
 */
export function mistakeOfVersion(earlier, delivered, where) {
  const { version } = delivered;
  if (version < earlier.version) {
    return `Version ${version} is lower than version ${earlier.version}, which is ${where}. To go back, deliver the earlier content with a version above ${earlier.version}`;
  }
  if (version === earlier.version && delivered.hash !== earlier.hash) {
    return `Version ${version} is ${where} already, with other content. Raise the version in library.yaml`;
  }
  return undefined;
}

/**
 * What a new version must not do to an earlier one, each with its item.
 * packs: what the packs said before, [{ code, content }] in the order of their revisions. As many as are known.
 */
export function mistakesAgainst(earlier, delivered, packs) {
  return [
    ...goneItems(earlier, delivered),
    ...goneChunks(earlier, delivered),
    ...usedRules(earlier, delivered, packs),
    ...oldDates(delivered, packs),
  ];
}

/** RULE-CFG-11: a project that has the item would lose it, or could not be saved any more. */
function goneItems(earlier, delivered) {
  return [...earlier.items.values()].flatMap((item) => {
    const now = delivered.items.get(keyOf(item));
    if (!now) return [`${placeOf(item)}: is not in the files any more. Put it back and write "offered: false"`];
    if (item.kind !== 'sub_domain' || now.content.domain === item.content.domain) return [];
    const { domain } = item.content;
    return [
      `${placeOf(item)}: has to stay in the domain ${domain}. Write "offered: false" there, and add one with a new id`,
    ];
  });
}

/** Saved documents have the chunks of their template. */
function goneChunks(earlier, delivered) {
  return [...earlier.items.values()]
    .filter(({ kind }) => kind === 'template')
    .flatMap((template) => {
      const now = delivered.items.get(keyOf(template))?.content.chunks.map(({ code }) => code);
      return template.content.chunks
        .filter(({ code }) => now && !now.includes(code))
        .map(({ code }) => `${placeOf(template)}, chunk ${code}: has to stay, because saved documents have it`);
    });
}

export const packsOf = ({ items }) => [...items.values()].filter(({ kind }) => kind === 'pack');
const ruleIds = ({ content }) => content.rules.map(({ id }) => id);

/** RULE-CFG-01: documents name a rule by its id, so an id never gets another meaning. */
function usedRules(earlier, delivered, packs) {
  const owners = new Map(packs.flatMap((pack) => ruleIds(pack).map((id) => [id, pack.code])));
  return packsOf(delivered).flatMap((pack) => {
    const before = earlier.items.get(keyOf(pack));
    const kept = before ? ruleIds(before) : [];
    return ruleIds(pack)
      .filter((id) => owners.has(id) && !kept.includes(id))
      .map((id) => {
        const owner = owners.get(id);
        const why = owner === pack.code ? 'was removed earlier' : `belongs to the pack ${owner}`;
        return `${placeOf(pack)}, rule ${id}: this id ${why}. Use a new one`;
      });
  });
}

/** RULE-CFG-05: a confirmation is about the text that the expert has seen. */
function oldDates(delivered, packs) {
  return packsOf(delivered).flatMap((pack) => {
    const { confirmed } = pack.content;
    const dates = packs
      .filter(({ code, content }) => code === pack.code && content.confirmed)
      .filter(({ content }) => CONFIRMED_TEXT.some((field) => !isEqual(content[field], pack.content[field])))
      .map(({ content }) => content.confirmed.on)
      .sort();
    if (!confirmed || dates.length === 0 || confirmed.on > dates.at(-1)) return [];
    return [
      `${placeOf(pack)}: an expert confirmed other rules, scope or standard on ${dates.at(-1)}. This text needs a later date, or "confirmed: null"`,
    ];
  });
}

/**
 * What an import changes: { added, changed, withdrawn, offeredAgain } as lists of { item, before }, unchanged as a
 * number, and reordered: the kinds with another order. An item can be changed and withdrawn at once.
 * earlier: undefined when nothing is loaded. moved: keys of items that get a new revision together with others.
 */
export function changesBetween(earlier, delivered, moved = new Set()) {
  const pairs = [...delivered.items.values()].map((item) => ({ item, before: earlier?.items.get(keyOf(item)) }));
  const known = pairs.filter(({ before }) => before);
  const changed = known.filter(({ item, before }) => item.hash !== before.hash || moved.has(keyOf(item)));
  const withdrawn = known.filter(({ item, before }) => before.offered && !item.offered);
  const offeredAgain = known.filter(({ item, before }) => !before.offered && item.offered);
  return {
    added: pairs.filter(({ before }) => !before),
    changed,
    withdrawn,
    offeredAgain,
    unchanged: known.length - new Set([...changed, ...withdrawn, ...offeredAgain]).size,
    reordered: KINDS.map(({ kind }) => kind).filter((kind) =>
      isReordered(known.filter((one) => one.item.kind === kind)),
    ),
  };
}

/** A new item in between moves the others without changing their order. pairs: in the order of the new version. */
function isReordered(pairs) {
  const groups = Map.groupBy(pairs, ({ item }) => item.content.domain); // a sub-domain counts inside its domain
  return [...groups.values()].some((group) =>
    group.some(({ before }, index) => index > 0 && before.order < group[index - 1].before.order),
  );
}

/** The ids of the rules of a pack that are new, changed and removed. */
export function changesOfRules({ item, before }) {
  const [now, then] = [item, before].map(({ content }) => new Map(content.rules.map((rule) => [rule.id, rule])));
  const ids = [...now.keys()];
  return {
    added: ids.filter((id) => !then.has(id)),
    changed: ids.filter((id) => then.has(id) && !isEqual(now.get(id), then.get(id))),
    removed: [...then.keys()].filter((id) => !now.has(id)),
  };
}
