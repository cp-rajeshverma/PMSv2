// Documents: links lead somewhere (S12-7), and earlier applications are not mentioned (S12-2).
import { readFileSync } from 'node:fs';
import { join, posix } from 'node:path';

const NOT_OURS = /^(_bmad|\.claude|\.agents)\//;
const REFERENCE = /^docs\/(reference|legacy)\//;
// Written in two parts, so that this file does not contain the names itself.
const EARLIER = new RegExp(`\\b(${['S' + 'MD', 'P' + 'MS', '[Oo]ld ' + 'SIA'].join('|')})\\b`);

const LINKS = [
  /\]\(\s*<([^>]+)>/g, // [text](<a file.md>)
  /\]\(\s*([^)\s<]+)(?:\s+["'(][^)]*)?\)/g, // [text](file.md "title")
  /^\s*\[[^\]]+\]:\s*<?([^\s>]+)/g, // [1]: file.md
  /\b(?:href|src)=["']([^"']+)/g,
];

export function links({ root, files }) {
  // Compared with the names in Git, not on the disk: Windows takes B.md for b.md, Linux and GitHub do not.
  const known = new Set(
    files.flatMap((file) => file.split('/').map((_, index, steps) => steps.slice(0, index + 1).join('/'))),
  );
  const headings = new Map();
  const hasHeading = (file, wanted) => {
    if (!headings.has(file)) headings.set(file, headingsOf(readFileSync(join(root, file), 'utf8')));
    return headings.get(file).has(wanted);
  };
  return linesOf({ root, files }).flatMap(({ file, number, text }) =>
    LINKS.flatMap((form) => [...text.matchAll(form)].map((match) => match[1]))
      .filter((link) => !/^[a-z]+:/i.test(link))
      .filter((link) => {
        const [path, heading] = decoded(link).split('#');
        const target = path ? posix.join(posix.dirname(file), path).replace(/\/$/, '') : file;
        if (target !== '.' && !known.has(target)) return true;
        return Boolean(heading) && target.endsWith('.md') && !hasHeading(target, heading);
      })
      .map((link) => `S12-7 ${file}:${number} the link ${link} leads nowhere`),
  );
}

/** A link that is not written correctly stays as it is, and is then not found. */
function decoded(link) {
  try {
    return decodeURI(link);
  } catch {
    return link;
  }
}

export function earlierApplications({ root, files }) {
  return linesOf({ root, files: files.filter((file) => !REFERENCE.test(file)) })
    .filter(({ text }) => EARLIER.test(text))
    .map(({ file, number }) => `S12-2 ${file}:${number} mentions an earlier application`);
}

/** The lines of our documents, without code. */
function linesOf({ root, files }) {
  return files
    .filter((file) => file.endsWith('.md') && !NOT_OURS.test(file))
    .flatMap((file) =>
      withoutCode(readFileSync(join(root, file), 'utf8')).map((text, index) => ({ file, number: index + 1, text })),
    );
}

function withoutCode(markdown) {
  let inCode = false;
  return markdown.split(/\r?\n/).map((line) => {
    const border = /^\s*```/.test(line);
    if (border) inCode = !inCode;
    return border || inCode ? '' : line.replace(/`[^`]*`/g, '');
  });
}

/** The names that a web page gives to headings: "Speed & size" becomes speed--size, a repeat speed--size-1. */
function headingsOf(markdown) {
  const seen = new Map();
  const names = new Set();
  let inCode = false;
  for (const line of markdown.split(/\r?\n/)) {
    if (/^\s*```/.test(line)) inCode = !inCode;
    if (inCode || !/^#{1,6} /.test(line)) continue;
    const name = line
      .replace(/^#+ /, '')
      .replace(/\[([^\]]*)\]\([^)]*\)/g, '$1')
      .trim()
      .toLowerCase()
      .replace(/[^\p{L}\p{N}\s_-]/gu, '')
      .replace(/\s/g, '-');
    const repeats = seen.get(name) ?? 0;
    seen.set(name, repeats + 1);
    names.add(repeats ? `${name}-${repeats}` : name);
  }
  return names;
}
