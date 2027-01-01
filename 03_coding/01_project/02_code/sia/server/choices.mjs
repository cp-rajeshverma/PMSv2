// What a project chooses from the library: domains, regions, kinds of data and packs. A project keeps only their ids.
// Pure functions. library: what current() of 08_configuration gives, handed over by the start (S01-4).
const [OTHER, NONE] = ['other', 'none']; // always in the library (RULE-CFG-04)
const DOMAINS = ['primary_domain', 'secondary_domain'];
/** Lists of ids, with their name for the activity log. */
const LISTS = {
  sub_domains: 'Sub-domains',
  regions: 'Regions',
  data_types: 'Sensitive data',
  packs: 'Compliance packs',
  packs_removed: 'Removed packs',
};
const NAMES = Object.keys(LISTS);

/** Every item by its id, for each field that can hold it. Another field can have the same id. */
function itemsOf({ domains, regions, data_types, packs }) {
  const byId = (items) => new Map(items.map((item) => [item.id, item]));
  const parts = domains.flatMap(({ id, name, sub_domains }) =>
    // Two domains can have a sub-domain with the same name.
    sub_domains.map((one) => ({ ...one, domain: id, name: `${name}: ${one.name}` })),
  );
  const shortNames = byId(packs.map((pack) => ({ ...pack, name: pack.short_name })));
  const ofDomains = byId(domains);
  return {
    ...{ primary_domain: ofDomains, secondary_domain: ofDomains, sub_domains: byId(parts) },
    ...{ regions: byId(regions), data_types: byId(data_types), packs: shortNames, packs_removed: shortNames },
  };
}
const namesOf = (ids, items) => ids.map((id) => items.get(id)?.name ?? id).join(', ');
const domainsOf = (profile) => DOMAINS.map((name) => profile[name]).filter((id) => id !== null);
/** In the order of the library, as people see them. What is not in it comes last. */
const inOrder = (ids, items) => {
  const places = new Map([...items.keys()].map((id, index) => [id, index]));
  return ids.toSorted(
    (a, b) => (places.get(a) ?? Number.POSITIVE_INFINITY) - (places.get(b) ?? Number.POSITIVE_INFINITY),
  );
};

/** Ids are compared in one order, because the order of ticks says nothing. The other domain has a text only with "other". */
export function cleanChoices(given) {
  const domains = Object.fromEntries(DOMAINS.map((name) => [name, given[name]]));
  const lists = Object.fromEntries(NAMES.map((name) => [name, [...new Set(given[name])].sort()]));
  return { ...domains, ...lists, ...(domainsOf(domains).includes(OTHER) ? {} : { other_domain: '' }) };
}

/**
 * The packs that a person removed (RULE-PRJ-07, RULE-CFG-17). Only choosing one again takes that back, so a request that
 * forgets one changes nothing. saved: the project as it is, or undefined.
 */
export function removedPacks({ packs, packs_removed }, saved = { packs: [], packs_removed: [] }) {
  const all = new Set([...saved.packs, ...saved.packs_removed, ...packs_removed]);
  return [...all].filter((id) => !packs.includes(id)).sort();
}

export const areSameChoices = (one, other) =>
  DOMAINS.every((name) => one[name] === other[name]) && NAMES.every((name) => one[name].join() === other[name].join());

/** What cannot be saved: { field: [code, text] }. saved: the project as it is, or undefined. */
export function problemsOfChoices(values, saved, library) {
  const items = itemsOf(library);
  const problems = {};
  for (const name of DOMAINS) {
    const id = values[name];
    if (id === null) continue;
    const item = items[name].get(id);
    if (!item) problems[name] = UNKNOWN;
    else if (!item.offered && !(saved && domainsOf(saved).includes(id)))
      problems[name] = ['RULE-CFG-16', `${item.name} is no longer offered. Choose another one.`];
  }
  if (values.primary_domain !== null && values.primary_domain === values.secondary_domain)
    problems.secondary_domain = ['same_domain', 'Choose another domain than the primary one.'];
  for (const name of NAMES) {
    const isNew = (id) => !saved?.[name].includes(id);
    if (values[name].some((id) => !items[name].has(id))) problems[name] = UNKNOWN;
    // A decision against a pack is no choice, so it can always be saved.
    else if (name !== 'packs_removed') {
      const gone = values[name].filter((id) => !items[name].get(id).offered && isNew(id));
      const names = namesOf(inOrder(gone, items[name]), items[name]);
      if (gone.length > 0) problems[name] = ['RULE-CFG-16', `No longer offered: ${names}.`];
    }
  }
  // After another mistake in the domains this would only be its result.
  if (!problems.sub_domains && !DOMAINS.some((name) => problems[name])) {
    const chosen = domainsOf(values);
    const foreign = values.sub_domains.filter((id) => !chosen.includes(items.sub_domains.get(id).domain));
    const names = namesOf(foreign, items.sub_domains);
    if (foreign.length > 0) problems.sub_domains = ['other_domain', `Not a part of the chosen domains: ${names}.`];
  }
  if (values.data_types.includes(NONE) && values.data_types.length > 1)
    problems.data_types = ['none_alone', 'Choose "None of these" alone, or take its tick away.'];
  return problems;
}
const UNKNOWN = ['unknown_choice', 'This choice does not exist. Load the page again.'];

