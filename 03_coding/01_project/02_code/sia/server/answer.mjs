// A project as the pages get it: what is saved, what is missing, and what this person may do now (AD-3).
import { savedLines } from './folder-texts.mjs';

export const revisionText = (number) => `r0.${number}`;
const allowed = (ok, why) => (ok ? { ok } : { ok, why });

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

/** rows: of listProjects in the store. mayOpen(id): whether this person may open the project. */
export const projectRows = (rows, access, mayOpen) =>
  rows.map((row) => ({
    code: row.code,
    title: row.title,
    customer: customerName(row, access),
    domain: null, // Nothing saves a domain yet.
    status: statusOf(row),
    revision: revisionText(row.revision),
    saved_at: row.changed_at,
    saved_by: access.nameOfUser(row.changed_by),
    can: { open: allowed(mayOpen(row.id), NOT_YOUR_ROLE) },
  }));

/** row: of findProject in the store. */
export function projectAnswer(row, person, access) {
  const missing = missingIn(row);
  const mayUse = (feature) => access.mayUse(person.id, feature, row);
  const [, locked] = lockOf(row) ?? [];
  return {
    data: {
      code: row.code,
      status: statusOf(row),
      revision: revisionText(row.revision),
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
        // Nothing saves a tick yet.
        ...{ sub_domains: [], regions: [], data_types: [], packs: [], packs_removed: [] },
        other_sub_domains: row.other_sub_domains,
        compliance_owner: row.compliance_owner,
        repository_folder: row.repository_folder,
        output_folder: row.output_folder,
      },
      missing,
      folders: savedLines(row),
      saved_at: row.changed_at,
      saved_by: access.nameOfUser(row.changed_by),
      last_step: null,
      // Nothing changes an archived project, so its last change was the archiving.
      archived:
        row.is_active === 0 ? { at: row.project_changed_at, by: access.nameOfUser(row.project_changed_by) } : null,
    },
    // The stories that approve and archive add the other cases of the other steps.
    can: {
      save: mayUse('project.update') ? allowed(!locked, locked) : allowed(false, NOT_YOUR_ROLE),
      send: mayUse('project.send') ? allowed(missing.length === 0, MISSING) : allowed(false, NOT_YOUR_ROLE),
      withdraw: allowed(false, NOT_IN_REVIEW),
      approve: allowed(false, NOT_IN_REVIEW),
      send_back: allowed(false, NOT_IN_REVIEW),
      archive: allowed(false, 'This is not possible yet.'),
      restore: allowed(false, 'The project is not archived.'),
    },
  };
}

const NOT_YOUR_ROLE = 'Your role in this project does not include this.';
const MISSING = 'Some information is still missing.';
const NOT_IN_REVIEW = 'The project is not in review.';

/** RULE-PRJ-14. Regions and data types are always missing, until the story that saves them. */
const missingIn = (row) =>
  [
    [row.description, 'a short description'],
    [row.customer_id, 'the customer'],
    [row.primary_domain, 'the primary domain'],
    [false, 'at least one region'],
    [false, 'the sensitive data types, or "None of these"'],
    [row.folders_passed_at, 'a passed folder check'],
  ]
    .filter(([isThere]) => !isThere)
    .map(([, text]) => text);
