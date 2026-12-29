// What writing an entry has in common in SIA and RAM. Each application adds its own parts in its service.
import { timeText } from '../../../00_foundation/02_code/packages/database.mjs';

const DECLARED = ['action', 'fields', 'needsReason'];
/** Most characters of a sentence. */
export const SENTENCE = 300;
const REASON = 1000;
const ENTRY = ['action', 'person', 'text', 'reason', 'project', 'item', 'about', 'changed'];

/** A part with a wrong name would be lost without anybody knowing, because an entry cannot be corrected. */
function refuseUnknown(given, known, action) {
  const unknown = Object.keys(given).find((name) => !known.includes(name));
  if (unknown) throw new Error(`The action ${action} does not know the part "${unknown}"`);
}

/** Something that is there but means nothing, for example 0 or '', is not the same as left out. */
export const isGiven = (value) => value !== undefined && value !== null;

/** Something with two parts is there with both, or not at all. */
export function refuseIncomplete(entry, part, names) {
  const missing = isGiven(entry[part]) && names.find((name) => !entry[part][name]);
  if (missing) throw new Error(`The action ${entry.action} has a part "${part}" without ${missing}`);
}

/** Ids and the number of a run are whole numbers from 1. */
export function refuseNoNumber({ action }, part, value) {
  if (isGiven(value) && !(Number.isSafeInteger(value) && value > 0)) {
    throw new Error(`The action ${action} needs a whole number above 0 in "${part}"`);
  }
}

/** The message names the part only: a value that is not allowed must not reach the server log either. */
export function refuseLong(entry, part, most) {
  const { action } = entry;
  const value = entry[part];
  if (typeof value !== 'string') throw new Error(`The action ${action} needs the part "${part}" as text`);
  // Characters as the contracts count them: many emoji are two for the computer.
  if ([...value].length > most)
    throw new Error(`The action ${action} has a part "${part}" with more than ${most} characters`);
}

/** The actions that the modules make known at start. check: what the application asks of its own parts. */
export function actionList({ parts, check }) {
  const actions = new Map();
  return {
    declare(list) {
      for (const one of list) {
        const { action, fields = [], needsReason = false } = one;
        if (!action) throw new Error('A declared action has no name');
        refuseUnknown(one, [...DECLARED, ...parts], action);
        if (actions.has(action)) throw new Error(`The action ${action} is declared twice`);
        check(one);
        actions.set(action, { ...one, fields: [...fields], needsReason });
      }
    },
    find(action) {
      if (!actions.has(action)) throw new Error(`The action ${action} is not declared`);
      return actions.get(action);
    },
  };
}

/**
 * Checks an entry against its declaration and gives the columns that both applications have, without "search".
 * parts: what an entry has only in this application. app: the name it has when it acts by itself.
 */
export function commonColumns(declared, entry, { parts, app, now }) {
  const { action, person, text, reason = '', project, item, about, changed = [] } = entry;
  refuseUnknown(entry, [...ENTRY, ...parts], action);
  refuseIncomplete(entry, 'project', ['id', 'code']);
  refuseIncomplete(entry, 'item', ['kind', 'code']);
  refuseNoNumber(entry, 'project', project?.id);
  refuseNoNumber(entry, 'person', person?.id);
  refuseNoNumber(entry, 'about', about);
  if (!Array.isArray(changed)) throw new Error(`The action ${action} needs a list in "changed"`);
  refuseLong(entry, 'text', SENTENCE);
  if (!text.trim()) throw new Error(`The action ${action} has nothing in "text"`);
  refuseLong({ action, reason }, 'reason', REASON);
  // null has to be said: a person that was forgotten must not look like the application itself.
  if (person !== null && !(person?.id && person.name && person.role)) {
    throw new Error(`The action ${action} needs a person with id, name and role, or null`);
  }
  if (!reason.trim()) {
    if (person === null) throw new Error(`RULE-ACT-05 ${action} without a person needs a reason`);
    if (declared.needsReason) throw new Error(`RULE-ACT-07 ${action} needs a reason`);
  }
  return {
    created_at: timeText(now()),
    created_by: person?.id ?? null,
    user_name: person?.name ?? app,
    role: person?.role ?? null,
    action,
    text,
    reason,
    project_id: project?.id ?? null,
    project_code: project?.code ?? null,
    item_kind: item?.kind ?? null,
    item_code: item?.code ?? null,
    about_user_id: about ?? null,
    changed: JSON.stringify(changed.map((value) => changedValue(declared, value))),
  };
}

/** The messages name the field only. A value that is not allowed here must not reach the server log either. */
function changedValue({ action, fields }, { field, before, after }) {
  if (!fields.includes(field)) throw new Error(`RULE-ACT-10 ${action} did not declare the field "${field}"`);
  if (typeof before !== 'string' || typeof after !== 'string') {
    throw new Error(`${action}: "${field}" needs its value before and after as text`);
  }
  return [field, before, after];
}

/** One line for each part, so that a word is never found across two of them. */
export const searchText = (parts) =>
  parts
    .filter((part) => part)
    .join('\n')
    .toLowerCase();
