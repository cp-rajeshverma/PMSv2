// The plan and the journeys as the pages get them, and what this person may do now (AD-3).
import { isOrAre, savesOf } from '../../../../00_foundation/02_code/packages/chunk-text.mjs';
import { changedIn, changedTemplate } from '../../../../00_foundation/02_code/packages/prompt.mjs';
import { Refusal } from '../../../../00_foundation/02_code/packages/refusal.mjs';
import { revisionText, someOf } from '../../../../00_foundation/02_code/packages/words.mjs';
import { requirementCode } from './codes.mjs';
import { JOURNEY_FEATURE } from './features.mjs';
import { whyPlanFirst } from './journey-checks.mjs';
import { inputsOfPart, warningsOfChange } from './journey-prompts.mjs';
import {
  chunkFor,
  journeysDocument,
  mockupsDocument,
  OUTDATED,
  PLAN,
  partOf,
  personText,
  stateWith,
  statusIn,
  textsOf,
} from './journey-state.mjs';
import { describedIn, screenOf } from './journey-texts.mjs';
import { allowed } from './read.mjs';
import { codesWith, countOf } from './words.mjs';

/** The id of the template in the library, and the name of the stage for 08_configuration. */
export const JOURNEYS = 'journeys';
export const NOT_LOADED = 'The prompts for journeys are not loaded yet.';
const NOT_LOADED_NOTICE = {
  ...{ kind: 'warn', text: `${NOT_LOADED} A platform admin imports the library first.` },
};
const NOTHING = 'No business requirement is confirmed yet. Journeys are planned from them.';
const NEW = { status: 'not_started', reason: '', text: null, built_with: null };
export const notThere = () => new Refusal(404, 'not_found', 'This chunk does not exist, or you cannot open it.');

/** What changed since a prompt was made: the ids as in "inputs" of the contract. */
export const changedSince = (state, part, { inputs }) => changedIn(inputs, inputsOfPart({ ...state, ...part }));

