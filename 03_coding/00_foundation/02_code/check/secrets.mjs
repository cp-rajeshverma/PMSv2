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
const AS_TEXT = [
  'a password or key as text',
  /(password|passwd|secret|api[_-]?key|access[_-]?token)["']?\s*[:=]\s*(["'])[^"'\s]{8,}\2/i,
];
// Installed tools explain sign-in with invented passwords. Real keys are looked for there too.
const INSTALLED = /^(_bmad|\.claude|\.agents)\//;

export function secrets({ root, files }) {
  return files.flatMap((file) => {
    if (/^\.env(\.|$)/.test(basename(file)))
      return [`S05-8 ${file} holds settings and does not belong in the repository`];
    const content = readFileSync(join(root, file));
    if (content.includes(0)) return []; // not text
    const kinds = INSTALLED.test(file) ? KINDS : [...KINDS, AS_TEXT];
    return content
      .toString('utf8')
      .split('\n')
      .flatMap((line, index) => {
        const kind = kinds.find(([, pattern]) => pattern.test(line));
        return kind ? [`S05-8 ${file}:${index + 1} looks like ${kind[0]}`] : [];
      });
  });
}
