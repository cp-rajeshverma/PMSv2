// How a decision and a role look, the same on both pages of the reviews.
import { html } from '../../../../00_foundation/02_code/packages/browser/html.mjs';
import { badge } from '../../../../00_foundation/02_code/packages/browser/status.mjs';
import { timeOf } from '../../../../00_foundation/02_code/packages/browser/time.mjs';
import { listOf } from '../../../../00_foundation/02_code/packages/browser/words.mjs';
import { inSentence } from './words.mjs';

const LOOKS = { validated: ['validated', 'Validated'], sent_back: ['rework', 'Sent back'] };
/** RULE-REV-07: who decided and who entered it always stand together. */
export const decisionOf = ({ decision, decided_by: who, entered_by: by, is_own_text: isOwn, role, comment, at }) =>
  html`${badge(...LOOKS[decision])} ${who}, ${inSentence(role)}, ${timeOf(at)}${by && `, entered by ${by}`}.${
    isOwn && ` ${by || who} also wrote this text.`
  }${comment && html`<div data-comment>"${comment}"</div>`}`;

/** A role that still has to decide, with who has it. */
export const waitingRole = ({ name, people }) =>
  people.length > 0 ? html`${name} (${listOf(people)})` : html`${name} <span class="tag">Nobody has this role</span>`;
