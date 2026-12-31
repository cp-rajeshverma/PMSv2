// What people read about a call. The texts of a provider are never shown. Pure functions.

export const callCode = (number) => `CALL-${String(number).padStart(4, '0')}`;
export const callNumber = (code) => Number(code.slice('CALL-'.length));

const FIRST = 'It is asked first.';
const LATER = 'It is asked when the first one does not answer.';
const NOT_NEEDED = 'It was not needed.';
const NOT_ASKED = 'It was not asked.';
const COPY = 'Copy and paste works.';
const STOPPED =
  'SIA was stopped while the model was writing. It was not sent again, because it can have cost something.';
export const NO_ROOM = 'It would not fit into the limit of this month.';
const AT_TWO_MORE = 'also at two more attempts.';

/** The state of a model after it was asked, and its text. result: of send.mjs. */
export function afterModel({ end, why, status }) {
  const said = (state, text) => ({ state, end, text });
  if (end === 'complete') return said('answered', 'It answered.');
  if (end === 'too_long') return said('too_long', 'The answer reached the longest length that is set.');
  if (end === 'declined') return said('declined', 'It declined to answer.');
  if (end === 'account')
    return said('not_possible', 'The amount of this month at the provider is used up, or its bill is not paid.');
  if (end === 'key') return said('not_possible', 'The provider does not accept the key.');
  if (end === 'broken') {
    if (why === 'time') return said('broken', 'It did not finish in 10 minutes.');
    if (why === 'stopped') return said('broken', 'It was stopped while it was writing.');
    return said('broken', 'The connection broke while it was writing.');
  }
  if (end === 'no_answer') {
    if (status === 429) return said('no_answer', `It had too many requests, ${AT_TWO_MORE}`);
    if (status !== undefined) return said('no_answer', `It was overloaded, ${AT_TWO_MORE}`);
    return said('no_answer', `There was no connection to it, ${AT_TWO_MORE}`);
  }
  if (status === 404) return said('not_possible', 'The provider does not have it for our account.');
  return said('not_possible', 'The provider refused the request as wrong.');
}
/** The model that was writing when the server ended. */
export const INTERRUPTED = { state: 'broken', end: 'interrupted', text: 'SIA was stopped while it was writing.' };

/** One sentence about the whole call. models: as they are saved. */
function sentenceOf(status, models) {
  if (status === 'done') {
    const { name } = models.find(({ state }) => state === 'answered');
    const [first] = models.filter(({ state }) => state !== 'skipped');
    return first.name === name || first.state === 'answered'
      ? `${name} answered.`
      : `${name} answered, because ${first.name} did not.`;
  }
  const writing = models.find(({ state }) => state === 'writing');
  if (writing) return `${writing.name} is writing. This can take some minutes.`;
  if (status !== 'failed') return 'Waiting for its turn.';
  if (models.some(({ end }) => end === 'interrupted')) return STOPPED;
  if (models.some(({ end }) => end === 'too_long')) return `The answer is not complete. ${COPY}`;
  const closed = models.find(({ end }) => end === 'closed');
  if (closed) return `${closed.text} So nothing more was sent. ${COPY}`;
  if (models.some(({ end }) => end === 'limit'))
    return `No model answered, and no more calls fit into the limit of this month. ${COPY}`;
  return `No model answered. ${COPY}`;
}

/** As in the contract: { text, models }. */
export function wordsOf(status, models) {
  const waiting = models.findIndex(({ state }) => state === 'waiting');
  const isOver = ['done', 'failed'].includes(status);
  const textOf = ({ state, text }, index) => {
    if (state === 'writing') return 'It is writing.';
    if (state !== 'waiting') return text;
    if (isOver) return status === 'done' ? NOT_NEEDED : NOT_ASKED;
    const isFirst = index === waiting && !models.some((one) => !['waiting', 'skipped'].includes(one.state));
    return isFirst ? FIRST : LATER;
  };
  return {
    text: sentenceOf(status, models),
    models: models.map((one, index) => ({
      ...{ model_name: one.name, provider: one.provider, state: one.state, text: textOf(one, index) },
    })),
  };
}
