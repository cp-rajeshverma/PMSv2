// Text that a person typed and did not save yet. It comes back after a reload or a closed tab (AD-12).
import { openDialog } from './dialog.mjs';
import { html } from './html.mjs';
import { keepText, keptText, keptTexts, removeText, removeTexts } from './keep.mjs';

let person;
let open; // the text of the page that is shown
let question; // about leaving, while it is there
const tabs = new BroadcastChannel('signed-out'); // to the other tabs of this application, stores nothing

/**
 * code: of the person to whom this page belongs. Another person in the same browser never gets this text.
 * signedOut: what happens when this person signs out in another tab. The text of this one is deleted too then.
 */
export function startUnsaved(code, { signedOut }) {
  person = code;
  tabs.onmessage = ({ data }) => {
    if (data !== person) return;
    if (open) open.isUnsaved = false;
    signedOut();
  };
  // What is stored comes back, so nothing is lost and nobody is asked.
  addEventListener('beforeunload', (event) => {
    if (open?.isUnsaved && !open.isStored()) event.preventDefault();
  });
}

/**
 * The text of one page. item: what it belongs to, for example project/SDC.
 * Gives { earlier: { at, value } from before, or undefined, open, keep, drop }.
 * mayWait: set after "open" when nobody can save the text now. Then leaving asks only while the storage does not have it.
 */
export function textOf(item) {
  let stored = keptText(person, item);
  let isCurrent = stored !== undefined; // the storage has what the page shows
  const text = {
    earlier: stored,
    name: stored?.name ?? '',
    isUnsaved: false,
    mayWait: false,
    /** Once its page is shown. isUnsaved: leaving the page asks first. */
    open({ isUnsaved }) {
      Object.assign(text, { isUnsaved, mayWait: false });
      open = text;
    },
    /** With every change. name: how a person knows it. Empty when nobody typed it: then signing out does not ask about it. */
    keep(name, value) {
      const now = keepText(person, item, { name, value });
      isCurrent = now !== undefined;
      stored = now ?? stored;
      Object.assign(text, { name, isUnsaved: true });
    },
    /** It is saved, or not wanted any more. */
    drop() {
      if (stored) removeText(stored.stamp);
      stored = undefined;
      isCurrent = false;
      text.isUnsaved = false;
      question?.abort(); // it was saved while the question was there
    },
    isStored: () => isCurrent && keptText(person, item)?.stamp === stored.stamp,
  };
  return text;
}

/** For the frame: another page was chosen. */
export const leaving = {
  isAsked: () => open?.isUnsaved === true && !(open.mayWait && open.isStored()),
  /** Gives true when the person wants to leave. The text is deleted then. Also when it was saved meanwhile. */
  async ask() {
    const text = open;
    question = new AbortController();
    const isConfirmed = await openDialog({
      title: 'Leave without saving?',
      content: html`<p>Your changes on this page are not saved and will be lost.</p>`,
      confirm: 'Leave without saving',
      isDanger: true,
      async send() {
        question = undefined;
        text.drop();
      },
      signal: question.signal,
    });
    question = undefined;
    return isConfirmed || !text.isUnsaved;
  },
};

/** For signing out: the names of everything that this person has not saved, also in other tabs. */
export function unsavedNames() {
  const names = keptTexts(person).map(({ name }) => name);
  return (open?.isUnsaved && !open.isStored() ? [...names, open.name] : names).filter(Boolean);
}
export function forgetUnsaved() {
  if (open) open.isUnsaved = false;
  removeTexts(person);
  tabs.postMessage(person);
}
