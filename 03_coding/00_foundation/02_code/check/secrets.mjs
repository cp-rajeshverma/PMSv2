// Keys and passwords in the repository (S05-8). The message names the place, never the secret.
import { readFileSync } from 'node:fs';
import { basename, join } from 'node:path';

const KINDS = [
  ['a key of a model provider', /\bsk-[A-Za-z0-9_-]{20,}/],
  ['a GitHub key', /\b(gh[pousr]_[A-Za-z0-9]{30,}|github_pat_[A-Za-z0-9_]{30,})/],
  ['a cloud key', /\b(AKIA|ASIA)[A-Z0-9]{16}\b|\bAIza[A-Za-z0-9_-]{35}/],
  ['a Slack key', /\bxox[abprs]-[A-Za-z0-9-]{10,}/],
  ['a private key', /-----BEGIN [A-Z ]*PRIVATE KEY-----/],
];
// Only values with a digit count, because labels and messages have none. An invented password in a test has none either.
const NAME = '(?:password|passwd|secret|api[_-]?key|token)';
const AS_TEXT = [
  [
    'a password or key as text',
    new RegExp(`${NAME}["']?\\s*[:=]\\s*(["'\`])(?=[^"'\`\\s]*\\d)(?:(?!\\$\\{)[^"'\`\\s]){8,}\\1`, 'i'),
  ],
  ['an address with a password', /\b[a-z][a-z0-9+.-]*:\/\/[^\s/:@"'`$]*:(?=[^\s/@]*\d)[^\s/@"'`${}]{6,}@/i],
];
const IN_SETTINGS = [
  'a password or key in settings',
  new RegExp(`${NAME}\\s*[:=]\\s*(?=\\S*\\d)[^\\s"'\`{[$<][^\\s{}]{7,}\\s*(#.*)?$`, 'i'),
];
const SETTINGS_FILE = /\.(ya?ml|env|ini|conf|toml|properties)$|^\.env/;
// Installed tools explain sign-in with invented passwords. Real keys are looked for there too.
const INSTALLED = /^(_bmad|\.claude|\.agents)\//;

export function secrets({ root, files }) {
  return files.flatMap((file) => {
    const name = basename(file);
    if (/^\.env(\.|$)/.test(name) && name !== '.env.example') {
      return [`S05-8 ${file} holds settings and does not belong in the repository`];
    }
    const kinds = [...KINDS];
    if (!INSTALLED.test(file)) kinds.push(...AS_TEXT);
    if (!INSTALLED.test(file) && SETTINGS_FILE.test(name)) kinds.push(IN_SETTINGS);
    return textOf(readFileSync(join(root, file)))
      .split(/\r?\n/)
      .flatMap((line, index) => {
        const kind = kinds.find(([, pattern]) => pattern.test(line));
        return kind ? [`S05-8 ${file}:${index + 1} looks like ${kind[0]}`] : [];
      });
  });
}

/** Windows tools can write UTF-16. Pictures and other files that are not text are left out. */
function textOf(content) {
  if (content[0] === 0xff && content[1] === 0xfe) return content.toString('utf16le');
  return content.includes(0) ? '' : content.toString('utf8');
}
