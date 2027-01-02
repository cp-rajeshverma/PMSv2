// Saving the chunks of documents, and their status (BR-RUN-01, BR-RUN-05). The stages call it: they own the lists of
// chunks and the prompts, this module owns the rules for saving (ADR-007).
import { createHash } from 'node:crypto';
import { timeText } from '../../../../00_foundation/02_code/packages/database.mjs';
import { Refusal } from '../../../../00_foundation/02_code/packages/refusal.mjs';
import { problemOf, withoutHidden } from '../../../../00_foundation/02_code/packages/text.mjs';
import { runCode, runNumber } from './codes.mjs';
import { partsOf } from './configuration.mjs';
import contract from './contract.json' with { type: 'json' };
import * as documentStore from './document-store.mjs';
import { revisionText } from './documents.mjs';
import { CAME_BACK, keepList, lookAtList, writeList } from './outline.mjs';
import * as store from './store.mjs';

const { document: DOCUMENT, chunk: CHUNK } = contract.operations.compareChunk.path.properties;
const LAST_STAGE = 8; // as in the contract
const LONGEST_TITLE = 200; // so that every sentence of the activity log has room for it
const LONGEST_REASON = 1000; // as in the activity log
const MARK = /^[0-9a-f]{64}$/;

const STATUS = 'Status';
const REVISION = 'Revision';
const STATUS_NAMES = {
  ...{ not_started: 'Not started', draft: 'Draft', in_review: 'In review', validated: 'Validated' },
  ...{ rework: 'Rework', needs_regeneration: 'Needs regeneration' },
};
/** What each button of the save pair does. RULE-ACT-22: a single save is never shown in RAM. */
const SAVES = { update: 'chunk_save', revision: 'chunk_save_revision' };
const went = (name, before, after) => `${name} went from ${STATUS_NAMES[before]} to ${STATUS_NAMES[after]}`;
/**
 * What a status can follow, and what its entry says. "Draft" is missing, because it comes only with a text. A chunk
 * without a text has no other status. RULE-ACT-19: validating and sending back are reviews, not also a change of status.
 */
const STATUSES = {
  in_review: {
    ...{ action: 'chunk_send_for_review', ramType: 'status_change', from: ['draft'] },
    text: (name) => `sent ${name} for review`,
    ramText: went,
  },
  validated: {
    ...{ action: 'chunk_validate', ramType: 'review', from: ['draft', 'in_review'] },
    text: (name) => `validated ${name}`,
    ramText: (name) => `${name} was validated`,
  },
  rework: {
    ...{ action: 'chunk_send_back', ramType: 'review', from: ['in_review', 'validated'], needsReason: true },
    text: (name) => `sent ${name} back`,
    ramText: (name) => `${name} was sent back`,
  },
  needs_regeneration: {
    ...{ action: 'chunk_needs_regeneration', ramType: 'status_change', needsReason: true, isSetBySia: true },
    from: ['draft', 'in_review', 'validated', 'rework'],
    text: (name) => `set ${name} to Needs regeneration`,
    ramText: went,
  },
};
export const SAVE_ACTIONS = [
  ...Object.values(SAVES).map((action) => ({ action, area: 'stage', fields: [STATUS, REVISION] })),
  ...Object.values(STATUSES).map(({ action, ramType, needsReason = false }) => ({
    ...{ action, area: 'stage', ramType, fields: [STATUS], needsReason },
  })),
];

/** What a page has seen when it saw no document: the first save makes it with these. */
const NEW = { revision: revisionText(1), version: 1 };

/** Ends a change that was made before, so nothing is written twice, also nothing of the stage. saved: the answer. */
class SavedAlready extends Error {
  constructor(saved) {
    super('This was saved already. A stage saves inside "change" of the run service, which gives the saved state');
    this.saved = saved;
  }
}

/** Lines as SIA keeps them. Everything else stays: in a document, spaces at the start or end of a line have a meaning. */
const cleanText = (text) =>
  text
    .replace(/\r\n?|[\v\f\u0085\u2028\u2029]/g, '\n')
    .split('\t')
    .map(withoutHidden)
    .join('\t');

