// What the command shows: each item that an import changes, with its fields and rules (RULE-CFG-13).
import { changesOfRules } from './compare.mjs';
import { hashOf, KINDS, revisionText, titleOf } from './items.mjs';

const FIRST = 20;
const SECOND = 26;
const NAMES = ['name', 'short_name'];

/** preview: what previewLibrary or importLibrary gave. */
export function previewText({ loaded, delivered, isSame, changes, toDecide, stays }) {
  if (isSame) return `Nothing to import. Version ${loaded} is loaded already.`;
  const { added, changed, withdrawn, offeredAgain, unchanged, reordered } = changes;
  const orders = KINDS.filter(({ kind }) => reordered.includes(kind)).map(({ many }) => many);
  const groups = [
    [
      'To decide',
      toDecide.map((name) => columns(name, `a page and the file changed it: --keep ${name} or --take ${name}`)),
    ],
    ['Changed', changed.flatMap(linesOfChange)],
    ['New', added.map(({ item }) => (item.offered ? titleOf(item) : columns(titleOf(item), 'not offered')))],
    ['No longer offered', withdrawn.map(({ item }) => columns(titleOf(item), 'projects that have it keep it'))],
    ['Offered again', offeredAgain.map(({ item }) => titleOf(item))],
    ['Changed on a page', stays.map((item) => columns(titleOf(item), 'stays, the file did not change it'))],
    ['Other order', orders.length > 0 ? [orders.join(', ')] : []],
    ['Unchanged', loaded === null ? [] : [`${unchanged} ${unchanged === 1 ? 'item' : 'items'}`]],
  ];
  const lines = groups.flatMap(([name, list]) =>
    list.map((line, index) => `${(index === 0 ? name : '').padEnd(FIRST)}${line}`),
  );
  const start = loaded === null ? 'Nothing is loaded yet' : `Loaded is version ${loaded}`;
  return [`${start}, delivered is version ${delivered}.`, '', ...lines].join('\n');
}

const columns = (title, more) => `${title.padEnd(SECOND - 1)} ${more}`;

function linesOfChange({ item, before }) {
  const fields = [...new Set([before, item].flatMap(({ content }) => Object.keys(content)))];
  const texts = fields.map((field) => fieldText(field, { item, before })).filter(Boolean);
  const revisions = `${revisionText(before.revision)} -> ${revisionText(before.revision + 1)}`;
  // A template without a change of its own has other questions.
  return [
    columns(titleOf(item), revisions),
    ...(texts.length > 0 ? texts : ['with its questions']).map((text) => `  ${text}`),
  ];
}

/** What changed in one field, or undefined. */
function fieldText(field, { item, before }) {
  const [now, then] = [item, before].map(({ content }) => content[field]);
  if (hashOf([now]) === hashOf([then])) return undefined; // in a list, because a field can be missing
  if (field === 'rules') return ruleText({ item, before }) || 'other order of the rules';
  if (field === 'confirmed')
    return now ? `confirmed by: ${now.by}, ${now.on}` : 'not confirmed any more, a starter again';
  const name = field.replaceAll('_', ' ');
  if (NAMES.includes(field)) return `${name}: ${then} -> ${now}`;
  if (field === 'for_any_project') return now ? 'for any project now, never suggested' : 'not for any project any more';
  if (!Array.isArray(now ?? then)) return `${name} changed`;
  const [list, earlier] = [now ?? [], then ?? []];
  if (PARTS[field]) return partsText(PARTS[field], list, earlier) || `other order of the ${name}`;
  const parts = [
    ...list.filter((one) => !earlier.includes(one)).map((one) => `${one} new`),
    ...earlier.filter((one) => !list.includes(one)).map((one) => `${one} removed`),
  ];
  return `${name}: ${parts.join(', ') || 'other order'}`;
}

/** The lists of questions and templates that hold more than texts: [{ label, id, value }] of a list. */
const PARTS = {
  steps: (steps) =>
    steps.flatMap(({ questions, ...step }) => [
      { label: 'step', id: step.id, value: step },
      ...questions.map((one) => ({ label: 'question', id: one.id, value: { ...one, step: step.id } })),
    ]),
  volumes: (rows) => rows.map((row) => ({ label: 'row', id: row.id, value: row })),
  chunks: (chunks) => chunks.map((chunk) => ({ label: 'chunk', id: chunk.code, value: chunk })),
};

/** "question Q09 changed: example", "row VOL-08 new". Without the texts, which can be very long. */
function partsText(partsOf, list, earlier) {
  const byId = (parts) => new Map(partsOf(parts).map((part) => [`${part.label} ${part.id}`, part.value]));
  const [now, then] = [byId(list), byId(earlier)];
  const texts = [...now].map(([name, value]) => {
    if (!then.has(name)) return `${name} new`;
    const before = then.get(name);
    const fields = [...new Set([before, value].flatMap(Object.keys))].filter(
      (field) => hashOf([before[field]]) !== hashOf([value[field]]),
    );
    return fields.length > 0 ? `${name} changed (${fields.map((field) => field.replaceAll('_', ' ')).join(', ')})` : '';
  });
  const gone = [...then.keys()].filter((name) => !now.has(name)).map((name) => `${name} removed`);
  return [...texts.filter(Boolean), ...gone].join(', ');
}

function ruleText(pair) {
  const { added, changed, removed } = changesOfRules(pair);
  const words = [
    [changed, 'changed'],
    [added, 'new'],
    [removed, 'removed'],
  ];
  return words.flatMap(([ids, word]) => ids.map((id) => `rule ${id} ${word}`)).join(', ');
}
