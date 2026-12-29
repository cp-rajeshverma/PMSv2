// What a project is at this moment, for a module that records what its work was based on (RULE-RUN-05).
import { createHash } from 'node:crypto';
import { revisionText } from './answer.mjs';

/** Everything that a person saves with the form. Status, approval and folder check are not saved, so they are not here. */
const SAVED = [
  ...['title', 'description', 'customer_id', 'primary_domain', 'other_domain', 'secondary_domain', 'sub_domains'],
  ...['other_sub_domains', 'regions', 'data_types', 'packs', 'packs_removed', 'compliance_owner'],
  ...['repository_folder', 'output_folder'],
];

/**
 * row: of findProject in the store. packs: all of the library, in its order.
 * The mark also holds the time of the save, so a save that takes an earlier one back counts too (RULE-RUN-11). It leaves
 * out the version of the project, because archiving and restoring raise that.
 */
export function snapshotOf(row, packs) {
  const content = [row.number, row.changed_at, ...SAVED.map((name) => row[name])];
  return {
    revision: revisionText(row.number),
    saved_at: row.changed_at,
    mark: createHash('sha256').update(JSON.stringify(content)).digest('hex'),
    packs: packs
      .filter(({ id }) => row.packs.includes(id))
      .map(({ id, short_name, revision, mark }) => ({ id, short_name, revision, mark })),
  };
}
