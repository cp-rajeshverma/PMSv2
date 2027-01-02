// The card "Review" on the page of a chunk, between its text and the save pair. What it says belongs to 10_review, which is built later, so
// the start hands it over (S01-4). The same in every stage, see chunk-page.mjs.
import { noticeOf } from '../../../../00_foundation/02_code/packages/browser/form.mjs';
import { html, show } from '../../../../00_foundation/02_code/packages/browser/html.mjs';
import { askWhatWaits } from '../../../../00_foundation/02_code/packages/browser/waits.mjs';
import { isUnclear, textOf } from './switch.mjs';

let ways;
/**
 * given: { read(place, asking): the review of a chunk with a text, card(review, isUnsaved): the card, send(review): sends the chunk for
 * review }. place: { code, run, document, chunk }.
 */
export const useReviews = (given) => {
  ways = given;
};

/** loaded: of the page, with the review of its chunk. A chunk without a text has none. asking: when the page asks by itself. */
export async function withReview({ code, run }, loaded, asking) {
  const data = loaded.answer?.data;
  if (!ways || !data || data.text === null) return loaded;
  const place = { code, run, document: data.document, chunk: data.chunk };
  return { ...loaded, review: await ways.read(place, asking) };
}
/** Somebody decided, or can do something else by now. Of no use while one of the two could not be read. */
export const isOtherReview = ({ review: now }, { review: before }) =>
  now !== undefined && !now.problem && JSON.stringify(now) !== JSON.stringify(before);

const inside = ({ review }, { draft }) => ways.card(review, draft !== undefined);
export const reviewCard = ({ loaded }, state) => ways && html`<div data-review>${inside(loaded, state)}</div>`;

/** work: see chunk-page.mjs. */
export function startReview(work) {
  const { view, state, page, isShown, reload } = work;
  const place = view.querySelector('[data-review]');
  if (!place) return;
  let shown = String(inside(page.loaded, state));
  /** With every change of the text. The keyboard is in the text then, so the card can be another one. */
  work.showReview = () => {
    const next = inside(page.loaded, state);
    if (String(next) === shown) return;
    shown = String(next);
    show(place, next);
  };
  let isSending = false;
  place.onclick = async ({ target }) => {
    if (!target.closest('[data-send-review]') || isSending) return;
    isSending = true;
    try {
      await ways.send(page.loaded.review);
      askWhatWaits();
      if (isShown()) reload();
    } catch (error) {
      if (!isShown()) return;
      isSending = false;
      // Nobody knows whether it was sent. The same again is the same.
      const isOpen = error.status === 401 || error.code === 'other_person' || isUnclear(error);
      if (!isOpen) {
        askWhatWaits(); // somebody else did something
        return reload(textOf(error));
      }
      show(place.querySelector('[data-not-sent]'), noticeOf(error.message));
    }
  };
}
