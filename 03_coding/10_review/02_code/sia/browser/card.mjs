// The card "Review" on the page of every chunk (REV-01, REV-03): sending it for review, and how far it is. The page belongs to 02_run, which
// does not know this module, so the start hands these functions over (S01-4).
import { ask } from '../../../../00_foundation/02_code/packages/browser/api.mjs';
import { html } from '../../../../00_foundation/02_code/packages/browser/html.mjs';
import { say } from '../../../../00_foundation/02_code/packages/browser/message.mjs';
import { waitingRole } from './decisions.mjs';
import { apiOfChunk, reviewAddress } from './places.mjs';
import { inSentence, rolesText, whyNotSent } from './words.mjs';

const has = (names) => (names.length === 1 ? 'has' : 'have');

/** What the card says in each status. review: of readChunkReview, with its place. */
const INSIDE = {
  draft(review, state) {
    const names = review.data.roles.map(({ name }) => name);
    const why = whyNotSent(review, state);
    return html`<p>${rolesText(names)} ${has(names)} to validate it. It counts only then.</p>
      <div class="row under"><button type="button" data-send-review${why && html` disabled aria-describedby="send-why"`}>Send for review</button>${
        why && html`<span class="small muted" id="send-why">${why}</span>`
      }</div>`;
  },
  in_review({ data: { roles } }) {
    const left = roles.filter(({ review }) => review === null);
    return html`<p>It waits for: ${left.map((role, index) => html`${index > 0 && ', '}${waitingRole(role)}`)}. A new save makes it a draft again, and decisions that were made already do not count for the new text.</p>`;
  },
  validated({ data: { roles } }) {
    const made = roles.flatMap(({ name, review }) =>
      review
        ? [`${review.decided_by}, ${inSentence(name)}${review.entered_by && `, entered by ${review.entered_by}`}`]
        : [],
    );
    return html`<p>${made.length > 0 ? `Validated by ${made.join('; ')}.` : 'This chunk is validated.'}</p>`;
  },
  rework: () =>
    html`<p>It was sent back. Save a new text, then send it again. When the text is still right, save it as it is.</p>`,
  needs_regeneration: () => html`<p>It can be sent for review after it was saved again.</p>`,
};
const LINKS = { in_review: 'Open the review', validated: 'See who decided', rework: 'See what was said' };

function insideOf(review, state) {
  if (!review) return html`<p class="muted">It can be sent for review once it has a text.</p>`;
  if (review.problem)
    return html`<p class="muted">How far the review is could not be loaded. ${review.problem} It is asked for again when you come back to this page.</p>`;
  const { place, data } = review;
  const link = LINKS[data.status];
  return html`${INSIDE[data.status]?.(review, state)}${
    link &&
    html`<p class="under"><a class="btn" href="${reviewAddress(place.code, place.run, place.document, place.chunk)}">${link}</a></p>`
  }`;
}

/** place: { code, run, document, chunk }, of a chunk with a text. */
export const reviewWays = {
  /** asking: instead of ask, when the page asks by itself. It never fails: the page of a chunk works without the card. */
  read: (place, asking = ask) =>
    asking(`${apiOfChunk(place)}/review`).then(
      (answer) => ({ ...answer, place }),
      ({ message }) => ({ problem: message }),
    ),

  /** review: of read, or undefined while the chunk has no text. state: { isUnsaved: a typed text is not saved, isOther: the page shows an
   * earlier text }. */
  card: (review, state) =>
    html`<section class="card" data-card="review"><h2>Review</h2>${insideOf(review, state)}<div role="alert" data-not-sent></div></section>`,

  /** After "Send for review". version: of the chunk that the page shows. Throws what the server said. */
  async send({ place }, version) {
    const { data } = await ask(`${apiOfChunk(place)}/send-for-review`, { version });
    const names = data.roles.map(({ name }) => name);
    say(`Sent for review. ${rolesText(names)} ${has(names)} to decide.`);
  },
};
