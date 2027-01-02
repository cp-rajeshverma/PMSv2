// The second wall around a mockup (RULE-DIS-35): the page in which it is shown, and the headers with which nothing in it can run, be loaded
// or be sent. It trusts nothing that it gets, and does not know the first wall. Pure functions.
import { createHash } from 'node:crypto';
import theme from '../../../../00_foundation/02_code/packages/theme-tokens.json' with { type: 'json' };

/** As in the contract. The first is the usual one. */
const THEMES = ['light', 'dark'];
const PALETTES = ['blue', 'teal', 'plum', 'slate'];

/** What a mockup looks like. Its classes are those of mockup-text.mjs, its colours those of the theme (S11-2). */
const LOOK = `
body { margin: 0; padding: 16px; font: var(--fs-body)/1.5 var(--font); background: var(--panel); color: var(--ink); overflow-wrap: anywhere; }
h1 { font-size: 20px; margin: 0 0 12px; } h2 { font-size: var(--fs-section); margin: 16px 0 8px; } h3, h4 { font-size: var(--fs-body); margin: 12px 0 8px; }
p, ul, ol, dl, table, fieldset, details, hr { margin: 0 0 12px; }
label { display: block; margin: 0 0 12px; font-weight: 600; }
input, select, textarea { display: block; box-sizing: border-box; max-width: 100%; margin-top: 4px; padding: 6px 8px; font: inherit; font-weight: 400; border: 1px solid var(--line-strong); border-radius: var(--r-sm); background: var(--panel); color: var(--ink); }
textarea { width: 100%; }
input[type="checkbox"], input[type="radio"] { display: inline-block; margin: 0 6px 0 0; padding: 0; vertical-align: middle; accent-color: var(--accent); }
.tick { font-weight: 400; }
button { padding: 6px 12px; font: inherit; border: 1px solid var(--line-strong); border-radius: var(--r-md); background: var(--panel); color: var(--ink); }
button.main { border-color: var(--accent); background: var(--accent); color: var(--accent-ink); font-weight: 600; }
button:disabled { border-style: dashed; background: var(--none-soft); color: var(--muted); }
table { width: 100%; border-collapse: collapse; }
caption { text-align: left; font-weight: 600; margin-bottom: 4px; }
th, td { padding: 6px 8px; text-align: left; vertical-align: top; border-bottom: 1px solid var(--line); }
fieldset { padding: 12px; border: 1px solid var(--line); border-radius: var(--r-md); }
legend, dt, summary { font-weight: 600; } dd { margin: 0 0 8px; }
hr { border: 0; border-top: 1px solid var(--line); }
.hint { color: var(--muted); font-size: var(--fs-small); font-weight: 400; }
.row { display: flex; flex-wrap: wrap; align-items: center; gap: 8px 12px; margin-bottom: 12px; }
.two { display: grid; grid-template-columns: repeat(auto-fit, minmax(min(100%, 260px), 1fr)); gap: 0 16px; }
.card { margin-bottom: 16px; padding: 16px; border: 1px solid var(--line); border-radius: var(--r-lg); }
.tag { display: inline-block; padding: 0 6px; border: 1px solid var(--line-strong); border-radius: var(--r-sm); font-size: var(--fs-label); }
.notice { padding: 10px 14px; border: 1px solid var(--line-strong); border-radius: var(--r-md); background: var(--none-soft); }
.ok { border-color: var(--ok); } .warn { border-color: var(--warn); } .bad { border-color: var(--bad); }
.notice.ok { background: var(--ok-soft); } .notice.warn { background: var(--warn-soft); } .notice.bad { background: var(--bad-soft); }
.picture { min-height: 120px; margin-bottom: 12px; border: 1px dashed var(--line-strong); border-radius: var(--r-md); background: var(--none-soft); }
`;
const STYLE = `${theme.css} ${LOOK.replace(/\s+/g, ' ').trim()}`;
const HASH = createHash('sha256').update(STYLE).digest('base64');

/**
 * In the answer and not only at the frame, so it also holds when somebody opens the address. "sandbox" without an exception: no script, no
 * form, no way out, and an origin of its own, which reaches neither the session nor the page around it.
 */
const HEADERS = {
  'Content-Security-Policy': `sandbox; default-src 'none'; style-src 'sha256-${HASH}'; form-action 'none'; base-uri 'none'; frame-ancestors 'self'`,
  'X-Content-Type-Options': 'nosniff',
  'Referrer-Policy': 'no-referrer',
  'Cross-Origin-Resource-Policy': 'same-origin',
  'Cache-Control': 'no-store',
};

const known = (list, value) => (list.includes(value) ? value : list[0]);
/** look: { theme, palette } of an address, which can be anything. */
const pageOf = (title, body, { theme: light, palette }) => ({
  html: `<!doctype html>
<html lang="en" data-theme="${known(THEMES, light)}" data-palette="${known(PALETTES, palette)}">
<head><meta charset="utf-8"><title>${title}</title><style>${STYLE}</style></head>
<body>
${body}
</body>
</html>
`,
  headers: HEADERS,
});

/** screen: the code of a chunk, for example SCR-01. code: the inside of the page, as it is. */
export const mockupPage = ({ screen, code, ...look }) => pageOf(`Mockup of ${screen}`, code, look);

const SIGNS = { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' };
/** What a person sees in the frame when there is no mockup. message: a text, which is shown as such (S05-6). */
export const problemPage = ({ message, ...look }) =>
  pageOf('No mockup', `<p class="notice warn">${message.replace(/[&<>"]/g, (sign) => SIGNS[sign])}</p>`, look);