/** RULE-RUN-21: the same for two texts that differ only in spaces and line breaks. */
const sameMark = (text) => createHash('sha256').update(text.replace(/\s+/g, ' ').trim().normalize('NFC')).digest('hex');

const wrongInput = (field, text) => new Refusal(400, 'wrong_input', text, { fields: { [field]: text } });

function readText(given) {
  const text = cleanText(given);
  if (!text.trim()) throw wrongInput('text', 'There is no text to save.');
  return text;
}

function readReason(given, isNeeded) {
  const reason = cleanText(given).trim();
  if (isNeeded && !reason) throw wrongInput('reason', 'Say what has to change.');
  if ([...reason].length > LONGEST_REASON)
    throw wrongInput('reason', `This has more than ${LONGEST_REASON} characters.`);
  return reason;
}

const wrongPart = (code, part) => new Error(`The definition of the document ${code} has a wrong part: ${part}`);
const isLine = (text) => typeof text === 'string' && !problemOf(text, LONGEST_TITLE);

/** The list of a stage. It is written by us and not by a person, so something wrong is a mistake in the code. */
function checkDefinition(code, { type, title, stage, position, chunks } = {}) {
  const refuse = (part) => {
    throw wrongPart(code, part);
  };
  if (!new RegExp(DOCUMENT.pattern).test(code)) refuse('code');
  if (!isLine(type)) refuse('type');
  if (!isLine(title)) refuse('title');
  if (!Number.isInteger(stage) || stage < 0 || stage > LAST_STAGE) refuse('stage');
  if (!Number.isSafeInteger(position) || position < 1) refuse('position');
  checkChunks(code, chunks);
}

/** chunks: [{ code, title }]. */
function checkChunks(code, chunks) {
  const refuse = (part) => {
    throw wrongPart(code, part);
  };
  if (!Array.isArray(chunks) || chunks.length === 0) refuse('chunks');
  for (const chunk of chunks) {
    if (!new RegExp(CHUNK.pattern).test(chunk.code)) refuse('code of a chunk');
    if (!isLine(chunk.title)) refuse('title of a chunk');
  }
  if (new Set(chunks.map((chunk) => chunk.code)).size < chunks.length) refuse('two chunks with the same code');
}

const nameOfChunk = (row) => `${row.document_title} chunk ${row.code}`;
/** Validated. A text also belongs to every later revision until another one takes its place, so it is locked there too. */
const isLocked = (row) => row.is_locked === 1;
const stateOf = (row) => ({
  ...{ revision: revisionText(row.revision), version: row.version, status: row.status },
  ...{ reason: row.status_reason, text: row.text, locked: isLocked(row) },
  built_with: row.built_with === null ? null : JSON.parse(row.built_with),
  ...{ saved_at: row.saved_at, saved_by: row.saved_by },
  text_revision: row.text_revision === null ? null : revisionText(row.text_revision),
});

/**
 * Whether this person made this save before, as the last change of the chunk, and only the answer was lost (S03-4).
 * A colleague can have started another revision with another chunk since, so only the one of this text counts.
 */
function isLastSave(row, { text, as, seen, builtWith }, person) {
  const { revision, version } = seen ?? NEW;
  return (
    row.version === version + 1 &&
    row.changed_by === person.id &&
    row.status === 'draft' && // otherwise the last change was a status
    row.text === text &&
    row.built_with === builtWith &&
    (as === 'update' || seen === null || revisionText(row.text_revision - 1) === revision)
  );
}

/** Writes what was checked. Gives the number of the revision that holds it. */
function writeText(transaction, row, { text, builtWith, startsNext }, stamp) {
  const revision = startsNext ? row.revision + 1 : row.revision;
  if (startsNext) documentStore.startRevision(transaction, { ...stamp, document: row.document_id, revision });
  const content = { ...stamp, text, sameMark: sameMark(text), builtWith };
  if (row.text_revision === revision) documentStore.updateText(transaction, { ...content, id: row.text_id });
  else documentStore.addText(transaction, { ...content, chunk: row.id, revision });
  return revision;
}

const notThere = () => new Refusal(404, 'not_found', 'This chunk does not exist, or you cannot open it.');

