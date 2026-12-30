// How big the application will be, and what that means in five years (BR-VIS-02). Pure functions.
const YEARS = [1, 2, 3, 4, 5];
export const NO_FIGURES = 'No figures were given.';

/**
 * RULE-VIS-09: a list with one figure for each year, or null without a figure. In whole numbers of any size and rounded
 * only once, because decimal numbers give 379.49999999999994 for 330 in the second year, and not 379.5.
 */
export function fiveYears(figure, growth) {
  if (figure === null) return null;
  return YEARS.map((year) => {
    const divisor = 100n ** BigInt(year - 1);
    const grown = BigInt(figure) * BigInt(100 + growth) ** BigInt(year - 1);
    return Number((2n * grown + divisor) / (2n * divisor)); // half upwards
  });
}

/** A text of a person cannot end its cell, also not with a backslash of its own before the line. */
const cell = (value) => String(value ?? '').replace(/[\\|]/g, '\\$&');
const line = (cells) => `|${cells.map((value) => (cell(value) === '' ? ' ' : ` ${cell(value)} `)).join('|')}|`;

/** A table as Markdown, whose cells can hold any text. */
export const tableText = ({ columns, rows }) =>
  [line(columns), line(columns.map(() => '---')), ...rows.map(line)].join('\n');
const orNoFigures = (table) => (table.rows.length === 0 ? NO_FIGURES : tableText(table));

/**
 * The figures as they were typed, in rows with a normal or a busiest one: { columns, rows }. The check of a draft compares
 * with the same. volumes: rows as they are saved.
 */
export const firstYear = (volumes) => ({
  columns: ['Id', 'What', 'Who or which', 'Normal', 'Busiest', 'When is it busiest'],
  rows: volumes
    .filter(({ normal, busiest }) => normal !== null || busiest !== null)
    .map(({ id, what, who, normal, busiest, when }) => [id, what, who, normal, busiest, when]),
});

/** The five years of each row with a normal figure, in the same form. */
export const yearsOf = (volumes, growth) => ({
  columns: ['Id', 'What', ...YEARS.map((year) => `Year ${year}`)],
  rows: volumes
    .filter(({ normal }) => normal !== null)
    .map(({ id, what, normal }) => [id, what, ...fiveYears(normal, growth)]),
});

export const tableOfFirstYear = (volumes) => orNoFigures(firstYear(volumes));
export const tableOfFiveYears = (volumes, growth) =>
  `Growth: ${growth}% a year.\n\n${orNoFigures(yearsOf(volumes, growth))}`;
