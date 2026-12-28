// The only code that stores something in the browser (AD-12, ADR-004). For now only settings of the page.
import { LowSync } from 'lowdb';
import { LocalStorage } from 'lowdb/browser';

const NAME = 'settings';
const store = open();
let unsaved = {}; // what could not be stored. It counts until the page is closed

function open() {
  try {
    return new LowSync(new LocalStorage(NAME), {});
  } catch {
    return undefined; // the browser forbids it
  }
}

/** Read again each time, because another tab can have changed something. What cannot be read counts as empty. */
function stored() {
  try {
    store.data = {};
    store.read();
    const { data } = store;
    if (typeof data === 'object' && !Array.isArray(data)) return data;
  } catch {}
  return {};
}

export const setting = (name) => ({ ...stored(), ...unsaved })[name];
export function keepSetting(name, value) {
  try {
    store.data = { ...stored(), [name]: value };
    store.write();
    delete unsaved[name];
  } catch {
    unsaved = { ...unsaved, [name]: value }; // the storage is full or forbidden. The page works on
  }
}
