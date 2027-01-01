// The vision of one run as the pages get it, and what this person may do now (AD-3).
import { sectionsIn } from '../../../../00_foundation/02_code/packages/chunk-text.mjs';
import { revisionText, runCode } from '../../../../00_foundation/02_code/packages/words.mjs';
import { isInVolumes, isLeftOut, preparedContent, progressOf } from './answers.mjs';
import { documentOf, statesOf, statusIn, withText } from './draft.mjs';
import { SAVE_FEATURE } from './features.mjs';
import { hasVolumes } from './prompts.mjs';
import * as store from './store.mjs';
import { fiveYears } from './volumes.mjs';
import { answerFirst } from './words.mjs';

/** The id of the questions and of the template in the library. */
export const VISION = 'vision';
export const NOT_LOADED = 'The questions of the vision are not loaded yet.';
export const NOT_LOADED_NOTICE = {
  ...{ kind: 'warn', text: `${NOT_LOADED} A platform admin imports the library first.` },
};
const ONLY_READS =
  'Sponsor, product owner, business analyst, team member and project admin can write here. Ask a project admin if you need to.';
const OWN_ANSWERS = 'This run has its own answers already.';
export const NO_EARLIER = 'No earlier run has answers.';
export const GROWTH = 15; // RULE-VIS-08, while the library is not loaded

export const allowed = (why) => (why === undefined ? { ok: true } : { ok: false, why });

/** RULE-VIS-05: only offered. A person puts it in. */
const suggestedFor = ({ suggested_from: from }, project) =>
  ({
    description: project.description,
    domains: project.domains.join(', '),
    regions: project.regions.join(', '),
    packs: project.packs.map(({ short_name }) => short_name).join(', '),
  })[from] ?? '';

/** The answers of now, or what is there before the first save. row: of findInput. */
export const contentIn = (row, set) => (row ? JSON.parse(row.content) : preparedContent(set));

/** What asking for what is missing needs: the first question says what it is about (RULE-VIS-01). Gives its id, or undefined. */
export function neededToAsk({ steps }, content) {
  const [first] = steps[0].questions;
  return content.answers[first.id]?.text || isInVolumes(first, content) ? undefined : first.id;
}

/** projects, access, runs: the services of these modules. library: { questionSet, template } of 08_configuration. */
export function reading({ database, access, projects, runs, library }) {
  /**
   * { set, template }, or undefined while the library of an earlier version is loaded. project: its id. When it has its own
   * template in use, both are of that one.
   */
  const loaded = (project) => {
    const [set, template] = [library.questionSet(VISION, project), library.template(VISION, project)];
    return set && template ? { set, template } : undefined;
  };

  /** marksOf(codes): the chunks among those that use an answer which need regeneration when it changes (RULE-VIS-21). */
  const stepsOf = ({ steps }, content, project, marksOf) =>
    steps.map(({ id, title, note = '', questions }) => ({
      ...{ id, title, note },
      questions: questions.map((question) => ({
        ...{ id: question.id, text: question.text, example: question.example },
        ...{ needed: question.needed ?? false, may_not_apply: question.may_not_apply ?? false },
        ...{ several: question.several ?? false, empty_means: question.empty_means ?? '' },
        suggested: suggestedFor(question, project),
        answer: content.answers[question.id]?.text ?? '',
        does_not_apply: isLeftOut(question, content),
        marks: marksOf(question.used_by),
      })),
    }));

  const chunksOf = (template, states) =>
    template.chunks.map(({ code, title, sections }) => {
      const reason = states.get(code)?.reason ?? '';
      return { code, title, name: sections.join(', '), status: statusIn(states, code), reason };
    });

  /** Why this person cannot write into this run now, or undefined. place: of placeOf. */
  const whyNoWrite = (person, { project_id: id, org_id, why }) =>
    // Whoever only reads needs another role first, in whichever state the run is.
    access.mayUse(person.id, SAVE_FEATURE, { id, org_id }) ? why : ONLY_READS;

  return {
    loaded,
    whyNoWrite,

    /** The answer of readVision, also inside the change that saved something. */
    readVision(person, code, run) {
      const place = runs.placeOf(code, run); // also says that there is no such run
      const parts = loaded(place.project_id);
      const row = store.findInput(database, place.id);
      const document = { code: documentOf(code), revision: null };
      const open = runs.questionsOf(code, run, document.code).filter(({ state }) => state === 'open');
      const common = { run, open_questions: open.length, volume_marks: [] };
      if (!parts) {
        const none = allowed(NOT_LOADED);
        return {
          data: {
            ...{
              ...common,
              revision: null,
              version: null,
              saved: null,
              steps: [],
              volumes: [],
              growth: GROWTH,
              later: [],
            },
            progress: { answered: 0, questions: 0, missing: [] },
            ...{ take_over: null, document: { ...document, chunks: [] } },
            notices: [...place.notices, NOT_LOADED_NOTICE],
          },
          can: { save: none, take_over: none, ask: none, draft: none },
        };
      }
      const { set, template } = parts;
      const content = contentIn(row, set);
      const earlier = row
        ? undefined
        : store.earlierInput(database, { project: place.project_id, number: place.number });
      const progress = progressOf(set, content);
      const missing = progress.missing;
      const why = whyNoWrite(person, place);
      const first = neededToAsk(set, content);
      const states = statesOf(runs, { code, run });
      const marksOf = (codes) => withText(states, codes);
      const codesWith = (isMine) => template.chunks.filter(isMine).map((chunk) => chunk.code);
      const holds = (number) => (chunk) => sectionsIn(chunk).some((section) => section.number === number);
      const { revision = null } = [...states.values()][0] ?? {};
      return {
        data: {
          ...common,
          revision: row ? revisionText(row.revision) : null,
          version: row?.version ?? null,
          saved: row ? { at: row.changed_at, by: access.nameOfUser(row.changed_by) } : null,
          steps: stepsOf(set, content, projects.describe(code), marksOf),
          volumes: content.volumes.map((one) => ({ ...one, five_years: fiveYears(one.normal, content.growth) })),
          growth: content.growth,
          volume_marks: marksOf(codesWith(hasVolumes)),
          later: content.later.map((one) => ({ ...one, marks: marksOf(codesWith(holds(one.section))) })),
          progress,
          take_over: earlier ? runCode(earlier.run_number) : null,
          document: { ...document, revision, chunks: chunksOf(template, states) },
          notices: place.notices,
        },
        can: {
          save: allowed(why),
          take_over: allowed(why ?? (row ? OWN_ANSWERS : earlier ? undefined : NO_EARLIER)),
          ask: allowed(why ?? (first && answerFirst([first]))),
          draft: allowed(why ?? (missing.length > 0 ? answerFirst(missing) : undefined)),
        },
      };
    },
  };
}
