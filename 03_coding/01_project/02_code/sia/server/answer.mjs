// A project as the pages get it: what is saved, what is missing, and what this person may do now (AD-3).
const revisionText = (number) => `r0.${number}`;
const allowed = (ok, why) => (ok ? { ok } : { ok, why });

/** row: of findProject in the store. */
export function projectAnswer(row, person, access) {
  const customer = row.customer_id === null ? '' : access.nameOfOrganization(row.customer_id);
  const missing = missingIn(row);
  const mayUse = (feature) => access.mayUse(person.id, feature, row);
  return {
    data: {
      code: row.code,
      status: row.status,
      revision: revisionText(row.revision),
      next_revision: revisionText(row.revision + 1),
      locked: row.approved_at !== null,
      version: row.version,
      profile: {
        title: row.title,
        description: row.description,
        customer,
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
      folders: [],
      saved_at: row.changed_at,
      saved_by: access.nameOfUser(row.changed_by),
      last_step: null,
      archived: null,
    },
    // There are only drafts yet. The stories that approve and archive add the other cases.
    can: {
      save: allowed(mayUse('project.update'), NOT_YOUR_ROLE),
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
