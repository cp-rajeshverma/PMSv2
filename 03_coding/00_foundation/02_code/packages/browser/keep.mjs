// The only code that stores something in the browser (AD-12, ADR-004): settings, and text that is not saved yet.
import { LowSync } from 'lowdb';
import { LocalStorage } from 'lowdb/browser';

const DAY = 24 * 60 * 60 * 1000; // milliseconds
const DAYS = 7;

/** empty: what counts when nothing is stored, and when it cannot be read. */
function storeOf(name, empty, isRight) {
  let store;
  try {
    store = new LowSync(new LocalStorage(name), empty);
  } catch {} // the browser forbids it
  return {
    /** Read again each time, because another tab can have changed something. */
    read() {
      try {
        store.data = empty;
        store.read();
        if (isRight(store.data)) return store.data;
      } catch {}
      return empty;
    },
    /** Throws when the storage is full or forbidden. */
    write(data) {
      store.data = data;
      store.write();
    },
  };
}

const settings = storeOf('settings', {}, (data) => typeof data === 'object' && !Array.isArray(data));
let unsaved = {}; // settings that could not be stored. They count until the page is closed

export const setting = (name) => ({ ...settings.read(), ...unsaved })[name];
export function keepSetting(name, value) {
  try {
    settings.write({ ...settings.read(), [name]: value });
    delete unsaved[name];
  } catch {
    unsaved = { ...unsaved, [name]: value }; // the page works on
  }
}

/** [{ person: a code, item: what it belongs to, name: for people, at, stamp: of this writing, value }] */
const store = storeOf('texts', [], Array.isArray);
/** Without what is older than 7 days, also of other people. A time in the future comes from a wrong clock. */
const texts = () =>
  store.read().filter((text) => {
    const age = Date.now() - Date.parse(text?.at);
    return typeof text?.stamp === 'string' && typeof text.name === 'string' && age < DAYS * DAY && age > -DAY;
  });
const change = (work) => {
  try {
    store.write(work(texts()));
    return true;
  } catch {
    return false;
  }
};
const isOf = (person, item) => (text) => text.person === person && text.item === item;

export const keptText = (person, item) => texts().find(isOf(person, item));
export const keptTexts = (person) => texts().filter((text) => text.person === person);
/** In place of an earlier one of the same item. Gives what was stored, or undefined when the browser refused it. */
export function keepText(person, item, { name, value }) {
  const text = { person, item, name, value, at: new Date().toISOString(), stamp: crypto.randomUUID() };
  const others = (list) => list.filter((one) => !isOf(person, item)(one));
  return change((list) => [...others(list), text]) ? text : undefined;
}
/** Only the one with this stamp: another tab can have stored a newer one. */
export const removeText = (stamp) => change((list) => list.filter((text) => text.stamp !== stamp));
export const removeTexts = (person) => change((list) => list.filter((text) => text.person !== person));

// With every page that is opened, also the one for signing in.
if (store.read().length !== texts().length) change((list) => list);
