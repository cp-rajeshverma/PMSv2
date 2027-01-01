// The content of a pack as plain values: what a person changes before it is saved. Nothing here knows the page. The server
// decides everything, and checks it again (AD-3).
// content: PackContent of the contract. choices: of the answer, { domains, data_types, regions } as [{ id, name }].
import { differentParts, isSame, mergedParts } from './parts.mjs';
import { ARTIFACTS } from './stage-names.mjs';

export const CONDITIONS = { data_types: 'Kinds of data', domains: 'Domains', regions: 'Regions' };
const TEXTS = {
  ...{ short_name: 'Short name', name: 'Name', standard: 'Standard', scope: 'For whom' },
  reason: 'Reason of a suggestion',
};
const FIELDS = { ...TEXTS, for_any_project: 'For any project', ...CONDITIONS };

/** What a person begins with: the draft, or the text in use. goesOn: see goOn. */
export const stateOf = ({ revision, content, draft }) => ({
  ...{ seen: draft?.version ?? null, begun_from: draft ? draft.begun_from : revision },
  ...{ base: draft?.content ?? content, content: draft?.content ?? content, goesOn: false },
});
export const hasChanged = ({ base, content, goesOn }) => goesOn || !isSame(base, content);
/** What is stored can be of another version of this page. */
export const isKept = (kept) =>
  (kept?.seen === null || Number.isInteger(kept?.seen)) &&
  (kept.begun_from === null || typeof kept.begun_from === 'string') &&
  [kept.base, kept.content].every((one) => Array.isArray(one?.rules) && Array.isArray(one.regions));
/** Whether somebody saved a draft, put it into use, discarded it or imported another text since the person began. */
export function isOutdated(kept, data) {
  const now = stateOf(data);
  return kept.seen !== now.seen || kept.begun_from !== (kept.goesOn ? data.revision : now.begun_from);
}
/** RULE-CFG-49: whether something newer is in use than the text that the draft began with. */
export const isNewer = ({ revision, draft }) => Boolean(draft) && draft.begun_from !== revision;

/* ---- Two texts ---- */
const partsOf = (content) => [
  ...Object.entries(FIELDS).map(([name, label]) => ({ key: name, label, value: content[name] })),
  ...content.rules.map((rule) => ({ key: `rule ${rule.id}`, label: `Rule ${rule.id}`, value: rule })),
];
const fromParts = (parts) => ({
  ...Object.fromEntries(parts.filter(({ key }) => key in FIELDS).map(({ key, value }) => [key, value])),
  rules: parts.filter(({ key }) => !(key in FIELDS)).map(({ value }) => value),
});
export const stagesText = ({ stages }) => stages.join(', ') || 'None';
export const artifactsText = ({ artifacts }) => artifacts.map((one) => ARTIFACTS[one]).join(', ') || 'None';
const ruleText = (rule) =>
  `${rule.title}\n${rule.text}\nStages: ${stagesText(rule)}\nDocuments: ${artifactsText(rule)}`;
const namesIn = (options, ids) => ids.map((id) => options.find((one) => one.id === id)?.name ?? id);

/** base: what the person began with, or left out to get every difference. Gives [{ label, mine, now }]. */
export function differences({ base, mine, now }, choices) {
  const textOf = ({ key, value }) => {
    if (key in CONDITIONS) return namesIn(choices[key], value).join(', ') || 'None';
    if (key === 'for_any_project') return value ? 'Yes' : 'No';
    return (key in FIELDS ? value : ruleText(value)) || 'Empty';
  };
  return differentParts({ base: base && partsOf(base), mine: partsOf(mine), now: partsOf(now) }, textOf);
}
/** What the person changed on top of what is there now. */
const merged = ({ base, mine, now }) =>
  fromParts(mergedParts({ base: partsOf(base), mine: partsOf(mine), now: partsOf(now) }));
/** The state after the person has seen both: on top of what is there now. */
export const continued = ({ base, content }, data) => {
  const now = stateOf(data);
  return { ...now, content: merged({ base, mine: content, now: now.content }) };
};
/** What a draft began with that was there before the pack was in use. So everything in it counts as changed. */
const NOTHING = {
  ...{ short_name: '', name: '', standard: '', scope: '', reason: '', for_any_project: false },
  ...{ data_types: [], domains: [], regions: [], rules: [] },
};
/**
 * "Go on from the new one": the changes of the draft on top of the text in use. first: the text that the draft began with, or
 * nothing. typed: the draft with what is not saved yet.
 */
export const goOn = (first, typed, { revision, content, draft }) => ({
  ...{ seen: draft.version, begun_from: revision, base: draft.content, goesOn: true },
  content: merged({ base: first ?? NOTHING, mine: typed, now: content }),
});

/* ---- Rules ---- */
export const withRule = (content, index, rule) => ({
  ...content,
  rules: index === undefined ? [...content.rules, rule] : content.rules.map((one, at) => (at === index ? rule : one)),
});
export const withoutRule = (content, index) => ({
  ...content,
  rules: content.rules.filter((_one, at) => at !== index),
});
/** given: { id, title, text, stages: texts, artifacts }. others: the ids of the other rules. Everything else can be missing in a draft. */
export function wrongInRule({ id }, others) {
  const wanted = id.trim();
  if (!/^[A-Z][A-Z0-9]{1,19}-\d\d$/.test(wanted)) return { 'rule-id': 'Enter an id like DPDP-07.' };
  return others.includes(wanted) ? { 'rule-id': 'There is a rule with this id already.' } : {};
}
export const ruleFrom = ({ id, title, text, stages, artifacts }) => ({
  ...{ id: id.trim(), title: title.trim(), text: text.trim(), stages: stages.map(Number), artifacts },
});

/* ---- Who gets it suggested ---- */
/** RULE-CFG-03, in words. */
export function suggestedText(content, choices) {
  if (content.for_any_project) return 'Nobody. It is offered to every project';
  const named = (field) => namesIn(choices[field], content[field]).join(', ');
  const what = [named('data_types'), named('domains')].filter(Boolean).join('. ');
  const regions = named('regions');
  const where = regions && `${content.regions.length === 1 ? 'Region' : 'Regions'} ${regions}`;
  return [what, where].filter(Boolean).join('. ') || 'Nobody yet';
}

/* ---- The certified PDF ---- */
const MOST_BYTES = 10_000_000; // RULE-CFG-48, like the server
const LONGEST_NAME = 120;
const megabytes = (tenths) => `${(tenths / 10).toFixed(1)} MB`;
export const sizeText = (bytes) => {
  if (bytes < 1000) return `${bytes} bytes`;
  return bytes < 999_500 ? `${Math.round(bytes / 1000)} KB` : megabytes(Math.round(bytes / 100_000));
};
/** What is wrong with a file, before it is read, or undefined. */
export function wrongFile({ name, size }) {
  if (!/\.pdf$/i.test(name)) return 'The file was not added. Choose a PDF. Its name ends with .pdf.';
  if (size > MOST_BYTES)
    return `The file was not added. It has ${megabytes(Math.ceil(size / 100_000))}. At most 10 MB are possible.`;
  if (size === 0) return 'The file was not added. It is empty.';
  if ([...name].length > LONGEST_NAME) return 'The file was not added. Its name has more than 120 characters.';
  return undefined;
}
