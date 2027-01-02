// One chunk of the draft: its page (AD-3), and saving its text (BR-VIS-06, RULE-VIS-19, RULE-VIS-20).
import { cleanDraft } from '../../../../00_foundation/02_code/packages/answer.mjs';
import { savesOf, sectionsIn } from '../../../../00_foundation/02_code/packages/chunk-text.mjs';
import { markOutdated } from '../../../../00_foundation/02_code/packages/outdated.mjs';
import { Refusal } from '../../../../00_foundation/02_code/packages/refusal.mjs';
import { revisionNumber, revisionText } from '../../../../00_foundation/02_code/packages/words.mjs';
import { beginning as beginningOf } from './begin.mjs';
import {
  changesSincePrompt,
  checkDraft,
  definitionOf,
  documentOf,
  draftIn,
  NOT_STARTED,
  statusIn,
  whyNoDraft,
} from './draft.mjs';
import { chunkOf } from './named.mjs';
import { changedNames, outdatedByText } from './outdated.mjs';
import { allowed, contentIn, NOT_LOADED, NOT_LOADED_NOTICE } from './read.mjs';
import * as store from './store.mjs';

/** Before the first saved chunk there is no document. The first save makes r0.1, whichever button was used. */
const NEW = { status: NOT_STARTED, reason: '', text: null, locked: false, built_with: null };
const OLD_PAGE = 'Load the page again.';

const notThere = () => new Refusal(404, 'not_found', 'This chunk does not exist, or you cannot open it.');
const refuse = (code, message) => {
  throw new Refusal(422, code, message);
};

/** As in the contract, or null. row: of vision_draft. */
const madeFrom = (row, { built_with }) =>
  row
    ? {
        ...{ answers: row.input_version, inputs: JSON.parse(row.input_marks) },
        ...{ template: revisionText(row.template_revision), template_of: row.template_of, configuration: built_with },
      }
    : null;

/**
 * runs: the service of 02_run. library: { hadTemplate } of 08_configuration. reading: of read.mjs. namesChanged: called inside the
 * change, see onNamesChange of service.mjs.
 */
