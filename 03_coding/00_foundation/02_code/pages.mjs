// Makes the scripts, styles and HTML files that the server sends to browsers: minified, without source maps (AD-3).
// Usage: node 00_foundation/02_code/pages.mjs sia      for a start from the source. The build calls buildPages itself
import { existsSync, mkdirSync, readdirSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { basename, dirname, join, resolve } from 'node:path';
import { buildSync } from 'esbuild';

const CODE = '00_foundation/02_code';
const BROWSERS = ['chrome140', 'edge140', 'firefox140'];
const MOST_BYTES = 200_000; // scripts and styles of one page (S07-5)
const CLOSED = 'application/'; // the folder that needs a session

/**
 * Writes the HTML files and the folder "assets" into target. A new content has a new name, so browsers
 * may keep the files. An application without pages gets nothing.
 */
export function buildPages({ coding, app, target }) {
  const source = `${CODE}/${app}/browser`;
  if (!existsSync(join(coding, source))) return;
  const same = {
    absWorkingDir: resolve(coding),
    entryNames: '[dir]/[name]-[hash]',
    outdir: 'assets',
    loader: { '.svg': 'copy' },
    bundle: true,
    minify: true,
    format: 'esm',
    target: BROWSERS,
    legalComments: 'none', // the licences are in a file of their own
    metafile: true,
    write: false,
    logLevel: 'silent',
  };
  // Two builds, so that what everybody gets shares no part with what needs a session (AD-3).
  const everybody = buildSync({
    ...same,
    entryPoints: {
      first: `${CODE}/packages/browser/first.mjs`,
      'sign-in': `${source}/sign-in.mjs`,
      theme: `${CODE}/packages/browser/theme.css`,
      icon: `${source}/icon.svg`,
    },
  });
  // The pages of a capability that come with "import()" are a part of their own, which the browser loads when somebody opens one.
  const closed = buildSync({
    ...same,
    entryPoints: { [`${CLOSED}application`]: `${source}/application.mjs` },
    splitting: true,
    chunkNames: `${CLOSED}[name]-[hash]`,
  });
  const filesOf = ({ outputFiles }, folder) =>
    outputFiles.map(({ path, contents }) => ({ contents, name: basename(path), folder }));
  const files = [...filesOf(everybody, 'assets'), ...filesOf(closed, `assets/${CLOSED.slice(0, -1)}`)];
  const find = (start) => files.find(({ name }) => name.startsWith(`${start}-`));
  const [first, signIn, application, theme, icon] = ['first', 'sign-in', 'application', 'theme', 'icon'].map(find);
  refuseClosedCode(app, everybody.metafile);
  const inputs = [everybody, closed].flatMap(({ metafile }) => Object.keys(metafile.inputs));
  const licences = licencesOf(coding, [...new Set(inputs)]);
  for (const { name, size: ofScripts } of [
    { name: signIn.name, size: signIn.contents.length },
    { name: application.name, size: largestPage(closed.metafile) },
  ]) {
    const size = ofScripts + first.contents.length + theme.contents.length;
    if (size > MOST_BYTES) throw new Error(`S07-5 ${name} and the styles have ${size} bytes, more than 200 KB`);
  }

  rmSync(target, { recursive: true, force: true });
  mkdirSync(join(target, 'assets/application'), { recursive: true });
  for (const { folder, name, contents } of files) writeFileSync(join(target, folder, name), contents);
  const write = (name, more) => {
    const parts = { app, first: first.name, theme: theme.name, icon: icon.name, ...more };
    writeFileSync(join(target, `${name}.html`), documentOf(parts));
  };
  const content = waitingPage(app.toUpperCase());
  write('sign-in', { script: `${signIn.folder}/${signIn.name}`, content });
  write('application', { script: `${application.folder}/${application.name}`, content });
  for (const [name, problem] of Object.entries(PROBLEMS))
    write(name, { title: problem[0], content: problemPage(problem) });
  writeFileSync(join(target, 'licences.txt'), licences);
}

/** The bytes of the scripts that one page needs at most: those of the frame, and the largest part that comes later (S07-5). */
function largestPage({ outputs }) {
  /** A script with everything that it loads at once. */
  const withParts = (name, found = new Set()) => {
    if (found.has(name)) return found;
    found.add(name);
    for (const { path, kind } of outputs[name].imports) if (kind === 'import-statement') withParts(path, found);
    return found;
  };
  const [frame] = Object.keys(outputs).filter((name) => outputs[name].entryPoint?.endsWith('/application.mjs'));
  const atOnce = withParts(frame);
  const bytesOf = (names) => names.reduce((sum, name) => sum + outputs[name].bytes, 0);
  const later = Object.keys(outputs).filter((name) => outputs[name].entryPoint && name !== frame);
  const sizes = later.map((name) => bytesOf([...withParts(name)].filter((one) => !atOnce.has(one))));
  return bytesOf([...atOnce]) + Math.max(0, ...sizes);
}

/**
 * For a person who gets no page. Without a script, so that they work in any case. The last text is a link to the first
 * page. After an error there is none: it would lose the part after "#", for example of an invitation.
 */
const PROBLEMS = {
  'not-found': [
    'This page does not exist',
    'The address may be old, or there is a mistake in it.',
    'Go to the first page',
  ],
  failed: ['This page cannot be shown at the moment', 'Nothing you saved is lost. Reload this page in a minute.'],
};
const problemPage = ([title, text, link]) =>
  `<main class="problem"><h1>${title}</h1><p>${text}</p>${link ? `<a class="btn" href="/">${link}</a>` : ''}</main>`;
const waitingPage = (name) => `<noscript>${name} needs JavaScript. Switch it on for this page.</noscript>
<div class="waiting"><div class="skel"></div><div class="skel"></div><div class="skel"></div>
<p>${name} is loading. If nothing happens, reload this page.</p></div>`;

/** content: of the page. script: left out when it needs none. The first script only sets light or dark. */
const documentOf = ({ app, title, first, theme, icon, script, content }) => `<!doctype html>
<html lang="en">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1">
<meta name="color-scheme" content="light dark">
<title>${title ? `${title} · ` : ''}${app.toUpperCase()}</title>
<link rel="icon" href="/assets/${icon}" type="image/svg+xml">
<link rel="stylesheet" href="/assets/${theme}">
<script src="/assets/${first}"></script>
${script ? `<script type="module" src="/${script}"></script>\n` : ''}</head>
<body>${content}</body>
</html>
`;

/**
 * Everybody gets the script for signing in, so nothing of the application may be in it (AD-3). A capability has its pages
 * before sign-in in the folder browser/sign-in.
 */
function refuseClosedCode(app, { outputs }) {
  const [, { inputs }] = Object.entries(outputs).find(([name]) => /\/sign-in-[^/]+$/.test(name));
  const open = new RegExp(
    `(^|/)node_modules/|^${CODE}/packages/browser/|^${CODE}/${app}/browser/sign-in\\.mjs$|/browser/sign-in/`,
  );
  const closed = Object.keys(inputs).find((file) => !open.test(file));
  if (closed) throw new Error(`AD-3 the script for signing in may not contain ${closed}`);
}

/** Packages whose code is in the scripts. Their licences ask for the text to go along. */
function licencesOf(coding, inputs) {
  // A package can have packages of its own, so the last one counts.
  const folders = inputs.map((file) => /^.*(?:^|\/)node_modules\/(?:@[^/]+\/)?[^/]+/.exec(file)?.[0]).filter(Boolean);
  return [...new Set(folders)]
    .sort()
    .map((folder) => {
      const file = readdirSync(resolve(coding, folder)).find((name) => /^licen[cs]e/i.test(name));
      const name = folder.split('node_modules/').at(-1);
      if (!file) throw new Error(`${name} is in the pages, but has no licence`);
      return `${name}\n\n${readFileSync(resolve(coding, folder, file), 'utf8').trim()}\n`;
    })
    .join('\n\n');
}

if (import.meta.main) {
  const [app] = process.argv.slice(2);
  if (!['sia', 'ram'].includes(app)) throw new Error(`"${app}" is not an application. Choose sia or ram`);
  const coding = resolve(import.meta.dirname, '../..');
  buildPages({ coding, app, target: join(dirname(import.meta.filename), app, 'pages') });
}
