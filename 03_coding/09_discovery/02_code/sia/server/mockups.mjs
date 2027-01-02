// The mockups (BR-DIS-11, BR-DIS-12): their prompt, their checks, and the page that a frame shows. The steps that they share with the
// journeys are in drafting.mjs. What a mockup may have is in mockup-text.mjs, and how it is shown safely in mockup-page.mjs.
import { Refusal } from '../../../../00_foundation/02_code/packages/refusal.mjs';
import { drafting } from './drafting.mjs';
import { mockupPrompt } from './journey-prompts.mjs';
import { chunksOfMockups, definitionOfMockups, mockupsDocument } from './journey-state.mjs';
import { MOCKUP_KIND } from './kinds.mjs';
import { checksOfMockup } from './mockup-checks.mjs';
import { mockupPage, problemPage } from './mockup-page.mjs';
import { codeOf } from './mockup-text.mjs';

const SCREEN = 'SCREEN'; // for the rules that choose a model: they cannot know every screen
const HOUR = 3_600_000;
const FRAME = 'iframe'; // what a browser says about the request of a frame, in Sec-Fetch-Dest
const ONLY_INSIDE = 'This address shows a mockup only inside SIA. Open the mockup on its page.';
const IS_OVER = 'This preview is over. Check the text again.';
const notShown = (message) => new Refusal(404, 'not_found', message);

/**
 * Texts that were checked and are not saved, in memory: a frame cannot get one from the page around it without a door in its policy. Of
 * each person only the last one, for one hour. After a restart the person checks the text again.
 */
function previews({ now, newKey }) {
  const last = new Map(); // by the id of the person
  const isSame = (one, other) => ['code', 'run', 'screen', 'inside'].every((name) => one[name] === other[name]);
  const isOver = ({ until }) => until <= now().getTime();
  return {
    /** given: { code, run, screen, inside: of the page }. Gives the key. The same text keeps its key, for example in two tabs. */
    keep(person, given) {
      for (const [id, one] of last) if (isOver(one)) last.delete(id);
      const earlier = last.get(person);
      const key = earlier && isSame(earlier, given) ? earlier.key : newKey();
      last.set(person, { ...given, key, until: now().getTime() + HOUR });
      return key;
    },
    /** The inside of the page, or undefined. */
    find(person, key, { code, run, screen }) {
      const one = last.get(person);
      const isIt = one && !isOver(one) && one.key === key && isSame(one, { ...one, code, run, screen });
      return isIt ? one.inside : undefined;
    },
  };
}

/** newKey(): 32 random characters (S02-8). runs: the service of 02_run. The others: see drafting.mjs. */
export function mockups(given) {
  const { runs, now, newKey } = given;
  const kept = previews({ now, newKey });
  const { readPrompt, checkAnswer, save, saveAnswers, checksOf, prompts } = drafting(given, {
    ...MOCKUP_KIND,
    codes: [SCREEN],
    codeOf: () => SCREEN,
    titleOf: (name) => `the mockup ${name}`,
    promptText: ({ template, chunk, part }, more) => mockupPrompt({ template, chunk, ...more, ...part }),
    check: ({ part, chunk }, about) => checksOfMockup({ ...about, chunk, ...part }),
    changesBy: () => [],
    preview: (person, { state: { code, run }, part }, { isHarmless, text }) =>
      isHarmless ? kept.keep(person.id, { code, run, screen: part.name, inside: codeOf(text) }) : null,
    definition: ({ template, state }) => definitionOfMockups(template, state.plan),
    list: ({ state }) => chunksOfMockups(state.plan),
    before: () => undefined,
    after: () => {},
  });

  return {
    readMockupPrompt: readPrompt,
    checkMockupAnswer: checkAnswer,
    saveMockup: save,
    saveMockupAnswers: saveAnswers,
    mockupPrompts: prompts,
    mockupsForReview: { type: 'mockups', rolesOf: () => ['product_owner', 'experience_designer'], checksOf }, // RULE-REV-04

    /**
     * The mockup as a page, for a frame (RULE-DIS-35): { html, headers }. askedFor: what the browser wants it for. preview: the key of a text
     * that is not saved. The second wall does not look at the code, so a saved text is not checked again here.
     */
    readMockupPage(person, code, run, screen, { preview, theme, palette }, askedFor) {
      if (askedFor !== FRAME) throw new Refusal(422, 'only_in_a_frame', ONLY_INSIDE);
      runs.placeOf(code, run); // a run that is not there
      const look = { theme, palette };
      if (preview !== undefined) {
        const inside = kept.find(person.id, preview, { code, run, screen });
        if (inside === undefined) throw notShown(IS_OVER);
        return mockupPage({ screen, code: inside, ...look });
      }
      const text = runs.readChunk(code, run, mockupsDocument(code), screen)?.text ?? null;
      const inside = text === null ? undefined : codeOf(text);
      if (inside === undefined) throw notShown(`There is no mockup of ${screen} yet.`);
      return mockupPage({ screen, code: inside, ...look });
    },
    /** What the frame shows instead, after any error. query: what the address had, which can be wrong too. */
    mockupProblem: ({ message, query }) => problemPage({ message, theme: query.theme, palette: query.palette }),
  };
}
