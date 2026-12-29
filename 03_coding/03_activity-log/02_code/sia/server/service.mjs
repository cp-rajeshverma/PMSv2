import {
  actionList,
  commonColumns,
  isGiven,
  refuseIncomplete,
  refuseLong,
  refuseNoNumber,
  SENTENCE,
  searchText,
} from '../../packages/writing.mjs';
import { addEntry, changeOrganization, latestOfRun } from './store.mjs';

const STAGES = [
  'Initiation & Governance',
  'Discovery & UX',
  'Business Requirements',
  'Solution Design',
  'Agile Planning',
  'Build',
  'Testing',
  'Release & Deployment',
  'Go-Live & Hypercare',
];
const STAGE = 'stage'; // declared for an action that is possible in every stage. The entry says in which
const AREAS = new Map([
  ['setup', 'Project setup'],
  ['runs', 'Runs'],
  ['people', 'People and roles'],
  ['platform', 'Templates, packs and models'],
]);
const RAM_TYPES = ['decision', 'status_change', 'review'];
const NEVER_IN_RAM = ['people', 'platform'];

function checkDeclaration({ action, area, ramType }) {
  if (area !== STAGE && !AREAS.has(area)) throw new Error(`The action ${action} has no area that exists`);
  if (ramType === undefined) return;
  if (!RAM_TYPES.includes(ramType)) throw new Error(`The action ${action} has no type for RAM that exists`);
  if (NEVER_IN_RAM.includes(area)) throw new Error(`RULE-ACT-22 ${action} is about ${area}, which RAM never shows`);
}

/** Id and name of the area. */
function areaOf({ action, area }, stage) {
  if (area !== STAGE) {
    if (stage !== undefined) throw new Error(`The action ${action} does not belong to a stage`);
    return [area, AREAS.get(area)];
  }
  if (!Number.isInteger(stage) || !STAGES[stage]) throw new Error(`The action ${action} needs a stage from 0 to 8`);
  return [`stage_${stage}`, `${stage} ${STAGES[stage]}`];
}

/**
 * Without these the entry would be missing in the log of its project or run, or in the history of access of a person.
 * An entry without a run goes to RAM with every publish, so a forgotten run would show what nobody published (RULE-ACT-18).
 */
function checkConcerned({ action, area }, { project, run, about }) {
  refuseNoNumber({ action }, 'run', run);
  if (area === 'people' && !about) throw new Error(`The action ${action} needs "about": whose access changed`);
  if (!NEVER_IN_RAM.includes(area) && !project) throw new Error(`The action ${action} needs a project`);
  if (['runs', STAGE].includes(area) && !run) throw new Error(`The action ${action} needs the number of its run`);
  if (area === 'platform' && project) throw new Error(`The action ${action} is about the platform, not a project`);
  if (area !== 'people' && about) throw new Error(`The action ${action} is not about a person, so it has no "about"`);
  if (run && !project) throw new Error(`The action ${action} has a run without its project`);
}

function checkRamPart({ action, ramType }, entry) {
  const { ramText, ramItem } = entry;
  refuseIncomplete(entry, 'ramItem', ['kind', 'code']);
  if (ramType && !ramText) throw new Error(`The action ${action} needs a sentence for RAM`);
  if (ramText) refuseLong(entry, 'ramText', SENTENCE);
  if (!ramType && (isGiven(ramText) || isGiven(ramItem)))
    throw new Error(`The action ${action} was not declared for RAM`);
}

const runCode = (number) => `RUN-${String(number).padStart(3, '0')}`;

/** What stands in the place of the role when SIA acted without a person (RULE-ACT-05). */
const BY_ITSELF = 'by itself';

/** The activity log of SIA. The start makes one and hands it to the modules. */
export function activityService({ database, now }) {
  const actions = actionList({ parts: ['area', 'ramType'], check: checkDeclaration });
  return {
    /**
     * Makes the actions of a module known: [{ action, area, ramType, fields, needsReason }].
     * area: setup, runs, people, platform or stage. ramType: decision, status_change, review, or left out: never in RAM.
     */
    declare: actions.declare,
    /**
     * Adds one entry inside a change. Without it the change is taken back (AD-8).
     * entry: { action, person: { id, name, role } or null when SIA acts by itself, text, reason, stage,
     * project: { id, code }, run, item: { kind, code }, about, changed: [{ field, before, after }], ramText, ramItem }
     */
    write(transaction, entry) {
      const declared = actions.find(entry.action);
      const parts = ['stage', 'run', 'ramText', 'ramItem'];
      const common = commonColumns(declared, entry, { parts, app: 'SIA', now });
      const [area, areaName] = areaOf(declared, entry.stage);
      checkConcerned(declared, entry);
      checkRamPart(declared, entry);
      const { run, ramText, ramItem } = entry;
      addEntry(transaction, {
        ...common,
        area,
        run_number: run ?? null,
        ram_type: declared.ramType ?? null,
        ram_text: ramText ?? null,
        ram_item_kind: ramItem?.kind ?? null,
        ram_item_code: ramItem?.code ?? null,
        search: searchText([
          common.user_name,
          common.role,
          common.text,
          ramText,
          common.reason,
          areaName,
          common.project_code,
          run && runCode(run),
          common.item_code,
        ]),
      });
      transaction.entryWritten();
    },
    /**
     * For the page of a run: its latest entries, the newest first, as [{ at, by, role, text }]. project: its id. run: its
     * number. Inside a change it also gives the entries of that change.
     */
    ofRun: (project, run, count) =>
      latestOfRun(database, { project, run, count }).map(({ created_at, user_name, role, text }) => ({
        ...{ at: created_at, by: user_name, role: role ?? BY_ITSELF, text },
      })),
    /**
     * For 01_project, inside the change that gives a project another customer: its publishes and commits belong to that
     * organization then. project, organization: ids. Entries have none, because they never change (RULE-ACT-03).
     */
    customerChanged: (transaction, project, organization) =>
      changeOrganization(transaction, { project, org: organization }),
  };
}
