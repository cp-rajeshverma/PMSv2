// A project as the pages get it: what is saved, what is missing, and what this person may do now (AD-3).
import { neededChoices } from './choices.mjs';
import { savedLines } from './folder-texts.mjs';

export const revisionText = (number) => `r0.${number}`;
export const revisionNumber = (text) => Number(text.slice('r0.'.length));
const allowed = (ok, why) => (ok ? { ok } : { ok, why });

/** Whether a save was the last change of the project: it changes project and revision with one stamp. */
export const wasSaved = (row) => row.changed_at === row.project_changed_at && row.changed_by === row.project_changed_by;
const statusOf = (row) => (row.is_active === 0 ? 'archived' : row.status);
export const customerName = (row, access) =>
  row.customer_id === null ? '' : access.nameOfOrganization(row.customer_id);

/** Why nobody can save this project now: [rule, text], or undefined. */
export function lockOf(row) {
  if (row.is_active === 0) return ['RULE-PRJ-20', 'The project is archived. Restore it to change it.'];
  if (row.status === 'in_review') {
    return ['RULE-PRJ-15', 'The project is in review. Withdraw it, or wait for the decision, to change it.'];
  }
  return undefined;
}

/** Why nobody can take this step now: [rule, text], or undefined. */
export function whyNoStep(row, step) {
  if (step === 'restored') return row.is_active === 0 ? undefined : ['not_archived', 'The project is not archived.'];
  if (step === 'archived') return whyNotArchived(row);
  if (row.is_active === 0) return ['RULE-PRJ-20', 'The project is archived. Restore it first.'];
  if (step !== 'sent') return row.status === 'in_review' ? undefined : ['not_in_review', NOT_IN_REVIEW];
  if (row.status === 'in_review') return ['RULE-PRJ-15', 'The project is in review already.'];
  if (row.status === 'approved') return ['RULE-PRJ-17', 'The project is already approved.'];
  return missingIn(row).length > 0 ? ['RULE-PRJ-14', MISSING] : undefined;
}

function whyNotArchived(row) {
  if (row.is_active === 0) return ['RULE-PRJ-20', 'The project is archived.'];
  if (row.status !== 'in_review') return undefined;
  return ['RULE-PRJ-19', 'The project is in review. Withdraw it, or wait for the decision, to archive it.'];
}

/** rows: of listProjects in the store. domains: of the library. mayOpen(id): whether this person may open the project. */
export const projectRows = (rows, { access, domains, mayOpen }) =>
  rows.map((row) => ({
    code: row.code,
    title: row.title,
    customer: customerName(row, access),
    domain: domains.find(({ id }) => id === row.primary_domain)?.name ?? null,
    status: statusOf(row),
    revision: revisionText(row.revision),
    saved_at: row.changed_at,
    saved_by: access.nameOfUser(row.changed_by),
    can: { open: allowed(mayOpen(row.id), NOT_YOUR_ROLE) },
  }));

/** last: of lastStep in the store. */
const stepOf = (last, access) =>
  last
    ? {
        ...{ step: last.step, revision: revisionText(last.number), at: last.created_at },
        ...{ by: access.nameOfUser(last.created_by), comment: last.comment },
      }
    : null;

/** What this person may do with the project now. */
function canOf(row, person, access) {
  const mayUse = (feature) => access.mayUse(person.id, feature, row);
  const [, locked] = lockOf(row) ?? [];
  const step = (name, feature, notAllowed) => {
    const why = whyNoStep(row, name)?.[1] ?? (mayUse(feature) ? undefined : notAllowed);
    return allowed(why === undefined, why);
  };
  return {
    save: mayUse('project.update') ? allowed(!locked, locked) : allowed(false, NOT_YOUR_ROLE),
    send: step('sent', 'project.send', NOT_YOUR_ROLE),
    withdraw: step('withdrawn', 'project.send', NOT_YOUR_ROLE),
    approve: step('approved', 'project.approve', 'Only a platform admin can approve.'),
    send_back: step('sent_back', 'project.approve', 'Only a platform admin can send it back.'),
    archive: step('archived', 'project.archive', NOT_YOUR_ROLE),
    restore: step('restored', 'project.archive', NOT_YOUR_ROLE),
  };
}
const NOTHING = Object.fromEntries(
  ['save', 'send', 'withdraw', 'approve', 'send_back', 'archive', 'restore'].map((name) => [
    name,
    allowed(false, 'This is an earlier revision.'),
  ]),
);

/** row: of findProject in the store, also with an earlier revision. last: its newest step, of lastStep in the store. */
export function projectAnswer(row, last, person, access) {
  const isEarlier = row.number !== row.revision;
  return {
    data: {
      code: row.code,
      status: statusOf(row),
      revision: revisionText(row.number),
      next_revision: revisionText(row.revision + 1),
      locked: row.approved_at !== null,
      version: row.version,
      profile: {
        title: row.title,
        description: row.description,
        customer: customerName(row, access),
        primary_domain: row.primary_domain,
        other_domain: row.other_domain,
        secondary_domain: row.secondary_domain,
        ...{ sub_domains: row.sub_domains, regions: row.regions, data_types: row.data_types },
        ...{ packs: row.packs, packs_removed: row.packs_removed },
        other_sub_domains: row.other_sub_domains,
        compliance_owner: row.compliance_owner,
        repository_folder: row.repository_folder,
        output_folder: row.output_folder,
      },
      missing: isEarlier ? [] : missingIn(row),
      folders: savedLines(row),
      saved_at: row.changed_at,
      saved_by: access.nameOfUser(row.changed_by),
      last_step: stepOf(last, access),
      // Nothing changes an archived project, so its last change was the archiving.
      archived:
        row.is_active === 0 ? { at: row.project_changed_at, by: access.nameOfUser(row.project_changed_by) } : null,
    },
    can: isEarlier ? NOTHING : canOf(row, person, access),
  };
}

const NOT_YOUR_ROLE = 'Your role in this project does not include this.';
const MISSING = 'Some information is still missing.';
const NOT_IN_REVIEW = 'The project is not in review.';

/** RULE-PRJ-14 */
export const missingIn = (row) =>
  [
    [row.description, 'a short description'],
    [row.customer_id, 'the customer'],
    ...neededChoices(row).map(({ isThere, text }) => [isThere, text]),
    [row.folders_passed_at, 'a passed folder check'],
  ]
    .filter(([isThere]) => !isThere)
    .map(([, text]) => text);
