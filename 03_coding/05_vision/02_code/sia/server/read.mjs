// The vision of one run as the pages get it, and what this person may do now (AD-3).
import { isInVolumes, isLeftOut, preparedContent, progressOf } from './answers.mjs';
import { SAVE_FEATURE } from './features.mjs';
import * as store from './store.mjs';
import { fiveYears } from './volumes.mjs';

/** The id of the questions and of the template in the library. */
const VISION = 'vision';
export const NOT_LOADED = 'The questions of the vision are not loaded yet.';
const NOT_LOADED_NOTICE = {
  ...{ kind: 'warn', text: `${NOT_LOADED} A platform admin imports the library first.` },
};
const ONLY_READS =
  'Sponsor, product owner, business analyst, team member and project admin can write here. Ask a project admin if you need to.';
const OWN_ANSWERS = 'This run has its own answers already.';
export const NO_EARLIER = 'No earlier run has answers.';
const GROWTH = 15; // RULE-VIS-08, while the library is not loaded

const allowed = (why) => (why === undefined ? { ok: true } : { ok: false, why });
export const revisionText = (number) => `r0.${number}`;
export const runCode = (number) => `RUN-${String(number).padStart(3, '0')}`;

/** "Q01", or "Q01, Q02 and Q04". */
const together = (ids) => (ids.length < 2 ? ids.join('') : `${ids.slice(0, -1).join(', ')} and ${ids.at(-1)}`);
export const answerFirst = (ids) => `Answer ${together(ids)} first.`;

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
  /** { set, template }, or undefined while the library of an earlier version is loaded. */
  const loaded = () => {
    const [set, template] = [library.questionSet(VISION), library.template(VISION)];
    return set && template ? { set, template } : undefined;
  };

  const stepsOf = ({ steps }, content, project) =>
    steps.map(({ id, title, note = '', questions }) => ({
      ...{ id, title, note },
      questions: questions.map((question) => ({
        ...{ id: question.id, text: question.text, example: question.example },
        ...{ needed: question.needed ?? false, may_not_apply: question.may_not_apply ?? false },
        ...{ several: question.several ?? false, empty_means: question.empty_means ?? '' },
        suggested: suggestedFor(question, project),
        answer: content.answers[question.id]?.text ?? '',
        does_not_apply: isLeftOut(question, content),
        marks: [],
      })),
    }));

  /** No chunk can have a text yet. */
  const chunksOf = (template) =>
    template.chunks.map(({ code, title, sections }) => ({
      ...{ code, title, name: sections.join(', ') },
      ...{ status: 'not_started', reason: '' },
    }));

  return {
    loaded,

    /** The answer of readVision, also inside the change that saved something. */
    readVision(person, code, run) {
      const place = runs.placeOf(code, run); // also says that there is no such run
      const parts = loaded();
      const row = store.findInput(database, place.id);
      const document = { code: `${code}-VISION-001`, revision: null };
      const common = { run, open_questions: 0, volume_marks: [] };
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
      const mayWrite = access.mayUse(person.id, SAVE_FEATURE, { id: place.project_id, org_id: place.org_id });
      // Whoever only reads needs another role first, in whichever state the run is.
      const why = mayWrite ? place.why : ONLY_READS;
      const first = neededToAsk(set, content);
      return {
        data: {
          ...common,
          revision: row ? revisionText(row.revision) : null,
          version: row?.version ?? null,
          saved: row ? { at: row.changed_at, by: access.nameOfUser(row.changed_by) } : null,
          steps: stepsOf(set, content, projects.describe(code)),
          volumes: content.volumes.map((one) => ({ ...one, five_years: fiveYears(one.normal, content.growth) })),
          growth: content.growth,
          later: content.later.map((one) => ({ ...one, marks: [] })),
          progress,
          take_over: earlier ? runCode(earlier.run_number) : null,
          document: { ...document, chunks: chunksOf(template) },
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
