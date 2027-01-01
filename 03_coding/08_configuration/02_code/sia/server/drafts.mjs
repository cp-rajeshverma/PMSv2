// What packs and templates have in common on pages (RULE-CFG-44, RULE-CFG-45): who may change them, drafts, conflicts, reasons.
import { timeText } from '../../../../00_foundation/02_code/packages/database.mjs';
import { Refusal } from '../../../../00_foundation/02_code/packages/refusal.mjs';
import { problemOf } from '../../../../00_foundation/02_code/packages/text.mjs';
import { mistakeOfDate } from './check.mjs';
import { KINDS, keyOf, revisionText } from './items.mjs';
import { UPDATE_FEATURE } from './library-features.mjs';
import { oneLine } from './page-content.mjs';
import { mistakesOfDraft } from './page-mistakes.mjs';
import * as pages from './pages-store.mjs';
import * as store from './store.mjs';

export const DRAFT_SAVE = 'library_draft_save';
export const DRAFT_DISCARD = 'library_draft_discard';
const ALL_KINDS = KINDS.map(({ kind }) => kind);
const LONGEST_REASON = 1000;
const ONLY_ADMINS = 'Only a platform admin changes the packs and templates of the platform.';
/** Ends a change in which there is nothing to do. It would need an entry otherwise (AD-8). */
export const NOTHING_TO_SAVE = new Error('Nothing was saved, because it is saved already');

export const allowed = (why) => (why === undefined ? { ok: true } : { ok: false, why });
export const refuse = (code, message, field) => {
  throw new Refusal(422, code, message, field ? { fields: { [field]: message } } : undefined);
};
export const notThere = (message = 'This does not exist, or you may not see it.') =>
  new Refusal(404, 'not_found', message);
export const numberOf = (revision) => Number(revision.slice('r0.'.length));
const countOf = (count, one) => `${count} ${one}${count === 1 ? '' : 's'}`;
/** Why a draft cannot be used yet, or undefined. */
export const whyMistakes = (mistakes) =>
  mistakes.length > 0 ? `Correct ${countOf(mistakes.length, 'mistake')} first.` : undefined;

/** itemOf(row): of the service, an item as the checks want it. */
export function drafting({ database, now, access, itemOf }) {
  const nameOf = (id) => (id === null ? null : access.nameOfUser(id));
  const mayChange = (person) => access.mayUse(person.id, UPDATE_FEATURE);
  /** What the library says now, for the checks of a draft. */
  const itemsNow = (source) => {
    const items = store.currentItems(source, ALL_KINDS).map(itemOf);
    return new Map(items.map((item) => [keyOf(item), item]));
  };
  const changed = (row, person, what) => {
    if (row.changed_by === person.id) return new Refusal(409, 'changed', `You ${what}`, stampOf(row));
    return new Refusal(409, 'changed', `${nameOf(row.changed_by) ?? 'SIA'} ${what}`, stampOf(row));
  };
  const stampOf = (row) => ({ changed: { at: row.changed_at, by: nameOf(row.changed_by) ?? 'SIA' } });
  const MEANWHILE = 'changed this in the meantime, so nothing was saved.';

  return {
    mayChange,
    created: (row) => ({ at: row.created_at, by: nameOf(row.created_by) }),
    lastSaved: (row) => ({ at: row.changed_at, by: nameOf(row.changed_by) }),
    /** Again, inside the change: a role that was taken away counts at once (RULE-ACC-10). */
    withRole(person) {
      const role = access.roleWith(person.id, UPDATE_FEATURE);
      if (!role) throw new Refusal(403, 'not_allowed', ONLY_ADMINS);
      return { by: { id: person.id, name: person.name, role }, stamp: { at: timeText(now()), by: person.id } };
    },
    /** changed: [{ kind, code, content }]. fixed: see mistakesOfDraft. */
    mistakes: (source, parts, fixed) =>
      mistakesOfDraft({
        ...{ items: itemsNow(source), changed: parts, fixed, now: now() },
        packs: store.allRevisions(source, 'pack').map(({ code, content }) => ({ code, content: JSON.parse(content) })),
      }),
    /** Somebody else changed the item itself, for example its confirmation (AD-9). */
    refuseOtherItem(row, version, person) {
      if (row.version !== version) throw changed(row, person, MEANWHILE);
    },
    /** draft: its row, or undefined. seen: the version that the page saw, or null. */
    refuseOtherDraft(draft, seen, person) {
      if ((draft?.version ?? null) === seen) return;
      if (draft) throw changed(draft, person, MEANWHILE);
      const text = 'This draft is not there any more. It was put into use or discarded in the meantime.';
      throw new Refusal(409, 'changed', text);
    },
    /**
     * The revision with which a draft begins: what the page names. It never goes back, and a later one only comes from a person
     * who saw both texts. row: of the item.
     */
    beginning(source, row, draft, given) {
      // It began with nothing, also when an import has brought something meanwhile. Putting it into use says so.
      if (given === null && (row.revision === 0 || draft?.begun_from === null)) return null;
      if (row.revision === 0) {
        refuse('RULE-CFG-44', 'This was never in use, so its draft begins with nothing.');
      }
      const revision = given === null ? undefined : pages.findRevision(source, row.id, numberOf(given));
      const earlier = draft?.begun_from ? pages.findRevisionById(source, draft.begun_from).number : 0;
      if (!revision || revision.number < earlier)
        refuse('RULE-CFG-44', 'The draft cannot begin with this revision. Open the page again.');
      return revision;
    },
    /** What is wrong with the date of a confirmation, or undefined. */
    wrongDate(on) {
      const problem = mistakeOfDate(on, now());
      return problem && `The date ${problem}.`;
    },
    /** What is in use is another text than the one that the draft began with. */
    whyNewer(row, begunFrom, what) {
      if (begunFrom === row.revision) return undefined;
      return `The ${what} is ${revisionText(row.revision)} now, which is newer than the one that this draft began with. Look at both before you put it into use.`;
    },
    reasonOf(given) {
      const reason = oneLine(given);
      const problem = reason === '' ? 'is missing' : problemOf(reason, LONGEST_REASON);
      if (problem) refuse('RULE-CFG-45', reason === '' ? 'Enter a reason.' : `The reason ${problem}.`, 'reason');
      return reason;
    },
    /** work(transaction), which can find that everything is saved already. */
    change(work) {
      try {
        database.change(work);
      } catch (error) {
        if (error !== NOTHING_TO_SAVE) throw error;
      }
    },
  };
}
