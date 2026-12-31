// The browsers that the tests use, and where they are.
import { existsSync } from 'node:fs';

const PLACES = {
  Edge: [
    'C:/Program Files (x86)/Microsoft/Edge/Application/msedge.exe',
    'C:/Program Files/Microsoft/Edge/Application/msedge.exe',
    '/usr/bin/microsoft-edge',
  ],
  Chrome: ['C:/Program Files/Google/Chrome/Application/chrome.exe', '/usr/bin/google-chrome'],
};
/** The file of each, or undefined when it is not installed. */
export const BROWSERS = new Map(
  Object.entries(PLACES).map(([name, files]) => [name, files.find((one) => existsSync(one))]),
);
