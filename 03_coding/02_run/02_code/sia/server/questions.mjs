// The open questions of the documents of a run (ADR-012, BR-VIS-10). A stage raises them when it saves a chunk. Changing
// and answering one is the same in every stage.
import { timeText } from '../../../../00_foundation/02_code/packages/database.mjs';
import { Refusal } from '../../../../00_foundation/02_code/packages/refusal.mjs';
import { cleanLine, cleanText, problemOf } from '../../../../00_foundation/02_code/packages/text.mjs';
import { questionCode, questionNumber } from './codes.mjs';
import { countChange, findDocument } from './document-store.mjs';
import { QUESTION_FEATURE } from './features.mjs';
import schema from './open-questions.schema.json' with { type: 'json' };
import * as store from './question-store.mjs';
import { findRun } from './store.mjs';
import { runOf } from './switch.mjs';

const RAISE = 'question_raise';
const UPDATE = 'question_update';
const ANSWER = 'question_answer';
const [OWNER, BLOCKS, STATE] = ['Owner', 'Blocks', 'State'];
const STATE_NAMES = { open: 'Open', answered: 'Answered' };
export const QUESTION_ACTIONS = [
  { action: RAISE, area: 'stage' },
  { action: UPDATE, area: 'stage', fields: [OWNER, BLOCKS, STATE] },
  // Only this one is for RAM: a single save is never shown there (RULE-ACT-22).
  { action: ANSWER, area: 'stage', ramType: 'status_change', fields: [OWNER, BLOCKS, STATE] },
];

// The same limits as in the contract. Cleaning can make a text longer than what the contract has counted.
const LONGEST_TEXT = 500;
const LONGEST_ANSWER = 1000;
const LONGEST_BLOCKS = 200;
const LONGEST_OWNER = 80;
const ONLY_READS =
  'Sponsor, product owner, business analyst, team member and project admin can change a question. Ask a project admin if you need to.';

/** Ends a change that was made already, so nothing is written a second time. */
const NOTHING_TO_DO = new Error('This question is changed already');

const wrongInput = (fields) => {
  throw new Refusal(400, 'wrong_input', 'Some fields are not filled in correctly.', { fields });
};
const isTooLong = (text, longest) => [...text].length > longest;

/** What a page sent, as it is saved. */
function readChange({ owner, answer, blocks, state }) {
  const read = { owner: cleanLine(owner), answer: cleanText(answer), blocks: cleanLine(blocks), state };
  const wrong = {};
  for (const [name, longest] of Object.entries({ owner: LONGEST_OWNER, blocks: LONGEST_BLOCKS })) {
    const problem = read[name] && problemOf(read[name], longest);
    if (problem) wrong[name] = `This ${problem}.`;
  }
  if (isTooLong(read.answer, LONGEST_ANSWER)) wrong.answer = 'Write an answer of up to 1,000 characters.';
  if (Object.keys(wrong).length > 0) wrongInput(wrong);
  return read;
}

/** What a stage raises. A person has decided to keep it. The fields are named as in the contract of a stage. */
function readRaised(given) {
  const read = given.map(({ section, text, answer }) => ({
    ...{ section, text: cleanLine(cleanText(text).replaceAll('\n', ' ')), answer: cleanText(answer) },
  }));
  const wrong = {};
  read.forEach(({ text, answer }, index) => {
    if (text === '' || isTooLong(text, LONGEST_TEXT))
      wrong[`open_questions.${index}.question`] = 'This question cannot be read.';
    if (isTooLong(answer, LONGEST_ANSWER))
      wrong[`open_questions.${index}.answer`] = 'Write an answer of up to 1,000 characters.';
  });
  if (Object.keys(wrong).length > 0) wrongInput(wrong);
  return read;
}

/** "Vision" is "vision" in the middle of a sentence, and "BRD" stays as it is. */
const inSentence = (title) => title.replace(/^\p{Lu}(?=\p{Ll})/u, (letter) => letter.toLowerCase());

