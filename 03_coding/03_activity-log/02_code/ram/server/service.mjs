import { actionList, commonColumns, searchText } from '../../packages/writing.mjs';
import { addEntry } from './store.mjs';

const TYPES = new Map([
  ['gate', 'Gate'],
  ['decision', 'Decision'],
]);

/** What is not on the activity page (RULE-ACT-22). SIA has the same names, because both use the code of user access. */
const PEOPLE = 'people';
const PLATFORM = 'platform';

function checkDeclaration({ action, type, area }) {
  if (type !== undefined && !TYPES.has(type)) throw new Error(`The action ${action} has no type that exists`);
  if (area !== undefined && ![PEOPLE, PLATFORM].includes(area))
    throw new Error(`The action ${action} has no area that exists in RAM`);
  if (type !== undefined && area !== undefined) throw new Error(`The action ${action} has either a type or an area`);
}

/** The activity log of RAM: what people do in RAM itself. The start makes one and hands it to the modules. */
export function activityService({ now }) {
  const actions = actionList({ parts: ['type', 'area'], check: checkDeclaration });
  return {
    /**
     * Makes the actions of a module known: [{ action, type, area, fields, needsReason }].
     * type: gate or decision. Without one the action is not on the activity page: area is then people, also when it is left
     * out, or platform for what is about RAM itself.
     */
    declare: actions.declare,
    /**
     * Adds one entry inside a change. Without it the change is taken back (AD-8).
     * entry: { action, person: { id, name, role } or null when RAM acts by itself, text, reason,
     * project: { id, code }, item: { kind, code }, about, changed: [{ field, before, after }] }
     */
    write(transaction, entry) {
      const declared = actions.find(entry.action);
      const common = commonColumns(declared, entry, { parts: [], app: 'RAM', now });
      const { action, type, area = PEOPLE } = declared;
      const isAboutPeople = type === undefined && area === PEOPLE;
      if (isAboutPeople !== (common.about_user_id !== null)) {
        throw new Error(`RULE-ACT-22 ${action} has either a type or a person whose access changed`);
      }
      if (area === PLATFORM && entry.project)
        throw new Error(`The action ${action} is about the platform, not a project`);
      if (type && !entry.project) throw new Error(`The action ${action} needs a project`);
      const { user_name, role, text, reason, item_code } = common;
      const search = searchText([user_name, role, text, reason, TYPES.get(type), item_code]);
      addEntry(transaction, { ...common, type: type ?? null, search });
      transaction.entryWritten();
    },
  };
}
