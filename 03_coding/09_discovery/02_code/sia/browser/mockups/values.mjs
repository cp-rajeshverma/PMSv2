// What the pages of the mockups decide, as plain values. Nothing here knows the page. Whether a text only shows is decided by the server
// (RULE-DIS-34), and how it is shown too (RULE-DIS-35).

/**
 * What the page keeps of a check of this text: the key with which it can be looked at, or null. Half an answer has no text, and changes
 * nothing. answer: of checkMockupAnswer.
 */
export const previewOf = ({ data: { preview } }, text) => (text === '' ? {} : { preview: { of: text, key: preview } });

/**
 * What the frame has: { is: saved }, { is: preview, key }, or nothing of it: { is: refused }, because it does more than show, or { is: unseen },
 * because nobody checked exactly this text. undefined: there is no text at all. state: see drafted.mjs of 02_run. data: of readMockup.
 */
export function shownMockup({ draft, preview }, { text }) {
  if (!draft) return text === null ? undefined : { is: 'saved' };
  if (preview?.of !== draft.text) return { is: 'unseen' };
  return typeof preview.key === 'string' ? { is: 'preview', key: preview.key } : { is: 'refused' };
}

/** Whether the frame, made for this, has another text than the one that is written now. */
export function isOlder(shown, state, data) {
  const now = shownMockup(state, data);
  return now?.is !== shown.is || now.key !== shown.key;
}

/** look: { theme, palette } of the page. shown: saved or preview, of shownMockup. */
export const frameAddress = ({ code, run, screen }, { theme, palette }, { key }) =>
  `/api/v1/projects/${code}/runs/${run}/mockups/${screen}/page?${new URLSearchParams({ theme, palette, ...(key ? { preview: key } : {}) })}`;

/** screens: of readJourneys. */
export function leadsToText({ action, screen }, screens) {
  const name = screens.find(({ id }) => id === screen)?.name ?? '';
  return { action, screen, words: screen === null ? 'Stays on this screen' : `${screen} ${name}`.trim() };
}

const NO_MOCKUP = 'not_started';
/**
 * The steps of a journey for walking through: [{ person, application, requirements, shows: mockup, text or background, screen: of
 * readJourneys, or undefined in the background }], or undefined when the plan does not have the journey.
 */
export function stepsOf({ journeys, screens }, journey) {
  return journeys
    .find(({ id }) => id === journey)
    ?.steps.map(({ screen: id, ...step }) => {
      if (id === null) return { ...step, shows: 'background', screen: undefined };
      const screen = screens.find((one) => one.id === id) ?? { id, name: '', summary: null, mockup: undefined };
      return { ...step, shows: (screen.mockup?.status ?? NO_MOCKUP) === NO_MOCKUP ? 'text' : 'mockup', screen };
    });
}
