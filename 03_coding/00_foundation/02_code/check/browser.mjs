// Code for browsers: S11-2, S11-9, S05-6, S05-7, AD-12, and nothing of the server in it (AD-3).
import { readFileSync } from 'node:fs';
import { join, posix } from 'node:path';
import { importsOf } from './borders.mjs';

const BROWSER = /^03_coding\/(\d\d_[^/]+\/02_code\/(?:sia|ram|packages))\/browser\/.*\.(m?js|css|html|svg)$/;
const OURS = '03_coding/00_foundation/02_code/packages/browser/';
const THEME = [`${OURS}tokens.css`, `${OURS}layout.css`]; // compared with the mockup
/**
 * Pure functions that read a text, for the server and for browsers: what a person sees as a table is what the next stage reads as one
 * (10_review). They use nothing but each other, and a page gets only the functions that it uses.
 */
const SHARED = ['tables.mjs', 'text.mjs'].map((name) => OURS.replace('browser/', name));
const PACKAGES = { lowdb: `${OURS}keep.mjs` }; // which file may use it (ADR-004)
// Also behind code. An address has the same sign after a colon.
const COMMENTS = /\/\*[\s\S]*?\*\/|(?<=^|\s)\/\/.*$/gm;
const SVG = 'http://www.w3.org/2000/svg'; // only a name, nothing is loaded from there

/** What must not be there, what it breaks, and the only file that may have it. */
const FORBIDDEN = [
  [
    /\b(?:localStorage|sessionStorage|indexedDB|cookieStore)\b|\bcaches\s*\.|\bdocument\s*\.\s*cookie\b|\bcookie\b[^=\n]*\}\s*=\s*document\b/,
    'AD-12 only keep.mjs stores something in the browser',
    'keep.mjs',
  ],
  [
    /\b(?:innerHTML|outerHTML|insertAdjacentHTML|setHTMLUnsafe|createContextualFragment|parseFromString|srcdoc)\b|\bdocument\s*\.\s*write/,
    'S05-6 only html.mjs makes HTML from text',
    'html.mjs',
  ],
  [
    /<[a-z][^<>]*\sstyle\s*=|<style\b|\bcssText\b|\.style\b|setAttribute\(\s*['"`]style/i,
    'S05-7 a style belongs into a class. The content security policy does not allow it inside HTML',
  ],
  [
    /<[a-z][^<>]*\son[a-z]+\s*=|<script\b|setAttribute\(\s*['"`]on/i,
    'S05-7 a script inside HTML is not allowed by the content security policy',
  ],
  [/\beval\s*\(|\bnew\s+Function\b/, 'S05-7 text must not become a script'],
  [/\b(?:https?|wss?):\/\/|["'`(]\/\/[a-z0-9]/i, 'S11-9 nothing is loaded from another address'],
];
const COLOUR = /["'`]#(?:[0-9a-f]{6}|[0-9a-f]{8})["'`]|\b(?:rgba?|hsla?|hwb|lab|lch|oklab|oklch|color)\(/i;
const STYLE_WITH_COLOUR =
  /(?:^|[{;\s])(?:color|background|background-color|border-color|outline-color|fill|stroke)\s*:\s*([^;}]+)/gi;
const FROM_THEME = /^(?:var\(--[\w-]+\)|none|transparent|currentcolor|inherit)$/i;
const hasColour = (file, text) =>
  file.endsWith('.css')
    ? /#[0-9a-f]{3,8}\b/i.test(text) ||
      COLOUR.test(text) ||
      [...text.matchAll(STYLE_WITH_COLOUR)].some(([, value]) => !FROM_THEME.test(value.trim()))
    : COLOUR.test(text);

export function browserCode({ root, files }) {
  return files
    .filter((file) => /\.m?js$/.test(file) || BROWSER.test(file))
    .filter((file) => file.startsWith('03_coding/') && !file.includes('/01_tests/'))
    .flatMap((file) => {
      const text = readFileSync(join(root, file), 'utf8').replace(COMMENTS, '').replaceAll(SVG, '');
      if (BROWSER.test(file)) return problemsIn(file, text);
      return SHARED.includes(file) ? usesMore(file, text) : usesBrowserCode(file, text);
    });
}

function problemsIn(file, text) {
  if (THEME.includes(file)) return [];
  const problems = FORBIDDEN.filter(([pattern, , door]) => pattern.test(text) && file !== `${OURS}${door}`).map(
    ([, problem]) => `${problem}: ${file}`,
  );
  // A picture has its own colours.
  if (!file.endsWith('.svg') && hasColour(file, text)) problems.push(`S11-2 a colour comes from the theme: ${file}`);
  for (const name of importsOf(text)) {
    const problem = importProblem(file, name);
    if (problem) problems.push(`${problem}: ${file} imports ${name}`);
  }
  return problems;
}

function importProblem(file, name) {
  if (!name.startsWith('.')) {
    const [packageName] = name.split('/');
    return PACKAGES[packageName] === file ? undefined : 'ADR-004 this package may not be used here';
  }
  const target = posix.join(posix.dirname(file), name);
  return BROWSER.test(target) || SHARED.includes(target) ? undefined : 'AD-3 browser code may use only browser code';
}

function usesMore(file, text) {
  return importsOf(text)
    .filter((name) => !name.startsWith('.') || !SHARED.includes(posix.join(posix.dirname(file), name)))
    .map((name) => `AD-3 code that browsers get too may use nothing else: ${file} imports ${name}`);
}

function usesBrowserCode(file, text) {
  return importsOf(text)
    .filter((name) => name.startsWith('.') && BROWSER.test(posix.join(posix.dirname(file), name)))
    .map((name) => `AD-3 the server may not use browser code: ${file} imports ${name}`);
}
