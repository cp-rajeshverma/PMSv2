// The plan and the journeys (BR-DIS-08 to BR-DIS-10): their prompt, their checks, and what saving one of them does to the others. The steps
// that they share with the mockups are in drafting.mjs.
import { drafting } from './drafting.mjs';
import { checksOfJourney, checksOfPlan } from './journey-checks.mjs';
import { journeyPrompt } from './journey-prompts.mjs';
import { chunksOfMockups, chunksOfPlan, definitionOf, mockupsDocument, PLAN, textsOf } from './journey-state.mjs';
import { readJourney } from './journey-texts.mjs';
import { JOURNEY_KIND } from './kinds.mjs';

const EACH = 'JOURNEY'; // for the rules that choose a model: they cannot know every journey

/** runs: the service of 02_run. marks: of marking. The others: see drafting.mjs. */
export function journeys(given) {
  const { runs, marks } = given;

  /** What a plan does to the two documents: how each list of chunks changes. */
  const followed = ({ state, template }, plan) => {
    const { code, run, mockups } = state;
    return [
      [JOURNEY_KIND.document(code), chunksOfPlan(template, plan)],
      ...(mockups.size > 0 ? [[mockupsDocument(code), chunksOfMockups(plan)]] : []),
    ].map(([document, chunks]) => runs.chunksAfter(code, run, document, chunks));
  };

  const { readPrompt, checkAnswer, save, saveAnswers, checksOf, prompts } = drafting(given, {
    ...JOURNEY_KIND,
    codes: [PLAN, EACH],
    codeOf: ({ isPlan }) => (isPlan ? PLAN : EACH),
    titleOf: (name) => (name === PLAN ? 'the plan of the journeys' : `the journey ${name}`),
    promptText: ({ template, chunk, state, part }, more) =>
      journeyPrompt({ template, chunk, ...more, ...state, ...part }),

    check(found, about) {
      const { state, part, chunk } = found;
      const common = { ...about, chunk, inForce: state.byCode, users: state.vision.users };
      if (!part.isPlan) return checksOfJourney({ ...common, plan: state.plan, journey: part.journey });
      const startsRevision = (plan) =>
        followed(found, plan).some((one) => one.startsRevision) &&
        'Something is validated, so saving this plan starts a new revision. The validated one stays as it is.';
      return checksOfPlan({ ...common, saved: state.plan, startsRevision });
    },

    changesBy(found, text, { plan }) {
      const { state, part } = found;
      const listed = part.isPlan ? followed(found, plan).flatMap(({ changes }) => changes) : [];
      const lists = listed.filter(({ chunk }) => chunk !== part.name); // the first save adds the plan itself too
      const moved = new Set(lists.map(({ chunk }) => chunk));
      const after = {
        plan: plan ?? state.plan,
        readOf: (id) => (id === part.name ? readJourney(text) : state.readOf(id)),
      };
      const outdated = marks.afterText(state, after, state);
      return [
        ...lists.map(({ chunk, change }) => ({ chunk, change })),
        ...[...Object.keys(outdated.journeys), ...Object.keys(outdated.mockups)]
          .filter((chunk) => !moved.has(chunk))
          .map((chunk) => ({ chunk, change: 'needs_regeneration' })),
      ];
    },
    preview: () => null,

    definition: ({ template }) => definitionOf(template),
    list: ({ part, template }, { plan }) => (part.isPlan ? chunksOfPlan(template, plan) : undefined),
    /** Everything that is compared later is read before the save. */
    before({ state: { mockups, plan, readOf } }) {
      for (const { id } of mockups.size > 0 ? plan.journeys : []) readOf(id);
      return { plan, readOf };
    },
    /** Saving the plan brings, switches off and brings back the chunks of journeys and mockups (RULE-DIS-26). */
    after(transaction, { found: { state, part }, more, before }) {
      const { code, run } = state;
      if (part.isPlan)
        runs.setChunks(transaction, code, { run, document: mockupsDocument(code), chunks: chunksOfMockups(more.plan) });
      const after = textsOf(runs, code, run);
      marks.markAll(transaction, after, marks.afterText(before, after, after));
    },
  });
  return {
    readJourneyPrompt: readPrompt,
    checkJourneyAnswer: checkAnswer,
    saveJourneyChunk: save,
    saveJourneyAnswers: saveAnswers,
    journeyPrompts: prompts,
    journeysForReview: { type: 'journeys', rolesOf: () => ['product_owner'], checksOf }, // RULE-REV-04
  };
}
