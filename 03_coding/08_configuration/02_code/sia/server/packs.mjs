// Compliance packs on pages (BR-CFG-18, BR-CFG-19): reading, changing as a draft, putting into use, confirming, and the file.
import { createHash } from 'node:crypto';
import { Refusal } from '../../../../00_foundation/02_code/packages/refusal.mjs';
import { problemOf } from '../../../../00_foundation/02_code/packages/text.mjs';
import { changesOfRules, mistakesAgainst } from './compare.mjs';
import {
  allowed,
  NOTHING_TO_SAVE,
  notThere,
  numberOf,
  OF_PLATFORM,
  OF_PROJECT,
  refuse,
  whyMistakes,
} from './drafts.mjs';
import { hashOf, keyOf, revisionText } from './items.mjs';
import { EMPTY_PACK, hasOtherText, oneLine, packFrom, shownPack, withConfirmation } from './page-content.mjs';
import * as pages from './pages-store.mjs';

const PACK = 'pack';
const REVISION = 'Revision';
const [NEW_RULES, CHANGED_RULES, REMOVED_RULES] = ['New rules', 'Changed rules', 'Removed rules'];
const [CONFIRMED, OFFERED, FILE] = ['Confirmed', 'Offered', 'Certified PDF'];
export const PARTS = 'Changed parts';
/** What belongs to one project stands under "Project setup" in the log of that project. */
export const PAGE_ACTIONS = [
  { names: OF_PLATFORM, area: 'platform' },
  { names: OF_PROJECT, area: 'setup' },
].flatMap(({ names, area }) => [
  { action: names.draft_save, area },
  { action: names.draft_discard, area },
  {
    ...{ action: names.use, area, needsReason: true },
    fields: [REVISION, NEW_RULES, CHANGED_RULES, REMOVED_RULES, CONFIRMED, PARTS],
  },
  { action: names.confirm, area, fields: [REVISION, CONFIRMED] },
  { action: names.offer, area, needsReason: true, fields: [OFFERED] },
  { action: names.file_add, area, fields: [FILE] },
  ...(names === OF_PROJECT ? [names.template_begin, names.template_end].map((action) => ({ action, area })) : []),
]);

