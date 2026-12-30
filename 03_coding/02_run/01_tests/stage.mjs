// A small stage that stands in for the vision canvas. It is only in the tests and never in a build.
import { PEOPLE } from '../../01_project/01_tests/place.mjs';

export const DOCUMENT = 'SDC-VISION-001';
const DEFINITION = {
  ...{ type: 'vision', title: 'Vision', stage: 0, position: 1 },
  chunks: [
    { code: 'A', title: '§1–§4' },
    { code: 'B', title: '§5–§7' },
    { code: 'C', title: '§8–§9' },
  ],
};
/** Another document. more: what differs from the vision. */
export const definitionOf = (more) => ({ ...DEFINITION, ...more });

/** place: of runsOf. */
export function stageOf(place) {
  const { runs, person } = place;
  const roleOf = (id) => (id === PEOPLE.meera ? 'Platform admin' : id === PEOPLE.tom ? 'Team member' : 'Project admin');

  /** What a page gets when it is opened: the chunk, and the marks that its prompt is made with. */
  const open = (chunk = 'A', { run = 'RUN-001', document = DOCUMENT, code = 'SDC' } = {}) => {
    const state = runs.readChunk(code, run, document, chunk);
    const seen = state && { revision: state.revision, version: state.version };
    return { code, run, document, chunk, seen, built_with: runs.configurationMarks(code) };
  };
  /**
   * Saves what somebody typed into an opened page. own: what the stage saves of its own in the same change. questions: that
   * stay open, [{ section, text, answer }].
   */
  const saveIn = (page, text, given = {}) => {
    const { by = PEOPLE.rajesh, as = 'update', definition = DEFINITION, own = () => {}, questions = [] } = given;
    const { code, ...where } = page;
    const who = person(by, roleOf(by));
    return runs.change((transaction) => {
      own(transaction);
      const saved = runs.saveChunk(transaction, who, code, { ...where, text, as, definition });
      runs.addQuestions(transaction, who, code, { ...where, questions });
      return saved;
    });
  };
  /** Raises questions with a new text of a chunk that has one already. */
  const raise = (questions, { chunk = 'A', ...more } = {}) =>
    saveIn(open(chunk, more), `Text with ${questions.length} questions`, { ...more, questions });
  /** by: null for SIA itself. */
  const setIn = (page, status, { by = PEOPLE.rajesh, reason } = {}) => {
    const { code, run, document, chunk, seen } = page;
    const who = by === null ? null : person(by, roleOf(by));
    const given = { run, document, chunk, status, reason, version: seen?.version ?? 1 };
    return runs.change((transaction) => runs.setStatus(transaction, who, code, given));
  };
  /** Opens the page and saves at once. where: { run, document, code }. */
  const save = (chunk, text, { run, document, code, ...more } = {}) =>
    saveIn(open(chunk, { run, document, code }), text, more);
  const set = (chunk, status, { run, document, code, ...more } = {}) =>
    setIn(open(chunk, { run, document, code }), status, more);
  return { open, saveIn, setIn, save, set, raise };
}

/** For "refused" of runsOf: what a route would answer when a function of the service refuses. */
export const asAnswer = (work) => async () => {
  try {
    return { status: 200, body: await work() };
  } catch (error) {
    if (!error.status) throw error;
    return {
      status: error.status,
      body: { code: error.code, message: error.message, ...error.more, request: 'req-1' },
    };
  }
};
