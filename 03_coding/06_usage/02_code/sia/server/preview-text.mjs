// What the command for the token log shows, for a person.
import { STAGES } from '../../../../00_foundation/02_code/packages/stages.mjs';
import { moneyText } from '../../packages/server/money.mjs';

const count = new Intl.NumberFormat('en-US');
const entries = (number) => `${count.format(number)} ${number === 1 ? 'entry' : 'entries'}`;

/** What some entries add up to: "16 entries, 24,906,616 tokens, $18.43". */
function sumText(list) {
  const tokens = list.reduce((sum, { row }) => sum + row.input + row.cache_write + row.cache_read + row.output, 0);
  const priced = list.filter(({ row }) => row.cost !== null);
  const cost = priced.length === 0 ? 'no price' : moneyText(priced.reduce((sum, { row }) => sum + row.cost, 0));
  const missing = list.length - priced.length;
  const note = priced.length > 0 && missing > 0 ? `, ${count.format(missing)} without a price` : '';
  return `${entries(list.length)}, ${count.format(tokens)} tokens, ${cost}${note}`;
}

/** preview: of load.mjs. */
export function previewText({ project, added, known, different, whose }) {
  const stages = [...Map.groupBy(added, ({ row }) => row.stage)].sort(([a], [b]) => a - b);
  const names = whose.map(
    ({ customer, application }) => `${customer || 'no customer'}, ${application || 'no application'}`,
  );
  return [
    `Project:   ${project.code}, ${project.title}, customer ${project.customer ?? 'not named'}`,
    `The file:  ${names.join('; ') || 'nothing'}`, // so a wrong project is seen
    '',
    `New:       ${added.length === 0 ? 'nothing' : sumText(added)}`,
    ...stages.map(([stage, list]) => `  ${stage} ${STAGES[stage]}: ${sumText(list)}`),
    `There already: ${entries(known)}`,
    ...(different.length > 0
      ? [`  With other content, and they stay as they are: ${different.map((line) => `line ${line}`).join(', ')}`]
      : []),
  ].join('\n');
}
