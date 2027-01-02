// A saved text as a document, for somebody who does not know its signs (BR-REV-07). Headings, tables and code blocks are found with the
// code that the checks use, so what a person sees as a table is what the next stage reads as one. Everything that is not known here is
// shown with the characters that were saved. The text is gone through once, and nothing in it becomes HTML (S05-6).
import { partsIn, tablesIn } from '../tables.mjs';
import { html } from './html.mjs';

const ITEM = /^(\s*)(?:[-*+]|([1-9]\d{0,8}|0)\.)(?:\s+(.*))?$/;
/** "- - -" divides, and is no list. It keeps its signs. */
const DIVIDES = /^\s*([-*_])(?:\s*\1){2,}\s*$/;
const LEVELS = 3; // of a list. What is deeper keeps its signs
const TAB = '    ';

/** Bold and code inside a line. Each form ends at the next sign, so a line is read only once. */
const SIGNS = /(?<!`)`([^`]+)`(?!`)|\*\*(?!\s)([^*]+)(?<!\s)\*\*/g;
function inline(text) {
  const parts = [];
  let from = 0;
  for (const { 0: found, 1: code, 2: bold, index } of text.matchAll(SIGNS)) {
    parts.push(text.slice(from, index), code === undefined ? html`<b>${inline(bold)}</b>` : html`<code>${code}</code>`);
    from = index + found.length;
  }
  return [...parts, text.slice(from)];
}
/** A line break can have a meaning, so it stays one. */
const withBreaks = (lines) => lines.map((line, index) => html`${index > 0 && html`<br>`}${inline(line.trim())}`);

/** The page has its title, and the card a heading of its own. So a section begins one level lower. */
function headingOf({ level, name }) {
  const tag = `h${Math.min(6, Math.max(3, level + 1))}`;
  return html`<${tag}>${inline(name)}</${tag}>`;
}

const tableOf = ({ columns, rows }) => {
  const clean = (cell) => cell.trim();
  return html`<div class="scroll" tabindex="0" role="region" aria-label="Table: ${columns.map(clean).join(', ')}"><table>
    <thead><tr>${columns.map((cell) => html`<th scope="col">${inline(clean(cell))}</th>`)}</tr></thead>
    <tbody>${rows.map((row) => html`<tr>${row.map((cell) => html`<td>${inline(clean(cell))}</td>`)}</tr>`)}</tbody></table></div>`;
};

/** kind: what stands behind the first line of a block, for example html. A browser leaves out the first line break. */
const blockOf = (kind, lines) =>
  html`${kind && html`<span class="tag">${kind}</span>`}<pre class="code">\n${lines.join('\n')}</pre>`;

const listOf = ({ isNumbered, items }) => {
  const all = items.map(({ number, lines, lists }) => {
    const inside = html`${withBreaks(lines)}${lists.map(listOf)}`;
    return isNumbered ? html`<li value="${number}">${inside}</li>` : html`<li>${inside}</li>`;
  });
  return isNumbered ? html`<ol>${all}</ol>` : html`<ul>${all}</ul>`;
};

/** The lists and paragraphs between the other parts. */
function flow() {
  const parts = [];
  let paragraph = [];
  let open = []; // the lists from the outer one to the inner one, each { indent, list }
  let isApart = false; // an empty line came before this one
  const close = () => {
    if (paragraph.length > 0) parts.push(html`<p>${withBreaks(paragraph)}</p>`);
    if (open.length > 0) parts.push(listOf(open[0].list));
    paragraph = [];
    open = [];
  };
  const itemNow = () => open.at(-1).list.items.at(-1);

  /** Gives false for what is no item here: it is too deep, or a number in the middle of a paragraph. */
  const addItem = ([, space, number, text = '']) => {
    if (paragraph.length > 0 && number !== undefined && number !== '1') return false; // "2027. That is late."
    if (paragraph.length > 0) close();
    const indent = space.replaceAll('\t', TAB).length;
    while (open.length > 1 && indent < open.at(-1).indent) open.pop();
    const isDeeper = open.length > 0 && indent > open.at(-1).indent + 1;
    if (isDeeper && open.length === LEVELS) return false;
    const isNumbered = number !== undefined;
    const item = { number, lines: [text], lists: [] };
    if (open.length > 0 && !isDeeper) {
      if (open.at(-1).list.isNumbered === isNumbered) {
        open.at(-1).list.items.push(item);
        return true;
      }
      if (open.length === 1) close();
      else open.pop();
    }
    const list = { isNumbered, items: [item] };
    if (open.length > 0) itemNow().lists.push(list);
    open.push({ indent, list });
    return true;
  };

  return {
    parts,
    close,
    add(line) {
      if (line.trim() === '') {
        if (open.length === 0) close();
        isApart = true;
        return;
      }
      const found = DIVIDES.test(line) ? null : ITEM.exec(line);
      const wasApart = isApart;
      isApart = false;
      if (found && addItem(found)) return;
      if (open.length > 0 && (!wasApart || /^\s/.test(line))) {
        itemNow().lines.push(line); // it goes on
        return;
      }
      if (open.length > 0) close();
      paragraph.push(line);
    },
  };
}

/** text: of a chunk, as it was saved. */
export function documentView(text) {
  const { lines, blocks, headings } = partsIn(text);
  const written = text.split('\n');
  const at = new Map([
    // One without words keeps its signs: a screen reader would read nothing.
    ...headings
      .filter(({ name }) => name.trim() !== '')
      .map((one) => [one.index, { to: one.index, part: headingOf(one) }]),
    ...tablesIn(lines).map((one) => [one.start, { to: one.start + 1 + one.rows.length, part: tableOf(one) }]),
    ...blocks.map(({ from, to }) => [
      from,
      { to, part: blockOf(written[from].replace(/^[\s`~]+/, '').trim(), written.slice(from + 1, to)) },
    ]),
  ]);
  const { parts, close, add } = flow();
  for (let index = 0; index < lines.length; index += 1) {
    const special = at.get(index);
    if (!special) {
      add(lines[index]);
      continue;
    }
    close();
    parts.push(special.part);
    index = special.to;
  }
  close();
  return html`${parts}`;
}
