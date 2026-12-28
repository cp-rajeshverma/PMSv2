// Light or dark, and the colour theme. Both are remembered (DESIGN.md, colour themes).
import { keepSetting, setting } from './keep.mjs';

/** The first is the default. */
export const PALETTES = { blue: 'Blue', teal: 'Teal', plum: 'Plum', slate: 'Slate' };

const page = document.documentElement;
const systemIsDark = matchMedia('(prefers-color-scheme: dark)');

function apply() {
  const chosen = setting('theme');
  const usual = systemIsDark.matches ? 'dark' : 'light';
  page.dataset.theme = ['light', 'dark'].includes(chosen) ? chosen : usual;
  page.dataset.palette = palette();
}
export const palette = () => (Object.hasOwn(PALETTES, setting('palette') ?? '') ? setting('palette') : 'blue');

/** Until a person chooses, it follows the system, also while the page is open. */
export function startLook() {
  apply();
  systemIsDark.addEventListener('change', apply);
}
export function switchTheme() {
  keepSetting('theme', page.dataset.theme === 'dark' ? 'light' : 'dark');
  apply();
}
export function choosePalette(name) {
  keepSetting('palette', name);
  apply();
}