/** database, runs, library: see service.mjs. reading: of read.mjs, with visionNow and whyNot. */
export function journeyReading({ database, runs, library, reading }) {
  const templateOf = (project) => library.template(JOURNEYS, project) ?? undefined;

  /** Everything that is saved now. place: of placeOf. source: the database or a transaction. */
  const stateOf = (code, run, place, source = database) =>
    stateWith(textsOf(runs, code, run), { source, run: place.id, vision: reading.visionNow(code, run) });

  /** RULE-DIS-25, RULE-DIS-28: why a part cannot be drafted or saved now, as [code, text], or undefined. */
  const whyNoPart = (state, { isPlan, journey }) => {
    if (isPlan) return state.business.length === 0 ? ['RULE-DIS-14', NOTHING] : undefined;
    const why = whyPlanFirst(journey, { inForce: state.byCode, users: state.vision.users });
    return why && ['RULE-DIS-28', why];
  };

  const notPlanned = ({ plan, business, hasText }) => {
    if (!hasText(PLAN)) return [];
    const planned = new Set([
      ...plan.journeys.flatMap(({ requirements }) => requirements),
      ...plan.without.map(({ requirement }) => requirement),
    ]);
    return business.map(requirementCode).filter((code) => !planned.has(code));
  };

  /** Everything about the journeys without what a person may do. state: of stateOf. */
  const shownJourneys = (state, code, run) => {
    const { plan, states, mockups, readOf, vision, byCode } = state;
    const first = describedIn(plan);
    const revisionOf = (list) => [...list.values()][0]?.revision ?? null;
    return {
      run,
      documents: {
        journeys: { code: journeysDocument(code), revision: revisionOf(states) },
        mockups: { code: mockupsDocument(code), revision: revisionOf(mockups) },
      },
      plan: statusIn(states, PLAN),
      journeys: plan.journeys.map(({ id, name, who, requirements, screens }) => ({
        ...{ id, name, who: personText(vision, who), requirements, screens, ...statusIn(states, id) },
        steps: readOf(id).steps.map((step) => ({
          ...{
            person: step.person,
            application: step.application,
            screen: step.screen,
            requirements: step.requirements,
          },
        })),
      })),
      screens: plan.screens.map(({ id, name }) => ({
        ...{ id, name, described_in: first.get(id), ...screenOf(plan, id, readOf), mockup: statusIn(mockups, id) },
      })),
      without_journey: plan.without.map(({ requirement, why }) => ({
        ...{ requirement, text: byCode.get(requirement)?.text ?? '', why },
      })),
      not_planned: notPlanned(state),
    };
  };
  const notPlannedNotices = (codes) =>
    codes.length === 0
      ? []
      : [
          {
            kind: 'warn',
            text: `${countOf(codes.length, 'confirmed requirement')} ${isOrAre(codes)} in no journey yet: ${someOf(codes)}. Draft the plan again.`,
          },
        ];

  /** What a text was made from and is another one by now. While it needs regeneration, its reason says that already. */
  const noticesOfText = (state, part, madeFrom, status, template) => {
    if (madeFrom === null || status === OUTDATED) return [];
    const ids = changedSince(state, part, madeFrom);
    const warnings = [...warningsOfChange(ids, part.isPlan), ...changedTemplate(madeFrom, template)];
    const isAnswered = ids.includes('answers');
    return [
      ...warnings.map((what) => `${what} changed since the prompt of this text was made.`),
      ids.includes('summary') &&
        'What an earlier journey says about a screen changed since the prompt of this text was made.',
    ]
      .filter(Boolean)
      .map((text) => ({ kind: 'warn', text }))
      .concat(
        isAnswered
          ? [{ kind: 'info', text: 'The next prompt has other answers than the one this text was made with.' }]
          : [],
      );
  };

  return {
    ...{ templateOf, stateOf, whyNoPart },

    readJourneys(person, code, run) {
      const place = runs.placeOf(code, run); // also says that there is no such run
      const state = stateOf(code, run, place);
      const data = shownJourneys(state, code, run);
      const template = templateOf(place.project_id);
      const why = reading.whyNot(person, place, JOURNEY_FEATURE) ?? (template ? undefined : NOT_LOADED);
      return {
        data: {
          ...data,
          notices: [...place.notices, ...(template ? [] : [NOT_LOADED_NOTICE]), ...notPlannedNotices(data.not_planned)],
        },
        can: { draft: allowed(why ?? whyNoPart(state, { isPlan: true })?.[1]) },
      };
    },

    /** The plan or one journey. */
    readJourneyChunk(person, code, run, name) {
      const place = runs.placeOf(code, run);
      const state = stateOf(code, run, place);
      const part = partOf(state, name);
      if (!part) throw notThere();
      const template = templateOf(place.project_id);
      const document = journeysDocument(code);
      const saved = runs.readChunk(code, run, document, name);
      const { status, reason, text, built_with } = saved ?? NEW;
      const row = state.drafts.get(name);
      const made_from =
        text !== null && row?.input_marks
          ? {
              ...{ inputs: JSON.parse(row.input_marks), template: revisionText(row.template_revision) },
              ...{ template_of: row.template_of, configuration: built_with },
            }
          : null;
      const why =
        reading.whyNot(person, place, JOURNEY_FEATURE) ?? (template ? whyNoPart(state, part)?.[1] : NOT_LOADED);
      const codes = [PLAN, ...state.plan.journeys.map(({ id }) => id)];
      const planStatus = statusIn(state.states, PLAN).status;
      return {
        data: {
          ...{ run, document, chunk: name, status, reason, text },
          name: part.title ?? (template ? chunkFor(template, PLAN).title : 'Journeys and screens'),
          seen: saved && { revision: saved.revision, version: saved.version },
          ...{ made_from, saves: savesOf(saved), answers: part.answers, answers_version: row?.version ?? 0 },
          before: part.isPlan || planStatus === 'validated' ? null : { chunk: PLAN, status: planStatus },
          next: codes[codes.indexOf(name) + 1] ?? null,
          leads_to: [],
          notices: [
            ...place.notices,
            ...(template ? noticesOfText(state, part, made_from, status, template) : [NOT_LOADED_NOTICE]),
          ],
        },
        can: { prompt: allowed(why), save: allowed(why) },
      };
    },

    /**
     * For later stages (BR-DIS-07, BR-DIS-10): the same as the page gets, with what is missing as notices. Read each time, also of an
     * inactive run.
     */
    journeysOf(code, run) {
      const place = runs.placeOf(code, run);
      const data = shownJourneys(stateOf(code, run, place), code, run);
      const empty = data.journeys.filter(({ status }) => status === 'not_started').map(({ id }) => id);
      const outdated = [
        ...(data.plan.status === OUTDATED ? [PLAN] : []),
        ...data.journeys.filter(({ status }) => status === OUTDATED).map(({ id }) => id),
      ];
      const notices = [
        data.plan.status === 'not_started' && 'There is no plan of the journeys yet.',
        outdated.length > 0 && `${codesWith(outdated, 'needs', 'need')} regeneration.`,
        empty.length > 0 && `${codesWith(empty, 'has', 'have')} no text yet.`,
      ].filter(Boolean);
      return {
        ...data,
        notices: [...notices.map((text) => ({ kind: 'warn', text })), ...notPlannedNotices(data.not_planned)],
      };
    },
  };
}
