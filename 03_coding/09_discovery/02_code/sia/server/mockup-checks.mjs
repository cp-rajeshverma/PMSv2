// The checks of a mockup (RULE-DIS-34, RULE-DIS-36 to 38). One function for a pasted answer, a corrected text and the save. Pure functions.
import { toolsIn } from '../../../../00_foundation/02_code/packages/ai-tools.mjs';
import { dividingLineIn } from '../../../../00_foundation/02_code/packages/answer.mjs';
import {
  asChecks,
  assumedIn,
  leftFromTemplate,
  quoted,
  tooLong,
} from '../../../../00_foundation/02_code/packages/chunk-text.mjs';
import { keyOf, saysSomething } from '../../../../00_foundation/02_code/packages/text.mjs';
import { someOf } from '../../../../00_foundation/02_code/packages/words.mjs';
import { mockupIn } from './mockup-text.mjs';
import { countOf } from './words.mjs';

const EMAIL = /[\p{L}\p{N}._%+-]{1,64}@(?:[\p{L}\p{N}-]{1,63}\.){1,8}[\p{L}\p{N}-]{1,63}/gu;
const INVENTED = /(?:^|\.)example\.(?:com|org|net)$/i;
const SHOWS = 'It only shows: nothing in it can run, be loaded or be sent.';

const NOT_READ = { problems: [], says: () => false, unnamed: [], seen: '' };

/** Every name once, whatever its capital letters: another journey can name the same field. */
const namesOf = (names) => [...new Map(names.filter(saysSomething).map((name) => [keyOf(name), name])).values()];
const missingText = (names, what) =>
  names.length > 0 &&
  `The ${what}${names.length === 1 ? '' : 's'} ${someOf(names.map(quoted))} of the UX summary ${names.length === 1 ? 'is' : 'are'} not there.`;

/** "All 3 fields and 2 actions of the UX summary are there." */
function thereText(fields, actions) {
  const counted = Object.entries({ field: fields, action: actions }).filter(([, count]) => count > 0);
  const isMore = counted.some(([, count]) => count > 1);
  const names = counted.map(([name, count]) => countOf(count, name)).join(' and ');
  return `${isMore ? 'All ' : ''}${names} of the UX summary ${fields + actions === 1 ? 'is' : 'are'} there.`;
}

/**
 * given: { text: of cleanDraft, chunk: of the template, summary, additions: of screenOf, isOther, changes, warnings, own: see checksOfPlan }.
 * Gives { checks, isHarmless: whether the first wall lets it through, so that it can be looked at }.
 */
export function checksOfMockup({
  text,
  chunk,
  summary,
  additions,
  isOther = [],
  changes = [],
  warnings = [],
  own = '',
}) {
  const length = tooLong(text);
  const mockup = length ? NOT_READ : mockupIn(text); // it would only keep everybody waiting
  const all = [summary, ...additions].filter(Boolean);
  const fields = namesOf(all.flatMap((one) => one.fields.map(({ field }) => field)));
  const actions = namesOf(all.flatMap((one) => one.actions.map(({ action }) => action)));
  const [noField, noAction] = [fields, actions].map((names) => names.filter((name) => !mockup.says(name)));
  const dividing = dividingLineIn(text.split('\n'));
  const emails = [...new Set([...mockup.seen.matchAll(EMAIL)].map(([email]) => email))].filter(
    (email) => !INVENTED.test(email.split('@')[1]),
  );
  const blocking = [
    ...isOther,
    dividing && `The line "${dividing}" does not belong into the text. Take it out.`,
    length,
    ...mockup.problems,
  ].filter(Boolean);
  const isHarmless = !length && mockup.problems.length === 0;
  const isRead = mockup.code !== undefined && !mockup.isCut; // otherwise nobody knows what is missing
  const warning = [
    ...changes,
    ...warnings,
    ...(isRead
      ? [
          missingText(noField, 'field'),
          missingText(noAction, 'action'),
          ...mockup.unnamed.map(
            ({ element, line }) =>
              `The field "${element}" in line ${line} of the code has no label. People and screen readers do not know what it is for.`,
          ),
          ...emails.map(
            (email) => `${quoted(email)} is no invented email address. Use one that ends with example.com.`,
          ),
        ].filter(Boolean)
      : []),
    // Only what stands around the code of the template: its own elements are no places that somebody forgot to fill.
    ...leftFromTemplate(text, chunk.text.split('```')[0]),
    ...toolsIn(text, own),
    ...assumedIn(text),
  ];
  const passed = [
    isHarmless && SHOWS,
    isRead &&
      noField.length + noAction.length === 0 &&
      fields.length + actions.length > 0 &&
      thereText(fields.length, actions.length),
  ].filter(Boolean);
  return {
    checks: asChecks({ blocking, warning, passed }),
    isHarmless,
  };
}
