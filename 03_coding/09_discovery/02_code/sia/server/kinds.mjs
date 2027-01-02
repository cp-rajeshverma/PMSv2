// What the plan with the journeys has in its own way, and the mockups in theirs: where a part comes from, when it can be drafted, what it is
// made from, and what stands beside it. Everything else is the same for both, see drafting.mjs and journey-read.mjs. Pure functions of the
// state of journey-state.mjs.
import { whyPlanFirst } from './journey-checks.mjs';
import { chunkFor, journeysDocument, mockupsDocument, PLAN, partOf, screenPartOf, statusIn } from './journey-state.mjs';

const NOTHING = 'No business requirement is confirmed yet. Journeys are planned from them.';
const ANSWERS = { id: 'answers', isRefused: true, what: (name) => `The answers about ${name}` };

/**
 * id: of the template in the library, and the name of the stage for 08_configuration. whyNoPart: as [code, text], or undefined.
 * words: what a prompt can be made from that is no requirement, vision or plan, in words that begin a sentence. isRefused: an answer to other
 * words is refused (RULE-DIS-05). Without it "Needs regeneration" is enough, and it is only a warning. whatOf: for the refusal, when
 * it says more. beforeOf: what the part is made from (GEN-11).
 */
export const JOURNEY_KIND = {
  id: 'journeys',
  notLoaded: 'The prompts for journeys are not loaded yet.',
  document: journeysDocument,
  chunkOf: chunkFor,
  partOf,
  /** RULE-DIS-14, RULE-DIS-28. */
  whyNoPart(state, { isPlan, journey }) {
    if (isPlan) return state.business.length === 0 ? ['RULE-DIS-14', NOTHING] : undefined;
    const why = whyPlanFirst(journey, { inForce: state.byCode, users: state.vision.users });
    return why && ['RULE-DIS-28', why];
  },
  words: [
    ANSWERS,
    {
      ...{ id: 'summary', isRefused: true, what: () => 'What an earlier journey says about a screen' },
      whatOf: (name) => `What an earlier journey says about a screen of ${name}`,
    },
  ],
  nameOf: ({ title }, template) => title ?? (template ? chunkFor(template, PLAN).title : 'Journeys and screens'),
  beforeOf: ({ states }, { isPlan }) => (isPlan ? null : { chunk: PLAN, status: statusIn(states, PLAN).status }),
  codesOf: ({ plan }) => [PLAN, ...plan.journeys.map(({ id }) => id)],
  leadsTo: () => [],
};

export const MOCKUP_KIND = {
  id: 'mockups',
  notLoaded: 'The prompts for mockups are not loaded yet.',
  document: mockupsDocument,
  chunkOf: ({ chunks }) => chunks[0],
  partOf: screenPartOf,
  /** RULE-DIS-25: a mockup after the journey that describes its screen. */
  whyNoPart({ hasText }, { name, describing, summary }) {
    if (!hasText(describing))
      return ['RULE-DIS-25', `${describing} describes ${name} and has no text yet. Draft ${describing} first.`];
    // The plan gave the screen to another journey, which was written before.
    if (!summary)
      return ['RULE-DIS-25', `${describing} does not describe ${name} yet. Draft ${describing} again first.`];
    return undefined;
  },
  words: [ANSWERS, { id: 'summary', isRefused: false, what: (name) => `The UX summary of ${name}` }], // RULE-DIS-44
  nameOf: ({ title }) => title,
  beforeOf: ({ states }, { describing }) => ({ chunk: describing, status: statusIn(states, describing).status }),
  codesOf: ({ plan }) => plan.screens.map(({ id }) => id),
  /** The actions of the UX summary and of its additions, each once. Where one leads stands beside the mockup, because no link works in it. */
  leadsTo({ summary, additions }) {
    const actions = [summary, ...additions].filter(Boolean).flatMap((one) => one.actions);
    return [...new Map(actions.map((one) => [JSON.stringify(one), one])).values()];
  },
};