export function chunks({ database, now, access, projects, runs, library, reading, namesChanged }) {
  const begin = beginningOf({ now, access, projects, runs, reading });

  /** What a prompt was made from comes back from the page. What SIA never had was not made by it. */
  const checkMadeFrom = ({ answers, template: revision, template_of: of }, { run, row, template }) => {
    const about = { own: of === 'project', revision: revisionNumber(revision) };
    if (answers > row.version || !library.hadTemplate(template.id, run.project.id, about))
      refuse('unknown_prompt', `It is not known which prompt this text was made with. ${OLD_PAGE}`);
  };

  const keepDraft = (
    transaction,
    { run, stamp },
    chunk,
    { answers, inputs, template, template_of: of = 'platform' },
  ) => {
    const values = { version: answers, marks: JSON.stringify(inputs), template: revisionNumber(template), of };
    const earlier = store.findDraft(transaction, run.id, chunk);
    if (earlier) store.updateDraft(transaction, { ...stamp, ...values, id: earlier.id });
    else store.addDraft(transaction, { ...stamp, ...values, project: run.project.id, run: run.id, chunk });
  };

  /** The answer of readVisionChunk. */
  const readVisionChunk = (person, code, run, name) => {
    const place = runs.placeOf(code, run); // also says that there is no such run
    const parts = reading.loaded(place.project_id);
    const document = documentOf(code);
    const why = reading.whyNoWrite(person, place);
    const pageOf = (state, more) => ({
      ...{ run, document, chunk: name, title: name, name: '', status: state.status, reason: state.reason },
      ...{ text: state.text, seen: state.revision ? { revision: state.revision, version: state.version } : null },
      ...{ made_from: state.text === null ? null : madeFrom(store.findDraft(database, place.id, name), state) },
      ...{ saves: savesOf(state.revision ? state : null), before: null, next: null, notices: place.notices },
      ...more,
    });
    if (parts && !chunkOf(parts.template, name)) throw notThere();
    const state = runs.readChunk(code, run, document, name) ?? NEW;
    if (!parts) {
      const none = allowed(why ?? NOT_LOADED);
      const notices = [...place.notices, NOT_LOADED_NOTICE];
      return { data: pageOf(state, { notices }), can: { prompt: none, save: none } };
    }
    const { set, template } = parts;
    const chunk = chunkOf(template, name);
    const content = contentIn(store.findInput(database, place.id), set);
    const draft = draftIn(runs, { code, run, set, template, content });
    const index = template.chunks.indexOf(chunk);
    const before = template.chunks[index - 1]?.code;
    const statusBefore = statusIn(draft.states, before);
    const can = allowed(why ?? whyNoDraft(draft, chunk)?.[1]);
    const data = pageOf(state, {
      ...{ title: chunk.title, name: chunk.sections.join(', ') },
      before: before === undefined || statusBefore === 'validated' ? null : { chunk: before, status: statusBefore },
      next: template.chunks[index + 1]?.code ?? null,
    });
    return {
      data: { ...data, notices: [...data.notices, ...changedSince(draft, chunk, data)] },
      can: { prompt: can, save: can },
    };
  };

  /**
   * A text that was corrected by hand is a draft again, although an answer changed since its prompt (RULE-VIS-20). While it
   * needs regeneration, its reason says that already.
   */
  const changedSince = (draft, chunk, { status, made_from }) =>
    made_from === null || status === 'needs_regeneration'
      ? []
      : changesSincePrompt(draft, chunk, made_from).map((what) => ({
          ...{ kind: 'warn', text: `${what} changed since the prompt of this text was made.` },
        }));

  return {
    readVisionChunk,

    /**
     * For 10_review: who decides about a chunk (RULE-REV-04), and the checks of its saved text against everything that is saved now, as
     * its page shows them: [{ result, text }]. Refuses when they cannot be made. Also inside a change.
     */
    forReview: {
      type: 'vision',
      rolesOf: () => ['product_owner'],
      checksOf({ code, run, chunk: name }) {
        const place = runs.placeOf(code, run);
        const parts = reading.loaded(place.project_id);
        if (!parts) refuse('not_loaded', NOT_LOADED);
        const { set, template } = parts;
        const chunk = chunkOf(template, name);
        const state = chunk && runs.readChunk(code, run, documentOf(code), name);
        if (!state) throw notThere();
        const content = contentIn(store.findInput(database, place.id), set);
        const draft = draftIn(runs, { code, run, set, template, content });
        const why = whyNoDraft(draft, chunk);
        if (why) refuse(...why);
        const made_from = madeFrom(store.findDraft(database, place.id, name), state);
        return checkDraft(draft, chunk, { text: state.text, made_from, isSaved: true });
      },
    },

    /**
     * Saves the text of one chunk, and the questions that stay open. given: as in the contract { as: update or revision, seen:
     * { revision, version } or null, text, made_from, open_questions: [{ section, question, answer }] }. Everything is
     * checked again, whatever the page says (RULE-VIS-19).
     */
    saveVisionChunk(person, code, run, name, { as, seen, text: typed, made_from, open_questions }) {
      const text = cleanDraft(typed);
      runs.change((transaction) => {
        const state = begin(transaction, person, code, run);
        const { set, template, saved: content } = state;
        const chunk = chunkOf(template, name);
        if (!chunk) throw notThere();
        const draft = draftIn(runs, { code, run, set, template, content });
        const why = whyNoDraft(draft, chunk);
        if (why) refuse(...why);
        checkMadeFrom(made_from, state);
        const wrong = checkDraft(draft, chunk, { text, made_from }).find(({ result }) => result === 'blocking');
        if (wrong) refuse('RULE-VIS-19', `Nothing was saved, because the text has a problem. ${wrong.text}`);
        const numbers = sectionsIn(chunk).map(({ number }) => number);
        const other = open_questions.find(({ section }) => !numbers.includes(section));
        if (other) refuse('unknown_section', `Chunk ${name} has no section ${other.section}. ${OLD_PAGE}`);

        const before = draft.textOf(name); // it is another one after the save
        const where = { run, document: documentOf(code), chunk: name };
        const definition = definitionOf(template);
        const built_with = made_from.configuration;
        const result = runs.saveChunk(transaction, state.person, code, {
          ...where,
          ...{ text, as, seen, built_with, definition },
        });
        // A repeat has ended the change here, so nothing below is written a second time.
        const questions = open_questions.map(({ question, ...one }) => ({ ...one, text: question }));
        runs.addQuestions(transaction, state.person, code, { ...where, questions });
        keepDraft(transaction, state, name, made_from);
        const outdated = outdatedByText(template, chunk, before, text); // RULE-VIS-22
        markOutdated(transaction, runs, { ...where, code, states: draft.states, outdated });
        const parts = changedNames(chunk, before, text);
        if (parts.length > 0) namesChanged(transaction, { code, run, parts });
        return result;
      });
      return readVisionChunk(person, code, run, name);
    },
  };
}