/** What the approval needs of them (RULE-PRJ-14). */
export const neededChoices = ({ other_domain, regions, data_types, ...profile }) => [
  { field: 'primary_domain', isThere: profile.primary_domain !== null, text: 'the primary domain' },
  {
    field: 'other_domain',
    isThere: !domainsOf(profile).includes(OTHER) || other_domain !== '',
    text: 'a description of the domain "Other"',
  },
  { field: 'regions', isThere: regions.length > 0, text: 'at least one region' },
  { field: 'data_types', isThere: data_types.length > 0, text: 'the sensitive data types, or "None of these"' },
];

const PRIMARY = 'Primary domain';
const DESCRIBED = 'Description of the domain';
const SECONDARY = 'Secondary domain';
const OTHERS = 'Other sub-domains';
/** The fields of an entry in the activity log. */
export const CHOICE_FIELDS = [PRIMARY, DESCRIBED, SECONDARY, ...Object.values(LISTS), OTHERS];
/** Each with its text now, with the names of today. */
export function choiceTexts(profile, library) {
  const items = itemsOf(library);
  const textOf = (name) => namesOf(inOrder([profile[name] ?? []].flat(), items[name]), items[name]);
  return [
    [PRIMARY, textOf('primary_domain')],
    [DESCRIBED, profile.other_domain],
    [SECONDARY, textOf('secondary_domain')],
    ...NAMES.map((name) => [LISTS[name], textOf(name)]),
    [OTHERS, profile.other_sub_domains],
  ];
}

/**
 * The names of what a project chose, in the order of the library, also of what is no longer offered: { domains, regions,
 * data_types } as lists of texts, a domain with its sub-domains, and packs as [{ id, short_name, name }].
 */
export function namesOfChoices(profile, library) {
  const items = itemsOf(library);
  const named = (name) => inOrder(profile[name], items[name]).map((id) => items[name].get(id)?.name ?? id);
  const nameOf = (id) => (id === OTHER && profile.other_domain) || (items.primary_domain.get(id)?.name ?? id);
  const domains = domainsOf(profile).map((id) => {
    const parts = library.domains.find((domain) => domain.id === id)?.sub_domains ?? [];
    const chosen = parts.filter((part) => profile.sub_domains.includes(part.id)).map(({ name }) => name);
    return chosen.length > 0 ? `${nameOf(id)} (${chosen.join(', ')})` : nameOf(id);
  });
  return {
    domains: [...domains, ...[profile.other_sub_domains].filter(Boolean)],
    regions: named('regions'),
    data_types: named('data_types'),
    packs: library.packs
      .filter(({ id }) => profile.packs.includes(id))
      .map(({ id, short_name, name }) => ({ id, short_name, name })),
  };
}

/** Which of these are in the library nowhere. used: [{ field, id }], field as in the profile. */
export function lostChoices(used, library) {
  const items = itemsOf(library);
  return used.filter(({ field, id }) => !items[field].has(id));
}

/** For the form: also what is no longer offered, because a project can have it. */
export function optionsOf({ domains, regions, data_types, packs }) {
  const option = ({ id, name, offered }) => ({ id, name, offered });
  return {
    domains: domains.map((one) => ({ ...option(one), sub_domains: one.sub_domains.map(option) })),
    regions: regions.map(option),
    data_types: data_types.map(option),
    packs: packs.map(({ id, short_name, name, revision, confirmed, offered, own }) => ({
      ...{ id, short_name, name, revision, confirmed, offered, own },
    })),
  };
}
