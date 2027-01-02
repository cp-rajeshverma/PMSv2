// The mockups of a run, with the real modules of SIA and requests through the API. Everything is invented.
import assert from 'node:assert/strict';
import { fitsOf, tom } from './place.mjs';
import { journeyText, MOCKUPS, planningOf, SECOND, screenText } from './planning.mjs';

/** The text of a chunk: one sentence, and the code. */
export const mockupText = (code, sentence = 'The screen with invented data.') =>
  `${sentence}\n\n\`\`\`html\n${code}\n\`\`\`\n`;
/** What the UX summaries of these tests say, so nothing is missing: the field "First day" and the action "Close". */
export const CODE = `<h1>New request</h1>
<label>First day <input type="date" value="2027-02-08"></label>
<div class="row"><button class="main">Close</button></div>`;
/** The whole answer of a model, with a code block inside another one. */
export const mockupAnswer = (code = CODE, questions = []) =>
  `Here you are:\n\`\`\`\`\n=== SIA TEXT ===\n${mockupText(code)}=== SIA QUESTIONS ===\n${JSON.stringify(questions)}\n=== SIA END ===\n\`\`\`\`\n`;
export const askedAbout = (question = 'Is half a day possible?', recommended = 'Yes') => ({
  ...{ section: '', question, why: 'It needs a field.', recommended },
});
/** UJ-01 with another summary of SCR-02. given: of screenText. */
export const journeyWith = (given) => journeyText({ screens: [screenText('SCR-01'), screenText('SCR-02', given)] });

/** The place of planningOf with plan and both journeys written, if isWritten says nothing else. */
export async function mockupsOf(t, { isWritten = true, ...given } = {}) {
  const place = await planningOf(t, given);
  const { ask, good, server, cookies } = place;
  if (isWritten) await place.written();
  const [chunk, prompt, checked] = ['ChunkAnswer', 'PromptAnswer', 'CheckedAnswer'].map((name) =>
    fitsOf(name, 'journeys'),
  );
  const fitsError = fitsOf('Error', 'common');
  const fitting = (fits) => async (answer) => {
    const { status, body } = await answer;
    const check = status === 200 ? fits : fitsError;
    const reason = status === 500 ? place.lines.findLast((line) => line.includes('request_failed')) : '';
    assert.ok(check(body), JSON.stringify([status, body, check.errors, reason]).slice(0, 3000));
    return { status, body };
  };
  const readMockup = (screen, more) => fitting(chunk)(ask('GET', `/mockups/${screen}`, more));
  const mockupPrompt = (screen, more) => fitting(prompt)(ask('GET', `/mockups/${screen}/prompt`, more));
  const checkMockup = (screen, body, more) =>
    fitting(checked)(ask('POST', `/mockups/${screen}/check`, { ...more, body: { kind: 'answer', ...body } }));
  const putMockup = (screen, body, more) => fitting(chunk)(ask('PUT', `/mockups/${screen}`, { ...more, body }));

  const mockup = async (screen, more) => (await good(readMockup(screen, more))).data;
  const madeForMockup = async (screen, more) => (await good(mockupPrompt(screen, more))).data.made_from;
  const mockupBody = async (
    screen,
    text = mockupText(CODE),
    { as = 'update', questions = [], made_from, seen, ...more } = {},
  ) => ({
    ...{ as, text, open_questions: questions },
    seen: seen === undefined ? (await mockup(screen, more)).seen : seen,
    made_from: made_from ?? (await madeForMockup(screen, more)),
  });
  /** Somebody saves a mockup, when its page was opened just now. */
  const keepMockup = async (screen, text, { by = tom, run = 'RUN-001', ...more } = {}) =>
    (await good(putMockup(screen, await mockupBody(screen, text, { by, run, ...more }), { by, run }))).data;
  /** The result of a check: { texts of it, preview, save }. */
  const look = async (screen, code, more = {}) => {
    const made_from = more.made_from ?? (await madeForMockup(screen));
    const { data, can } = await good(checkMockup(screen, { content: mockupAnswer(code), made_from, ...more }));
    const said = (result) => data.checks.filter((one) => one.result === result).map(({ text }) => text);
    return { blocking: said('blocking'), warning: said('warning'), passed: said('passed'), data, save: can.save.ok };
  };
  /** As the browser asks for the frame. Gives the whole answer. */
  const page = (screen, query = '', { by = tom, run = 'RUN-001', code = 'SDC', headers = {}, method = 'GET' } = {}) =>
    server.inject({
      ...{ method, url: `/api/v1/projects/${code}/runs/${run}/mockups/${screen}/page${query}` },
      headers: Object.fromEntries(
        Object.entries({
          cookie: by === null ? undefined : cookies[by],
          'sec-fetch-dest': 'iframe',
          ...headers,
        }).filter(([, value]) => value !== undefined),
      ),
    });
  const mockupStates = () =>
    place.runs
      .chunkStates('SDC', 'RUN-001', MOCKUPS)
      .map(({ chunk: name, status, reason }) => [name, status, reason].filter(Boolean).join(' '));
  const own = { readMockup, mockupPrompt, checkMockup, putMockup, mockup, madeForMockup, mockupBody, keepMockup };
  return { ...place, ...own, look, page, mockupStates, SECOND };
}
