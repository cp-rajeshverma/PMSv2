// The items of a library, one by one, in the form in which they are compared and saved.
import { createHash } from 'node:crypto';

/** Every kind of item, in the order in which people see them. list: its name in the file, name and many: for people. */
export const KINDS = [
  { kind: 'domain', list: 'domains', name: 'Domain', many: 'Domains' },
  { kind: 'sub_domain', list: 'sub_domains', name: 'Sub-domain', many: 'Sub-domains' },
  { kind: 'region', list: 'regions', name: 'Region', many: 'Regions' },
  { kind: 'data_type', list: 'data_types', name: 'Kind of data', many: 'Kinds of data' },
  { kind: 'not_covered', list: 'not_covered', name: 'Notice', many: 'Notices' },
  { kind: 'pack', list: 'packs', name: 'Pack', many: 'Packs' },
  { kind: 'question_set', list: 'question_sets', name: 'Questions', many: 'Questions' },
  { kind: 'template', list: 'templates', name: 'Template', many: 'Templates' },
];
export const nameOfKind = (wanted) => KINDS.find(({ kind }) => kind === wanted).name;

/** An id is there once for its kind (RULE-CFG-01). */
export const keyOf = ({ kind, code }) => `${kind} ${code}`;

/** "Pack dpdp", as in the files. */
export const placeOf = ({ kind, code }) => `${nameOfKind(kind)} ${code}`;

/** "Pack DPDP", as people know it. Two sub-domains can have the same name, and a notice has none. */
export function titleOf({ kind, code, content }) {
  if (kind === 'not_covered') return `${nameOfKind(kind)} ${code}`;
  const title = `${nameOfKind(kind)} ${content.short_name ?? content.name}`;
  return kind === 'sub_domain' ? `${title} (${code})` : title;
}

export const revisionText = (number) => `r0.${number}`;

/** The order of the fields says nothing, the order in a list does. */
const inOneOrder = (value) => {
  if (Array.isArray(value)) return value.map(inOneOrder);
  if (value === null || typeof value !== 'object') return value;
  return Object.fromEntries(
    Object.keys(value)
      .sort()
      .map((name) => [name, inOneOrder(value[name])]),
  );
};
export const hashOf = (value) =>
  createHash('sha256')
    .update(JSON.stringify(inOneOrder(value)))
    .digest('hex');

/** What a run compares (RULE-RUN-11). For a pack only what gets into prompts. */
export function markOf({ kind, content }) {
  if (kind !== 'pack') return hashOf(content);
  const { short_name, name, standard, scope, rules } = content;
  return hashOf({ short_name, name, standard, scope, rules });
}

function itemOf(kind, { id, offered = true, ...content }, index) {
  return { kind, code: id, offered, order: index + 1, content, hash: hashOf(content) };
}

function itemsOf(library) {
  return KINDS.flatMap(({ kind, list }) => {
    if (kind !== 'sub_domain' && !library[list]) return []; // a library from before this list
    if (kind === 'domain') return library.domains.map(({ sub_domains, ...one }, index) => itemOf(kind, one, index));
    if (kind !== 'sub_domain') return library[list].map((one, index) => itemOf(kind, one, index));
    // An item of its own, so its name stays known when it is no longer offered. Its order counts inside its domain.
    return library.domains.flatMap(({ id: domain, sub_domains }) =>
      sub_domains.map((one, index) => itemOf(kind, { ...one, domain }, index)),
    );
  });
}

/**
 * The other way round: items of a database as one library, so that what a page changed gets the same checks as a file.
 * items: of readItem in the service.
 */
export function libraryFrom(items) {
  const kinds = Map.groupBy(items, ({ kind }) => kind);
  const listOf = (kind) =>
    (kinds.get(kind) ?? [])
      .toSorted((a, b) => a.order - b.order)
      .map(({ code, offered, content }) => ({ id: code, ...(offered ? {} : { offered }), ...content }));
  const subDomains = Map.groupBy(listOf('sub_domain'), ({ domain }) => domain);
  const withSubDomains = (one) => ({
    ...one,
    sub_domains: (subDomains.get(one.id) ?? []).map(({ domain: _domain, ...sub }) => sub),
  });
  const lists = KINDS.filter(({ kind }) => kind !== 'sub_domain').map(({ kind, list }) => [
    list,
    kind === 'domain' ? listOf(kind).map(withSubDomains) : listOf(kind),
  ]);
  return { format: 1, version: 1, ...Object.fromEntries(lists) };
}

/** A library that has been checked: { version, hash, items: by their key }. The hash includes the order. */
export function stateOf(library) {
  const items = itemsOf(library);
  const hash = hashOf(items.map(({ kind, code, offered, content }) => ({ kind, code, offered, content })));
  return { version: library.version, hash, items: new Map(items.map((item) => [keyOf(item), item])) };
}
