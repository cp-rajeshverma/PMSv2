// The form of a review: in which role, who decided, the comment, and the two decisions. It stands below the text and the checks, and is never in
// front of them.
import { ask } from '../../../../00_foundation/02_code/packages/browser/api.mjs';
import { field, noticePlace, startForm } from '../../../../00_foundation/02_code/packages/browser/form.mjs';
import { html, show } from '../../../../00_foundation/02_code/packages/browser/html.mjs';
import { say } from '../../../../00_foundation/02_code/packages/browser/message.mjs';
import { badge } from '../../../../00_foundation/02_code/packages/browser/status.mjs';
import { askWhatWaits } from '../../../../00_foundation/02_code/packages/browser/waits.mjs';
import { listOf } from '../../../../00_foundation/02_code/packages/browser/words.mjs';
import { isUnclear, textOfRefusal } from '../../../../02_run/02_code/sia/browser/pages.mjs';
import { decisionOf, waitingRole } from './decisions.mjs';
import { apiOfChunk } from './places.mjs';
import { bodyOf, choiceOf, problemsOf, saidAfter } from './values.mjs';

/** page: of chunk.mjs. */
export function decideCard({ loaded: { answer }, typed }) {
  const { data, can } = answer;
  const waits = data.status === 'in_review';
  const isOpen = waits || data.status === 'validated';
  return html`<section class="card" data-card="decide"><h2>3. ${waits ? 'Decide' : 'Decisions'}</h2>
    <ul class="list" data-roles>${data.roles.map(
      (role) =>
        html`<li data-role="${role.role}">${role.review ? decisionOf(role.review) : html`${badge('in_review', waits ? 'Waits' : 'Not decided')} ${waitingRole(role)}`}</li>`,
    )}</ul>${
      can.send_back.ok
        ? html`<div data-decide class="under">${formOf(answer, typed)}</div>`
        : html`${isOpen && html`<p class="muted under" data-why>${can.send_back.why}</p>`}${typed.comment && keptComment(typed.comment)}`
    }</section>`;
}

/** RULE-REV-11: the comment is not lost when nobody can decide any more. */
const keptComment = (comment) => html`<div class="under" data-kept><h3>Your comment</h3><div data-text>${comment}</div>
  <div class="row"><button type="button" data-discard>Discard</button><span class="small muted">It was not sent, and stays in this browser for 7 days.</span></div></div>`;

const roleHint = ({ role, hasDecided }) =>
  `${role.is_mine ? 'This is your own role.' : 'This is not your role. SIA records that you entered it.'}${
    hasDecided ? ' It has validated this chunk, so it can only be sent back.' : ''
  }`;
const personHint = ({ people }) =>
  `${
    people.length > 0
      ? `${listOf(people)} ${people.length === 1 ? 'has' : 'have'} this role.`
      : 'Nobody in this project has this role. A project admin can give it to somebody.'
  } Everybody can read both names later.`;

function formOf({ data, can }, typed) {
  const choice = choiceOf(data.roles, typed);
  const { role, hasDecided, person } = choice;
  return html`<form novalidate><div class="two"><div class="field"><label for="role">Decide as</label>
      <select id="role" name="role" aria-describedby="role-hint">${data.roles.map(
        ({ role: code, name }) =>
          html`<option value="${code}"${code === role.role && html` selected`}>${name}</option>`,
      )}</select><span class="hint" id="role-hint">${roleHint(choice)}</span></div>${
        !role.is_mine &&
        field({
          ...{ name: 'decided_by', label: 'Who decided?', value: person, autocomplete: 'off', hint: personHint(role) },
        })
      }</div>${
        data.saved?.is_me &&
        html`<div class="note info" data-own><div><b>You also wrote this text.</b> You can decide, and everybody can see it.</div></div>`
      }${field({
        ...{ name: 'comment', label: 'Comment', type: 'lines', value: typed.comment, autocomplete: 'off' },
        hint: 'Needed when you send it back: say what has to change.',
      })}${noticePlace}<div class="row">${
        !hasDecided &&
        html`<button class="primary" value="validated" data-decision="validated"${!can.validate.ok && html` disabled aria-describedby="validate-why"`}>Validate</button>`
      }<button class="danger" value="sent_back" data-decision="sent_back">Send back</button>${
        !hasDecided && !can.validate.ok && html`<span class="small muted" id="validate-why">${can.validate.why}</span>`
      }</div></form>`;
}

/** work: of chunk.mjs. */
export function startDeciding(work) {
  const { view, typed, page, keep } = work;
  const discard = view.querySelector('[data-discard]');
  if (discard)
    discard.onclick = () => {
      Object.assign(typed, { comment: '', person: undefined });
      keep();
      view.querySelector('[data-kept]').remove();
      view.querySelector('h1').focus({ preventScroll: true });
    };
  const place = view.querySelector('[data-decide]');
  if (!place) return;
  const { answer } = page.loaded;
  const start = () => {
    const form = place.querySelector('form');
    form.addEventListener('input', ({ target: { name, value } }) => {
      if (name === 'comment') typed.comment = value;
      if (name === 'decided_by') typed.person = value;
      if (name !== 'role') keep();
    });
    form.querySelector('#role').onchange = ({ target }) => {
      typed.role = target.value;
      typed.person = undefined; // another role is of somebody else
      keep();
      show(place, formOf(answer, typed));
      start();
      place.querySelector('#role').focus();
    };
    // Enter in the field with the name would press the first button, and nobody wanted to validate with it.
    form.addEventListener('keydown', (event) => {
      if (event.key === 'Enter' && event.target.tagName === 'INPUT') event.preventDefault();
    });
    startForm(place, { send: (_values, button) => decide(work, button.value) });
  };
  start();
}

const stays = (error) => {
  error.message += ' Your comment is still on this page.';
  return error;
};

async function decide(work, decision) {
  const { typed, page, place, isShown, showAnswer, reload } = work;
  const { data } = page.loaded.answer;
  const { role, person } = choiceOf(data.roles, typed);
  const given = { role, decision, person, comment: typed.comment };
  const fields = problemsOf({ ...given, isMine: role.is_mine });
  if (Object.keys(fields).length > 0) throw Object.assign(new Error(Object.values(fields)[0]), { fields });
  let next;
  try {
    next = await ask(`${apiOfChunk(place)}/review`, bodyOf(data, given));
  } catch (error) {
    if (!isShown()) throw error;
    if (error.status === 401 || error.code === 'other_person' || isUnclear(error)) throw stays(error);
    const wrong = error.fields ?? {};
    // The role was taken away meanwhile, and the form has no field for a name yet.
    const isHere = Object.keys(wrong).some((name) => name === 'comment' || (name === 'decided_by' && !role.is_mine));
    if (isHere) throw error;
    askWhatWaits(); // somebody else did something
    const said = Object.values(wrong)[0] ?? textOfRefusal(error);
    return reload(typed.comment ? `${said} Your comment is still here.` : said);
  }
  page.text.drop();
  askWhatWaits();
  say(saidAfter(next.data, decision, role.role));
  if (isShown()) showAnswer(next);
}