const LARGEST_FILE = 10_000_000; // bytes, RULE-CFG-48
const LONGEST_FILE_NAME = 120;
const PDF = Buffer.from('%PDF-');
const NO_FILE_NAME = /[/\\:*?"<>|]/; // a path, or what Windows does not allow in a name
const CONFIRMED_BY = 80;
const WAITS = 'A change is waiting. Put it into use or discard it first, so that it is clear which text is confirmed.';
const EARLIER = 'This is an earlier revision. Only the current one can change.';
const NO_CHANGE = 'Only a platform admin changes a pack for all projects.';
const NO_CHANGE_OF_OWN = 'Only a project admin changes a pack of this project.';
const NO_NEW_OF_OWN = 'Only a project admin adds a pack for this project.';
const NOTHING_NEW = 'Nothing has changed.';
const confirmedText = (confirmed) => (confirmed ? `${confirmed.by}, ${confirmed.on}` : '');
const yesOrNo = (value) => (value ? 'Yes' : 'No');

/**
 * parts: of drafting, which knows whether everything here belongs to the platform or to one project. current(): the lists of the
 * library, for the names of domains, data and regions. projectsWithPacks(): of 01_project, [{ id, title, packs: ids }]. Asked
 * only after the start, and so is ownProject(): what "describe" of 01_project gives for the one to which everything belongs.
 */
export function packs({ database, access, parts, current, projectsWithPacks, ownProject }) {
  const { own, mayChange, whyClosed, created, lastSaved, withRole, change, write } = parts;
  const isOwn = own !== null;
  const notAllowed = isOwn ? NO_CHANGE_OF_OWN : NO_CHANGE;
  const findPack = (source, id) => pages.findItem(source, PACK, id, own);

  const fileOf = (row) => ({
    ...{ name: row.name, bytes: row.bytes, revision: revisionText(row.number) },
    added: created(row),
  });
  /** Titles of the projects that have a pack, of those that this person may see: a function of its id. */
  const usersFor = (person) => {
    // Another project can have another pack with the same id. An archived one still has its packs.
    if (isOwn) {
      const { title, packs: chosen } = ownProject();
      return (id) => (chosen.some((one) => one.id === id) ? [title] : []);
    }
    const seen = access.projectsOf(person.id, 'project.list');
    const projects = projectsWithPacks().filter(({ id }) => seen === 'all' || seen.includes(id));
    return (id) => projects.filter((project) => project.packs.includes(id)).map(({ title }) => title);
  };
  const mayRead = (person, row) => row !== undefined && (row.revision > 0 || mayChange(person));
  const needed = (source, id) => {
    const row = findPack(source, id);
    if (!row) throw notThere();
    return row;
  };
  const contentOf = (source, row) => {
    const revision = row.revision > 0 ? pages.findRevision(source, row.id, row.revision) : undefined;
    return { revision, content: revision && JSON.parse(revision.content) };
  };
  const mistakesIn = (source, id, content) => parts.mistakes(source, [{ kind: PACK, code: id, content }]);
  /** As it would be in use. The confirmation depends on what is in use now. */
  const draftContent = (draft, before) => withConfirmation(JSON.parse(draft.content), before);
  const titleOf = (content) => `the pack ${content.short_name}`;

  /** Everything about the draft that the page needs, and why it cannot be used. */
  const draftOf = (source, row, { content: before }) => {
    const draft = pages.findDraft(source, row.id);
    if (!draft) return { shown: null, why: NOTHING_NEW };
    const content = draftContent(draft, before);
    const begun = draft.begun_from === null ? 0 : pages.findRevisionById(source, draft.begun_from).number;
    const mistakes = mistakesIn(source, row.code, content);
    const isSame = before !== undefined && hashOf(content) === hashOf(before);
    return {
      shown: {
        ...{ version: draft.version, begun_from: begun === 0 ? null : revisionText(begun), saved: lastSaved(draft) },
        ...{ content: shownPack(content), mistakes },
        ends_confirmation: Boolean(before?.confirmed) && hasOtherText(content, before),
      },
      why: parts.whyNewer(row, begun, 'pack') ?? whyMistakes(mistakes) ?? (isSame ? NOTHING_NEW : undefined),
    };
  };
  const choicesNow = () => {
    const { domains, data_types, regions } = current();
    const named = (list) => list.map(({ id, name }) => ({ id, name }));
    return {
      domains: named(domains),
      data_types: named(data_types.filter(({ id }) => id !== 'none')),
      regions: named(regions),
    };
  };

  /** revision: of the contract, or undefined for the current one. source: also a transaction. */
  const answer = (person, id, revision, source = database) => {
    const row = findPack(source, id);
    if (!mayRead(person, row)) throw notThere();
    const now = contentOf(source, row);
    const isEarlier = revision !== undefined && numberOf(revision) !== row.revision;
    const shown = isEarlier ? pages.findRevision(source, row.id, numberOf(revision)) : now.revision;
    if (isEarlier && !shown) throw notThere('This revision does not exist.');
    const content = shown && JSON.parse(shown.content);
    const files = pages.allFiles(source).filter((file) => file.item_id === row.id);
    const file = files.find(({ number }) => !isEarlier || number === shown.number);
    const may = mayChange(person);
    const closed = whyClosed(person, notAllowed);
    const draft = may && !isEarlier ? draftOf(source, row, now) : { shown: null, why: isEarlier ? EARLIER : closed };
    return {
      data: {
        ...{ id, version: row.version, revision: shown ? revisionText(shown.number) : null, only_project: isOwn },
        ...{ offered: row.is_offered === 1, confirmed: content?.confirmed ?? null },
        content: content ? shownPack(content) : null,
        saved: created(shown ?? row),
        ...{ file: file ? fileOf(file) : null, projects: usersFor(person)(id) },
        revisions: pages
          .revisionsOf(source, row.id)
          .map((one) => ({ revision: revisionText(one.number), saved: created(one), has_file: one.file !== null })),
        ...{ choices: choicesNow(), draft: draft.shown },
        // RULE-CFG-01: an import never waits for a project, so the project has to read it here.
        ...(isOwn && content && !isEarlier ? { clashes: mistakesIn(source, id, content) } : {}),
      },
      can: { change: allowed(closed ?? (isEarlier ? EARLIER : undefined)), use: allowed(closed ?? draft.why) },
    };
  };

  /** The next revision of a pack. Gives its number. */
  const addRevision = (transaction, row, content, stamp) => {
    const number = row.revision + 1;
    const text = { content: JSON.stringify(content), hash: hashOf(content) };
    pages.addRevision(transaction, { ...stamp, ...text, org: row.org_id, item: row.id, number });
    pages.changeItem(transaction, { ...stamp, id: row.id, revision: number, offered: row.is_offered });
    return number;
  };
  const onlyInUse = (row) => {
    if (row.revision === 0) refuse('RULE-CFG-45', 'This pack was never in use. Put its draft into use first.');
  };

  return {
    listPacks(person) {
      const may = mayChange(person);
      const files = pages.allFiles(database);
      const usersOf = usersFor(person);
      const rows = pages
        .itemsWithDrafts(database, PACK, own)
        .filter((row) => mayRead(person, row))
        .map((row) => {
          const content = JSON.parse(row.content ?? row.draft);
          const file = files.find(({ item_id: item }) => item === row.id);
          return {
            ...{ id: row.code, short_name: content.short_name, name: content.name },
            revision: row.revision > 0 ? revisionText(row.revision) : null,
            ...{ confirmed: row.revision > 0 ? content.confirmed : null, offered: row.is_offered === 1 },
            ...{ only_project: isOwn, rules: content.rules.length, file: file ? fileOf(file) : null },
            ...{ has_draft: may && row.draft !== null, projects: usersOf(row.code).length },
          };
        });
      const names = new Intl.Collator('en', { numeric: true });
      return {
        data: rows.sort((a, b) => names.compare(a.short_name, b.short_name)),
        can: { add: allowed(whyClosed(person, isOwn ? NO_NEW_OF_OWN : NO_CHANGE)) },
      };
    },

    /** given: { id, short_name }. change: the one of the request key. */
    addPack(person, { id, short_name: given }, change_) {
      return change_((transaction) => {
        const { by, stamp } = withRole(person);
        const shortName = oneLine(given);
        if (problemOf(shortName, 20))
          refuse('RULE-CFG-44', 'Enter a short name with letters or numbers, and up to 20 characters.', 'short_name');
        // A ticked pack is known by its id only, so the platform and a project never have the same one (RULE-CFG-51).
        if (pages.isCodeTaken(transaction, PACK, id, own))
          refuse('RULE-CFG-51', 'This id is not free. Take another one.', 'id');
        const org = parts.org();
        const place = { ...stamp, project: own, kind: PACK, code: id };
        const earlier = pages.reviveItem(transaction, place);
        const item = earlier?.id ?? pages.addNewItem(transaction, { ...place, org });
        const version = (earlier?.draft_version ?? 0) + 1;
        const content = JSON.stringify({
          short_name: shortName,
          ...EMPTY_PACK,
          ...(isOwn && { for_any_project: true }),
        });
        pages.saveDraft(transaction, { ...stamp, org, item, begunFrom: null, content, version });
        write(transaction, by, 'draft_save', { text: `started the pack ${shortName} as a draft` });
        return answer(person, id, undefined, transaction);
      });
    },

    readPack: (person, id, revision) => answer(person, id, revision),

    /** given: { seen, begun_from, content }, as in the contract. Also with mistakes (RULE-CFG-44). */
    savePackDraft(person, id, { seen, begun_from: begun, content: given }) {
      change((transaction) => {
        const { by, stamp } = withRole(person);
        const row = needed(transaction, id);
        const draft = pages.findDraft(transaction, row.id);
        const content = packFrom(given, contentOf(transaction, row).content, isOwn);
        const text = JSON.stringify(content);
        // Only the answer to the first request was lost (S03-4).
        const isMine = draft?.changed_by === person.id && (seen === null || draft.version === seen + 1);
        if (isMine && draft.content === text) throw NOTHING_TO_SAVE;
        parts.refuseOtherDraft(draft, seen, person);
        const revision = parts.beginning(transaction, row, draft, begun);
        pages.saveDraft(transaction, {
          ...{ ...stamp, org: row.org_id, item: row.id, begunFrom: revision?.id ?? null, content: text },
          version: row.draft_version + 1,
        });
        write(transaction, by, 'draft_save', { text: `saved a draft of ${titleOf(content)}` });
      });
      return answer(person, id);
    },

    /** version: of the draft. What was never in use goes with it, and its id is free again. */
    discardPackDraft(person, id, version) {
      let isGone;
      change((transaction) => {
        const { by, stamp } = withRole(person);
        const row = needed(transaction, id);
        const draft = pages.findDraft(transaction, row.id);
        if (!draft) throw notThere('There is no draft of this pack.');
        parts.refuseOtherDraft(draft, version, person);
        isGone = row.revision === 0;
        pages.removeDraft(transaction, row.id);
        if (isGone) pages.removeItem(transaction, { ...stamp, id: row.id });
        const text = `discarded ${isGone ? 'the pack' : 'the draft of the pack'} ${JSON.parse(draft.content).short_name}`;
        write(transaction, by, 'draft_discard', { text: isGone ? `${text}, which was never in use` : text });
      });
      return { data: { id, item_is_gone: isGone } };
    },

    /** given: { version: of the draft, reason } (RULE-CFG-45). */
    usePack(person, id, { version, reason: given }, change_) {
      return change_((transaction) => {
        const { by, stamp } = withRole(person);
        const row = needed(transaction, id);
        const draft = pages.findDraft(transaction, row.id);
        parts.refuseOtherDraft(draft, version, person);
        const { content: before } = contentOf(transaction, row);
        const reason = parts.reasonOf(given);
        const { shown, why } = draftOf(transaction, row, { content: before });
        if (shown.begun_from !== (before ? revisionText(row.revision) : null))
          throw new Refusal(409, 'newer_revision', why);
        if (why) refuse('RULE-CFG-45', why);
        const content = draftContent(draft, before);
        const number = addRevision(transaction, row, content, stamp);
        pages.removeDraft(transaction, row.id);
        write(transaction, by, 'use', {
          ...{ reason, text: `put ${titleOf(content)} ${revisionText(number)} into use` },
          changed: changesOf(before, content, [row.revision, number]),
        });
        return answer(person, id, undefined, transaction);
      });
    },

    /** given: { version: of the pack, by: a position, on }. The text is the current one (RULE-CFG-46). */
    confirmPack(person, id, { version, by: given, on }, change_) {
      return change_((transaction) => {
        const { by, stamp } = withRole(person);
        const row = needed(transaction, id);
        parts.refuseOtherItem(row, version, person);
        onlyInUse(row);
        if (pages.findDraft(transaction, row.id)) refuse('RULE-CFG-46', WAITS);
        const position = oneLine(given);
        if (problemOf(position, CONFIRMED_BY))
          refuse('RULE-CFG-46', 'Enter the position of the expert, not a name.', 'by');
        const { content: before } = contentOf(transaction, row);
        const content = { ...before, confirmed: { by: position, on } };
        if (hashOf(content) === hashOf(before)) refuse('RULE-CFG-46', 'This confirmation is recorded already.', 'on');
        const wrong = parts.wrongDate(on) ?? dateBeforeOther(transaction, row, before, content);
        if (wrong) refuse('RULE-CFG-46', wrong, 'on');
        const number = addRevision(transaction, row, content, stamp);
        write(transaction, by, 'confirm', {
          text: `recorded a confirmation of ${titleOf(content)} ${revisionText(number)}`,
          changed: [
            { field: REVISION, before: revisionText(row.revision), after: revisionText(number) },
            { field: CONFIRMED, before: confirmedText(before.confirmed), after: confirmedText(content.confirmed) },
          ],
        });
        return answer(person, id, undefined, transaction);
      });
    },

    /** given: { version: of the pack, offered, reason }. No new revision, as with an import. */
    setPackOffered(person, id, { version, offered, reason: given }) {
      change((transaction) => {
        const { by, stamp } = withRole(person);
        const row = needed(transaction, id);
        const isSame = (row.is_offered === 1) === offered;
        if (isSame && row.version === version + 1 && row.changed_by === person.id) throw NOTHING_TO_SAVE; // S03-4
        parts.refuseOtherItem(row, version, person);
        onlyInUse(row);
        const reason = parts.reasonOf(given);
        if (isSame) refuse('RULE-CFG-16', `This pack is ${offered ? 'offered' : 'not offered any more'} already.`);
        pages.changeItem(transaction, { ...stamp, id: row.id, revision: row.revision, offered: Number(offered) });
        const name = contentOf(transaction, row).content.short_name;
        write(transaction, by, 'offer', {
          ...{ reason, text: `${offered ? 'offers the pack' : 'no longer offers the pack'} ${name}` },
          changed: [{ field: OFFERED, before: yesOrNo(!offered), after: yesOrNo(offered) }],
        });
      });
      return answer(person, id);
    },

    /** given: { version: of the pack, name, content: base64 }. SIA never opens it, so it cannot say what is in it (RULE-CFG-48). */
    attachPdf(person, id, { version, name: given, content: base64 }, change_) {
      const content = Buffer.from(base64, 'base64');
      return change_((transaction) => {
        const { by, stamp } = withRole(person);
        const row = needed(transaction, id);
        parts.refuseOtherItem(row, version, person);
        onlyInUse(row);
        const wrong = (text, field = 'content') => refuse('RULE-CFG-48', text, field);
        const name = oneLine(given);
        if (problemOf(name, LONGEST_FILE_NAME) || NO_FILE_NAME.test(name) || !/[^.\s]\.pdf$/i.test(name))
          wrong('The name of the file has to end with .pdf, without a path and with at most 120 characters.', 'name');
        if (content.length > LARGEST_FILE) wrong('The file is larger than 10 MB.');
        if (content.toString('base64') !== base64) wrong('The file did not arrive completely. Choose it again.');
        if (!content.subarray(0, PDF.length).equals(PDF)) wrong('This file is no PDF.');
        const { revision } = contentOf(transaction, row);
        if (pages.findFile(transaction, revision.id))
          wrong(
            `${revisionText(row.revision)} has its file already, and it stays. A new revision can have another one.`,
          );
        const hash = createHash('sha256').update(content).digest('hex');
        pages.addFile(transaction, { ...stamp, org: row.org_id, revision: revision.id, name, content, hash });
        pages.changeItem(transaction, { ...stamp, id: row.id, revision: row.revision, offered: row.is_offered });
        const title = titleOf(JSON.parse(revision.content));
        write(transaction, by, 'file_add', {
          text: `added a certified PDF to ${title} ${revisionText(row.revision)}`,
          changed: [{ field: FILE, before: '', after: `${name}, ${content.length.toLocaleString('en-US')} bytes` }],
        });
        return answer(person, id, undefined, transaction);
      });
    },

    readPdf(person, id, revision) {
      const row = findPack(database, id);
      const found = mayRead(person, row) && pages.findRevision(database, row.id, numberOf(revision));
      const file = found && pages.findFile(database, found.id);
      if (!file) throw notThere('This revision has no file.');
      return {
        data: {
          file: fileOf({ ...file, number: found.number }),
          content: Buffer.from(file.content).toString('base64'),
        },
      };
    },
  };

  /** RULE-CFG-05: an expert confirmed other rules later than on this date, so the date cannot belong to this text. */
  function dateBeforeOther(source, row, before, content) {
    const item = { kind: PACK, code: row.code };
    const known = pages.revisionsOf(source, row.id).map(({ number }) => ({
      code: row.code,
      content: JSON.parse(pages.findRevision(source, row.id, number).content),
    }));
    const of = (one) => ({ items: new Map([[keyOf(item), { ...item, content: one }]]) });
    const wrong = mistakesAgainst(of(before), of(content), known);
    return wrong.length > 0
      ? 'An expert confirmed another text on this day or later. This text needs a later date.'
      : undefined;
  }
}

/** For the entry: both revisions, and the ids of the rules. before: undefined for a pack that was never in use. */
function changesOf(before, after, [from, to]) {
  const earlier = before ?? { rules: [], confirmed: null };
  const { added, changed, removed } = changesOfRules({ item: { content: after }, before: { content: earlier } });
  return [
    { field: REVISION, before: from === 0 ? '' : revisionText(from), after: revisionText(to) },
    { field: NEW_RULES, before: '', after: added.join(', ') },
    { field: CHANGED_RULES, before: '', after: changed.join(', ') },
    { field: REMOVED_RULES, before: removed.join(', '), after: '' },
    { field: CONFIRMED, before: confirmedText(earlier.confirmed), after: confirmedText(after.confirmed) },
  ].filter((one) => one.before !== one.after);
}