/** files: of document-files.mjs. */
export function saving({ database, now, activity, access, projects, files }) {
  /** The changes in which a person has saved a chunk or set a status. */
  const used = new WeakSet();

  /** AD-9: who was faster, and when. seen: what the page saw, or null when it saw no document. */
  const conflict = (row, seen, person) => {
    const [at, by, did] = !seen
      ? [row.document_created_at, row.document_created_by, 'saved this document for the first time']
      : row.version !== seen.version
        ? [row.changed_at, row.changed_by, 'changed this chunk']
        : [row.document_changed_at, row.document_changed_by, `started ${revisionText(row.revision)} of this document`];
    const name = by === null ? 'SIA' : access.nameOfUser(by);
    const who = person && by === person.id ? 'You' : name;
    return new Refusal(409, 'changed', `${who} ${did} in the meantime, so nothing was done.`, {
      changed: { at, by: name },
    });
  };

  /**
   * Mistakes in the code of a stage. A repeat takes back the whole change, so a second chunk in it would be lost, and the
   * page would not know. What SIA sets by itself was done together with the first save, so it does not count.
   */
  const checkStage = (transaction, person, shown) => {
    if (shown === undefined) throw new Error('A stage names the run that its page shows');
    if (person === null) return;
    if (used.has(transaction)) throw new Error('A person saves only one chunk in each change');
    used.add(transaction);
  };

  /**
   * RULE-RUN-07: { id, number, run: its code, project: { id, org_id, code } } of the active run, or a refusal. seen: the
   * run that the page shows. Without it any active run is good. Inside a change it sees what the change sees.
   */
  const requireActive = (code, seen) => {
    const project = projects.requireApproved(code); // first, so an archived project refuses in any case (BR-PRJ-11)
    const active = store.activeRun(database, project.id);
    const run = active && runCode(active.number);
    if (seen !== undefined && seen !== run)
      throw new Refusal(422, 'RULE-RUN-07', `${seen} is not the active run, so nothing was saved.`);
    if (!active) {
      const why = 'No run is active, so nothing can be saved. A project admin can activate one.';
      throw new Refusal(422, 'RULE-RUN-07', why);
    }
    return { id: active.id, number: active.number, run, project };
  };

  /** The marks that a stage handed back, as they are stored (RULE-RUN-12). */
  const readMarks = (code, given) => {
    const known = partsOf(projects.snapshot(code)).map(({ part }) => part);
    const marks = Object.entries(given ?? {}).sort(([a], [b]) => (a < b ? -1 : 1));
    // A prompt of last week can miss a part that came with an update since.
    if (marks.length === 0 || !marks.every(([part, mark]) => known.includes(part) && MARK.test(mark)))
      throw wrongInput('built_with', 'It is not known which configuration this text was built with.');
    return JSON.stringify(Object.fromEntries(marks));
  };

  /** list: the chunks that it begins with when the list can change, or undefined. */
  const addDocument = (transaction, run, code, given, list, stamp) => {
    const definition = list ? { ...given, chunks: list } : given;
    checkDefinition(code, definition);
    const { type, title, stage, position, chunks } = definition;
    const values = { ...stamp, run: run.id, code, type, title, stage, position };
    const document = documentStore.addDocument(transaction, values);
    for (const [index, chunk] of chunks.entries())
      documentStore.addChunk(transaction, {
        ...stamp,
        ...{ document, code: chunk.code, title: chunk.title, position: index + 1 },
      });
    if (list) keepList(transaction, { ...stamp, document, revision: 1, chunks });
  };

  /** What another list does to a document that is there, see outline.mjs. document: { id, code }. */
  const lookAt = (source, { id, code }, chunks) => {
    checkChunks(code, chunks);
    if (!documentStore.hasOutline(source, id)) throw new Error(`The document ${code} has a fixed list of chunks`);
    return lookAtList(source, id, chunks);
  };

  /** Everything that a change of a chunk has in common. changed: what the entry shows. */
  const finish = (transaction, { run, row, person, status, reason, stamp, entry, changed = [] }) => {
    documentStore.setChunk(transaction, { ...stamp, id: row.id, status, reason });
    documentStore.countChange(transaction, run.id);
    const isOther = status !== row.status;
    activity.write(transaction, {
      ...{ person, reason, stage: row.stage, run: run.number },
      project: { id: run.project.id, code: run.project.code },
      item: { kind: 'document', code: row.document_code },
      changed: [
        ...(isOther ? [{ field: STATUS, before: STATUS_NAMES[row.status], after: STATUS_NAMES[status] }] : []),
        ...changed,
      ],
      ...entry,
    });
  };

  /**
   * A chunk that came back has the text of then, so it needs regeneration. One that needed it already keeps its first reason. look:
   * of lookAt.
   */
  const markReturned = (transaction, { run, document, look, at }) => {
    for (const { chunk } of look.changes.filter(({ change }) => change === 'comes_back')) {
      const row = documentStore.findChunk(transaction, { run: run.id, document, chunk });
      if (row.status === 'needs_regeneration') continue;
      const kind = STATUSES.needs_regeneration;
      finish(transaction, {
        ...{ run, row, person: null, status: 'needs_regeneration', reason: CAME_BACK, stamp: { at, by: null } },
        entry: entryOf(kind, row, 'needs_regeneration'),
      });
    }
  };
  /** ending: the last words of both sentences, { text, ramText }, or undefined. */
  const entryOf = (kind, row, status, ending) => {
    const name = nameOfChunk(row);
    const said = [kind.text(name), ending?.text].filter(Boolean).join(' ');
    const ramSaid = [kind.ramText(name, row.status, status), ending?.ramText].filter(Boolean).join(' ');
    return {
      ...{ action: kind.action, text: said, ramText: ramSaid },
      ramItem: { kind: 'document', code: row.document_code },
    };
  };

  /** Only with one of these statuses something can be done with a chunk. */
  const refuseStatus = (row, from) => {
    if (row.status === 'not_started') throw new Refusal(422, 'wrong_status', 'This chunk has no text yet.');
    if (from.includes(row.status)) return;
    const why = `This is not possible for a chunk with the status "${STATUS_NAMES[row.status]}".`;
    throw new Refusal(422, 'wrong_status', why);
  };

  /** Of a page that reads, so in every state. */
  const runWith = (code, run) => {
    const found = store.findRun(database, projects.findProject(code).id, runNumber(run));
    if (!found) throw new Refusal(404, 'not_found', 'This run does not exist, or you cannot open it.');
    return found;
  };

  return {
    requireActive,

    /**
     * The change of a stage in which it saves chunks or sets a status, together with something of its own. Gives what the
     * work gives. When saveChunk or setStatus finds that this person did the same before and only the answer was lost,
     * nothing of the work is written, and the result is the saved state. So the work gives that state too. A person saves
     * only one chunk in each change. SIA can mark others in it with needs_regeneration.
     */
    change(work) {
      try {
        return database.change(work);
      } catch (error) {
        if (error instanceof SavedAlready) return error.saved;
        throw error;
      }
    },

    // The next three only read. The check of the route has found the project, and whether this person may read it.

    /** RULE-RUN-12: what a stage keeps with a prompt that it makes now, and hands back with the text: { profile, packs }. */
    configurationMarks: (code) =>
      Object.fromEntries(partsOf(projects.snapshot(code)).map(({ part, mark }) => [part, mark])),

    /**
     * How far the chunks of a document are, without their texts (S07-3): [{ chunk, revision: of the document, version, status,
     * reason }], or an empty list when the run does not have the document yet. Only one that is "not_started" has no text.
     */
    chunkStates: (code, run, document) =>
      documentStore.chunkStates(database, runWith(code, run).id, document).map((row) => ({
        ...{ chunk: row.code, revision: revisionText(row.revision), version: row.version },
        ...{ status: row.status, reason: row.status_reason },
      })),

    /**
     * For the page of a stage: { revision, version, status, reason, text, locked: whether the next save starts another
     * revision, built_with: the marks that the text was saved with }, also of an inactive run. text, built_with: null when
     * there is none yet. Null when the run does not have the document yet. The page hands revision and version back as "seen". More
     * about the text, and null without one: saved_at, saved_by: an id, text_revision: in which it was saved.
     */
    readChunk(code, run, document, chunk) {
      const found = runWith(code, run);
      const row = documentStore.findChunk(database, { run: found.id, document, chunk });
      if (row) return stateOf(row);
      if (documentStore.hasDocument(database, found.id, document)) throw notThere();
      return null;
    },

    /**
     * Ends the change when this person made exactly this save before, as the last one, and only the answer was lost (S03-4). For a stage
     * that checks a text against something that can change meanwhile: first it asks this. given: as for saveChunk.
     */
    endRepeat(transaction, person, code, { run: shown, document, chunk, text, as, seen, built_with }) {
      const { id } = requireActive(code, shown);
      const row = documentStore.findChunk(transaction, { run: id, document, chunk });
      const save = { text: readText(text), as, seen, builtWith: readMarks(code, built_with) };
      if (row && isLastSave(row, save, person)) throw new SavedAlready(stateOf(row));
    },

    /**
     * Saves the text of one chunk, inside "change", and gives its new state as readChunk does. person: { id, name, role:
     * the one that allows it, which the stage has looked up in the same change }. given: { run: the one that the page
     * shows, document, chunk: codes, text, as: update or revision, seen: { revision, version } or null when there was no
     * document, built_with: of configurationMarks, definition: for the first save of a document { type, title, stage,
     * position, chunks: [{ code, title }] }, chunks: only for a document whose list can change, in every save that decides it: the
     * list [{ code, title }] that the document has from this save on (RULE-DIS-26). When it differs and something is validated,
     * the save starts the next revision, whichever button was used }.
     */
    saveChunk(
      transaction,
      person,
      code,
      { run: shown, document, chunk, text: given, as, seen, built_with, definition, chunks },
    ) {
      if (!Object.hasOwn(SAVES, as)) throw new Error(`A chunk cannot be saved as "${as}"`);
      if (seen === undefined) throw new Error('A save says what the page saw, or null when there was no document');
      checkStage(transaction, person, shown);
      const run = requireActive(code, shown);
      if (chunks && !chunks.some((one) => one.code === chunk))
        throw new Error(`The list of ${document} is wrong: the saved chunk is not in it`);
      const text = readText(given);
      const builtWith = readMarks(code, built_with);
      const stamp = { org: run.project.org_id, at: timeText(now()), by: person.id };
      const place = { run: run.id, document, chunk };
      const isNew = seen === null && !documentStore.hasDocument(transaction, run.id, document);
      if (isNew) addDocument(transaction, run, document, definition, chunks, stamp);
      const row = documentStore.findChunk(transaction, place);
      if (!row) throw notThere();

      if (isLastSave(row, { text, as, seen, builtWith }, person)) throw new SavedAlready(stateOf(row));
      const from = seen ?? NEW;
      if ((seen === null && !isNew) || row.version !== from.version || revisionText(row.revision) !== from.revision)
        throw conflict(row, seen, person);

      const look = !isNew && chunks ? lookAt(transaction, { id: row.document_id, code: document }, chunks) : undefined;
      // A new document starts with r0.1, whichever button was used.
      const startsNext = !isNew && (as === 'revision' || isLocked(row) || look?.startsRevision === true);
      const revision = writeText(transaction, row, { text, builtWith, startsNext }, stamp);
      if (look?.isOther) writeList(transaction, { ...stamp, document: row.document_id, revision, chunks, look });
      files.saved(transaction, { document: row.document_id, revision, at: stamp.at });
      const [before, after] = [revisionText(row.revision), revisionText(revision)];
      const where = startsNext ? `as the new revision ${after}` : `in ${after}`;
      finish(transaction, {
        ...{ run, row, person, status: 'draft', reason: '', stamp },
        entry: { action: SAVES[as], text: `saved ${nameOfChunk(row)} ${where}` },
        changed: startsNext ? [{ field: REVISION, before, after }] : [],
      });
      if (look) markReturned(transaction, { run, document, look, at: stamp.at });
      return stateOf(documentStore.findChunk(transaction, place));
    },

    /**
     * For a page, before a save: what another list of chunks would do to a document, { changes: [{ chunk, change: new, comes_back or
     * leaves, hasText }], startsRevision }. Without the document everything is new.
     */
    chunksAfter(code, run, document, chunks) {
      const found = documentStore.findDocument(database, runWith(code, run).id, document);
      if (!found)
        return {
          changes: chunks.map((one) => ({ chunk: one.code, change: 'new', hasText: false })),
          startsRevision: false,
        };
      const { changes, startsRevision } = lookAt(database, { id: found.id, code: document }, chunks);
      return { changes, startsRevision };
    },

    /**
     * The same as "chunks" of saveChunk, for a document whose list another one decides: in the change in which that one is saved.
     * Nothing happens when the run does not have the document yet, or has this list. SIA does it, and the entry of the save says
     * why. given: { run: the one that the page shows, document: its code, chunks }.
     */
    setChunks(transaction, code, { run: shown, document, chunks }) {
      if (shown === undefined) throw new Error('A stage names the run that its page shows');
      const run = requireActive(code, shown);
      const found = documentStore.findDocument(transaction, run.id, document);
      if (!found) return;
      const look = lookAt(transaction, { id: found.id, code: document }, chunks);
      if (!look.isOther) return;
      const stamp = { org: run.project.org_id, at: timeText(now()), by: null };
      const revision = found.revision + (look.startsRevision ? 1 : 0);
      if (look.startsRevision) documentStore.startRevision(transaction, { ...stamp, document: found.id, revision });
      writeList(transaction, { ...stamp, document: found.id, revision, chunks, look });
      documentStore.countChange(transaction, run.id);
      files.saved(transaction, { document: found.id, revision, at: stamp.at });
      markReturned(transaction, { run, document, look, at: stamp.at });
    },

    /**
     * For a decision about a chunk that leaves its status as it is, inside a change. Gives the chunk as readChunk does, with the type,
     * title and stage of its document, and run: { id, number, run, project }. Or refuses as setStatus does. person: as for
     * saveChunk. given: { run: the one that the page shows, document, chunk: codes, version: of the chunk that the page saw,
     * from: the statuses in which it is possible }.
     */
    requireChunk(transaction, person, code, { run: shown, document, chunk, version, from }) {
      if (shown === undefined) throw new Error('A stage names the run that its page shows');
      const run = requireActive(code, shown);
      const row = documentStore.findChunk(transaction, { run: run.id, document, chunk });
      if (!row) throw notThere();
      if (row.version !== version) throw conflict(row, { version }, person);
      refuseStatus(row, from);
      return { ...stateOf(row), type: row.document_type, title: row.document_title, stage: row.stage, run };
    },

    /**
     * Sets the status of a chunk that has a text, inside "change", and gives its new state as readChunk does. person: as
     * for saveChunk, and null for needs_regeneration, which SIA sets by itself. given: { run: the one that the page shows,
     * document, chunk: codes, status: in_review, validated, rework or needs_regeneration, reason: needed for the last two,
     * version: of the chunk that the page saw, ending: the last words of the two sentences about it, for example
     * { text: 'as product owner', ramText: 'by the product owner' }, or left out }.
     */
    setStatus(transaction, person, code, { run: shown, document, chunk, status, reason: given = '', version, ending }) {
      const kind = Object.hasOwn(STATUSES, status) ? STATUSES[status] : undefined;
      if (!kind) throw new Error(`The status "${status}" cannot be set`);
      const { isSetBySia = false, needsReason = false } = kind;
      if ((person === null) !== isSetBySia) throw new Error(`The status "${status}" is set by the wrong side`);
      checkStage(transaction, person, shown);
      const run = requireActive(code, shown);
      const reason = readReason(given, needsReason);
      const place = { run: run.id, document, chunk };
      const row = documentStore.findChunk(transaction, place);
      if (!row) throw notThere();

      const isLastChange = row.version === version + 1 && person !== null && row.changed_by === person.id;
      if (isLastChange && row.status === status && row.status_reason === reason) throw new SavedAlready(stateOf(row));
      if (row.version !== version) throw conflict(row, { version }, person);
      refuseStatus(row, kind.from);

      const stamp = { at: timeText(now()), by: person?.id ?? null };
      // What was validated is exactly this text. The next save starts another revision (GEN-06).
      if (status === 'validated') documentStore.lockText(transaction, row.text_id);
      finish(transaction, {
        ...{ run, row, person, status, reason, stamp },
        entry: entryOf(kind, row, status, ending),
      });
      return stateOf(documentStore.findChunk(transaction, place));
    },
  };
}
