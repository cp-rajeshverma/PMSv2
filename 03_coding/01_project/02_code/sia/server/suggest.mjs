// Suggestions: text and choices in, suggestions out, without a model. Nothing is saved (RULE-PRJ-05).
const [SHORTEST, LONGEST] = [3, 6];

/**
 * A code for a title: the first letters of the words, then the next consonants of the last word. When it is taken, one
 * more of them. isTaken(code). Gives null when nothing fits, and then a person enters one (RULE-PRJ-02).
 */
export function suggestCode(title, isTaken) {
  const words = title
    .normalize('NFD')
    .replace(/[\p{M}'’]/gu, '') // é is e, and "Children's" is one word
    .toUpperCase()
    .split(/[^\p{L}]+/u)
    .map((word) => word.replace(/[^A-Z]/g, ''))
    .filter(Boolean);
  const firsts = words.map(([first]) => first).slice(0, SHORTEST);
  const letters = `${firsts.join('')}${(words.at(-1) ?? '').slice(1).replace(/[AEIOU]/g, '')}`;
  for (let length = SHORTEST; length <= Math.min(LONGEST, letters.length); length += 1) {
    const code = letters.slice(0, length);
    if (!isTaken(code)) return code;
  }
  return null;
}

const MOST_DOMAINS = 2;

/**
 * The domains whose words are in the text, those with the most words first (RULE-PRJ-05). Only whole words count, also
 * with an added "s". When two are equal, the order of the library decides.
 */
export function suggestDomains({ title, description }, domains) {
  const found = new Set(
    `${title}\n${description}`
      .normalize('NFC')
      .toLowerCase()
      .match(/[\p{L}\p{M}\p{N}]+/gu),
  );
  return domains
    .filter(({ offered }) => offered) // RULE-CFG-16
    .map(({ id, words }) => ({
      id,
      words: words.map((word) => [word, `${word}s`].find((one) => found.has(one))).filter(Boolean),
    }))
    .filter(({ words }) => words.length > 0)
    .sort((a, b) => b.words.length - a.words.length)
    .slice(0, MOST_DOMAINS);
}

const hasOne = (wanted, chosen) => wanted.some((id) => chosen.includes(id));
/** RULE-PRJ-06, RULE-CFG-03: a domain or a kind of data matches. */
const matches = ({ domains, data_types }, given) =>
  hasOne(domains, [given.primary_domain, given.secondary_domain]) || hasOne(data_types, given.data_types);

const KEPT = 'Remove the tick if it does not apply any more.';
const WITHDRAWN = 'It still counts for this project. Once you remove the tick and save, it cannot be chosen again.';

/**
 * The packs for what is chosen so far, in groups. given: the form. saved: the packs that the project has now.
 * SIA ticks what it suggests, and never again what a person removed (RULE-PRJ-05, RULE-PRJ-07).
 */
export function suggestPacks(given, saved, packs) {
  const isWithoutRegion = given.regions.length === 0;
  const isSuggested = (pack) =>
    pack.offered &&
    matches(pack, given) &&
    (pack.regions.length === 0 || isWithoutRegion || hasOne(pack.regions, given.regions));
  const isRemoved = ({ id }) => given.packs_removed.includes(id) && !given.packs.includes(id);
  const line = (pack, group, { reason = pack.reason, chosen = !isRemoved(pack) } = {}) => ({
    ...{ id: pack.id, name: pack.name, group, reason, chosen },
    check_region: group === 'suggested' && isWithoutRegion && pack.regions.length > 0,
    ...{ confirmed: pack.confirmed, offered: pack.offered },
  });
  const suggested = packs.filter(isSuggested);
  const ofProject = packs.filter((pack) => pack.offered && pack.own); // RULE-CFG-51
  const general = packs.filter((pack) => pack.offered && pack.for_any_project && !pack.own);
  const earlier = packs.filter(
    (pack) => saved.includes(pack.id) && ![suggested, ofProject, general].some((list) => list.includes(pack)),
  );
  return [
    ...suggested.map((pack) => line(pack, 'suggested')),
    ...earlier.map((pack) => line(pack, 'chosen_earlier', { reason: pack.offered ? KEPT : WITHDRAWN })),
    ...ofProject.map((pack) => line(pack, 'only_project', { chosen: given.packs.includes(pack.id) })),
    ...general.map((pack) => line(pack, 'any_project', { chosen: given.packs.includes(pack.id) })),
  ];
}

/** What no pack covers yet (RULE-PRJ-08). A notice for regions waits until one of them is chosen (RULE-CFG-07). */
export const notCovered = (given, notices) =>
  notices
    .filter(
      (notice) =>
        notice.offered &&
        matches(notice, given) &&
        (notice.regions.length === 0 || hasOne(notice.regions, given.regions)),
    )
    .map(({ text }) => text);