/** requireActive: of save.mjs. placeOf: of read.mjs. files: of document-files.mjs. */
export function questioning({ database, now, activity, access, projects, requireActive, placeOf, files }) {
  /** As in the contract. row: of the store. */
  const shown = (row) => ({
    ...{ question: questionCode(row.number), document: row.document_code, chunk: row.chunk, section: row.section },
    ...{ text: row.text, answer: row.answer, blocks: row.blocks, owner: row.owner, state: row.state },
    ...{ raised_at: row.created_at, raised_by: access.nameOfUser(row.created_by), changed_at: row.changed_at },
    version: row.version,
  });

  const canOf = (person, code, run) => {
    const { why, project_id, org_id } = placeOf(code, run);
    const mayChange = access.mayUse(person.id, QUESTION_FEATURE, { id: project_id, org_id });
    // Whoever only reads needs another role first, in whichever state the run is.
    const reason = mayChange ? why : ONLY_READS;
    return { update: reason === undefined ? { ok: true } : { ok: false, why: reason } };
  };

  const write = (transaction, { run, row, person, ...entry }) =>
    activity.write(transaction, {
      ...{ person, stage: row.stage, run: run.number, project: { id: run.project.id, code: run.project.code } },
      ...{ item: { kind: 'document', code: row.document_code }, ...entry },
    });

  /** Whether this person made this change before, as the last one, and only the answer was lost (S03-4). */
  const isRepeat = (row, version, change, person) =>
    row.version === version + 1 &&
    row.changed_by === person.id &&
    Object.entries(change).every(([name, value]) => row[name] === value);

  /** AD-9: who was faster, and when. */
  const conflict = (row, person) => {
    const by = access.nameOfUser(row.changed_by);
    const who = row.changed_by === person.id ? 'You' : by;
    const text = `${who} changed ${questionCode(row.number)} in the meantime, so nothing was saved.`;
    return new Refusal(409, 'changed', text, { changed: { at: row.changed_at, by } });
  };

  return {
    /**
     * Raises questions of a chunk, after saveChunk in the same change, which has counted it and starts the job for the file.
     * person: as for saveChunk. given: { run, document, chunk: codes, questions: [{ section, text, answer: used for now }] }.
     */
    addQuestions(transaction, person, code, { run: shownRun, document, chunk, questions }) {
      const run = requireActive(code, shownRun);
      const { id, title, stage } = findDocument(transaction, run.id, document);
      const stamp = { org: run.project.org_id, at: timeText(now()), by: person.id };
      let number = store.highestNumber(transaction, run.id);
      for (const question of readRaised(questions)) {
        // The answer to a save can get lost, and the text can be sent again after something else has changed. Then the save is
        // no repeat, but the question is there already (S03-4).
        if (store.isRaised(transaction, { ...question, document: id, chunk, by: person.id })) continue;
        number += 1;
        store.addQuestion(transaction, { ...stamp, ...question, run: run.id, document: id, number, chunk });
        const row = { stage, document_code: document };
        write(transaction, {
          ...{ run, row, person, action: RAISE },
          text: `raised ${questionCode(number)} in ${title} chunk ${chunk}`, // without its text
        });
      }
    },

    /** Every question of a run, the open ones first. Also of an inactive run. */
    listQuestions(person, code, run, { limit }) {
      const { id } = runOf(database, projects.findProject(code), run);
      const rows = store.questionsOfRun(database, id, limit + 1);
      return { data: rows.slice(0, limit).map(shown), more: rows.length > limit, can: canOf(person, code, run) };
    },

    /** Those of one document, as in the contract, for prompts and for reading it. An empty list when it is not there yet. */
    questionsOf(code, run, document) {
      const { id } = runOf(database, projects.findProject(code), run);
      const found = findDocument(database, id, document);
      return found ? store.questionsOfDocument(database, found.id).map(shown) : [];
    },

    /**
     * Changes who answers, the answer and what is blocked, or gives the final answer. Number and text never change
     * (RULE-VIS-24). It marks no chunk: the answer used for now often stays, and SIA cannot know what depends on it.
     * given: { version: the one that the page saw, owner, answer, blocks, state }.
     */
    updateQuestion(person, code, run, question, { version, ...given }) {
      const change = readChange(given);
      const work = (transaction) => {
        const project = projects.findProject(code);
        // Again: the check was before the content arrived, and a role that was taken away counts at once (RULE-ACC-10).
        const role = access.roleWith(person.id, QUESTION_FEATURE, project);
        if (!role) {
          const message = 'You cannot change the questions of this project any more. Ask a project admin.';
          throw new Refusal(403, 'not_allowed', message);
        }
        const row = store.findQuestion(transaction, runOf(transaction, project, run).id, questionNumber(question));
        if (!row) throw new Refusal(404, 'not_found', 'This question does not exist, or you cannot open it.');
        const active = requireActive(code, run);
        if (isRepeat(row, version, change, person)) throw NOTHING_TO_DO;
        if (row.version !== version) throw conflict(row, person);
        if (change.state === 'answered' && change.answer === '') {
          const message = 'Write the final answer first.';
          throw new Refusal(422, 'RULE-VIS-24', message, { fields: { answer: message } });
        }
        const at = timeText(now());
        store.updateQuestion(transaction, { ...change, id: row.id, at, by: person.id });
        countChange(transaction, active.id); // so it can be published
        files.saved(transaction, { document: row.document_id, revision: row.revision, at });
        const isAnswer = change.state === 'answered' && row.state !== 'answered';
        const changed = [
          { field: OWNER, before: row.owner, after: change.owner },
          { field: BLOCKS, before: row.blocks, after: change.blocks },
          { field: STATE, before: STATE_NAMES[row.state], after: STATE_NAMES[change.state] },
        ];
        write(transaction, {
          ...{ run: active, row, person: { id: person.id, name: person.name, role } },
          ...{ action: isAnswer ? ANSWER : UPDATE, text: `${isAnswer ? 'answered' : 'changed'} ${question}` },
          changed: changed.filter(({ before, after }) => before !== after),
          ...(isAnswer && {
            ramText: `${question} of the ${inSentence(row.document_title)} was answered`,
            ramItem: { kind: 'document', code: row.document_code },
          }),
        });
      };
      try {
        database.change(work);
      } catch (error) {
        if (error !== NOTHING_TO_DO) throw error;
      }
      const { id } = runOf(database, projects.findProject(code), run);
      const saved = store.findQuestion(database, id, questionNumber(question));
      return { data: shown(saved), can: canOf(person, code, run) };
    },

    /** The part of a published run (BR-VIS-10). It is complete when the run is frozen, so it has no second step. */
    publish: {
      ...{ name: 'open-questions', schema },
      freeze(transaction, { project, run }) {
        const { id } = findRun(transaction, project.id, run);
        const questions = store.questionsOfRun(transaction, id).map(shown);
        return { questions: questions.map(({ raised_by: _by, version: _version, ...question }) => question) };
      },
    },
  };
}
