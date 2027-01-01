// SIA asks a model itself (RULE-CFG-29 to 40): a call is a job, sets its highest cost aside before each model, and goes on
// with the next one when a model does not answer. A model never saves anything: a person does.
import { daysBefore, timeText } from '../../../../00_foundation/02_code/packages/database.mjs';
import { Refusal } from '../../../../00_foundation/02_code/packages/refusal.mjs';
import { costOrNone, estimatedTokens } from '../../../../06_usage/02_code/sia/server/service.mjs';
import { afterModel, callCode, callNumber, INTERRUPTED, NO_ROOM, wordsOf } from './call-texts.mjs';
import { choose, NO_KEY, whyNot } from './choose.mjs';
import { highestCost, monthOf } from './limits.mjs';
import { CALL_FEATURE } from './models-features.mjs';
import * as store from './models-store.mjs';

const ASK = 'model_ask';
export const CALL_ACTIONS = [{ action: ASK, area: 'stage' }];
const JOB = 'model_call';
const AT_ONCE = 5; // RULE-CFG-31
const DAYS_KEPT = 7; // RULE-CFG-34
const TRIES_TO_SAVE = 12;
const BETWEEN_TRIES = 5000; // milliseconds, so it tries for a minute
const TIME_TO_STOP = 3000;
const OFF = 'Calls are switched off for this project. A platform admin can switch them on.';
const FULL = 'No more calls fit into the limit of this month.';
const COPY = 'Copy and paste works.';
const NO_RULE = 'No rule says which model gets this prompt.';
const NO_MODEL = 'No model that this project allows can take this prompt.';
const NO_KEYS = 'No key is set on the server. Tell a platform admin.';
const NO_ROLE = 'You cannot let SIA ask a model here. Ask a project admin.';

const bytesOf = (text) => Buffer.byteLength(text, 'utf8');
const charactersOf = (text) => [...text].length;
const evenLines = (text) => text.replace(/\r\n?/g, '\n');
const runCode = (number) => `RUN-${String(number).padStart(3, '0')}`;

/** A row as it can change: its JSON is read, and "updateCall" gets it back from "asRow". */
const readRow = (row) => ({
  ...row,
  ...{ models: JSON.parse(row.models), sending: row.sending === null ? null : JSON.parse(row.sending) },
});
const asRow = (call) => ({
  ...{
    id: call.id,
    prompt: call.prompt,
    answer: call.answer,
    status: call.status,
    models: JSON.stringify(call.models),
  },
  sending: call.sending === null ? null : JSON.stringify(call.sending),
  ...{ held_running: call.held_running, held_broken: call.held_broken, is_active: call.is_active },
  ...{ started_at: call.started_at, ended_at: call.ended_at },
});

/**
 * stages(): what each stage gives, [{ name: vision, stage: 0, chunks(): codes, titleOf(prompt), isTrial(prompt),
 * mayWrite(person, code, prompt), promptFor(person, { code, run, prompt, trial }) }], see 05_vision. configuration, limits: of the files with these names. sender: of
 * send.mjs, or stored answers in a test. notAccepted: the names of keys that the provider refused. jobs: only the server has
 * them. pause(ms): waits.
 */
export function calls(given) {
  const { database, now, log, activity, access, projects, runs, usage, jobs } = given;
  const { stages, configuration, limits, sender, notAccepted, pause } = given;
  const running = new Map(); // id of a call: { stop, ended }, while its job works on it

  const notThere = () => new Refusal(404, 'not_found', 'This does not exist, or you may not see it.');
  /** The stage of a prompt, and the name that the stage gave it. name: vision/B. */
  const placeOf = (name) => {
    const [stageName, prompt] = name.split('/');
    const stage = stages().find((one) => one.name === stageName);
    if (!stage) throw new Refusal(404, 'not_found', 'This prompt does not exist.');
    return { stage, prompt, title: stage.titleOf(prompt) };
  };

  /* ---- A call as the pages get it ---- */
  /** The server ended while it ran, or its result could not be saved. The next start says so in the row too. */
  const isLost = ({ id, status }) => status === 'running' && !running.has(id);
  const endOfKeeping = (time) => timeText(daysBefore(new Date(time), -DAYS_KEPT));
  const isKept = ({ is_active: isActive, ended_at: ended }) =>
    isActive === 1 && (ended === null || endOfKeeping(ended) > timeText(now()));
  const callOf = (row) => {
    const status = isLost(row) ? 'failed' : row.status;
    const models = JSON.parse(row.models).map((one) =>
      isLost(row) && one.state === 'writing' ? { ...one, ...INTERRUPTED } : one,
    );
    return {
      ...{ call: callCode(row.number), prompt: row.prompt_name, status, ...wordsOf(status, models) },
      answer: row.status === 'done' ? row.answer : null,
      ...{ made_from: JSON.parse(row.made_from), started: row.created_at, ended: row.ended_at },
      kept_until: row.ended_at === null ? null : endOfKeeping(row.ended_at),
    };
  };
  /** Only the person who asked (RULE-CFG-34). */
  const ownCall = (person, code, call) => {
    const row = store.findCall(database, projects.findProject(code).id, callNumber(call));
    if (row?.created_by !== person.id || !isKept(row)) throw notThere();
    return row;
  };

  /* ---- Who gets a prompt ---- */
  /** Why a person has to wait, or undefined (RULE-CFG-31). source: also a transaction. */
  const busyWith = (person, project, source = database) => {
    const row = store.openCalls(source, person.id).find((one) => !isLost(one));
    if (!row) return undefined;
    const elsewhere =
      row.project_id === project ? '' : ` in the project ${projects.projectWithId(row.project_id).code}`;
    return { row, why: `One of your calls is still running, for ${placeOf(row.prompt_name).title}${elsewhere}.` };
  };

  /**
   * What would happen with a prompt now: { order, suggested, at: the place of the first model that can be called and whose
   * highest cost fits, or -1, why: nobody gets it, as [rule, text] }. made: of promptFor. project: { id }.
   */
  const receiverOf = (project, stage, made, source = database) => {
    const { content } = configuration.needed(source);
    const about = { prices: usage.priceList(source), excluded: limits.excludedOf(project.id, source) };
    const prompt = { kind: made.kind, stage: stage.stage, chunk: made.chunk, characters: made.characters };
    const { rule, order, suggested } = choose(prompt, { ...about, content, isSet: sender.isSet });
    const none = (id, text) => ({ order, suggested, at: -1, why: [id, text] });
    const amounts = limits.amountsOf(project.id, source);
    if (amounts.limit === null) return none('RULE-CFG-36', OFF);
    if (rule === null) return none('RULE-CFG-22', NO_RULE);
    if (order.every(({ why }) => why !== null)) {
      const hasNoKey = order.some(({ why }) => why === NO_KEY);
      return none('RULE-CFG-22', hasNoKey ? NO_KEYS : NO_MODEL);
    }
    const costs = order.map(({ model, price, why }) =>
      why === null
        ? highestCost(price, { bytes: bytesOf(made.text), longest_answer: model.longest_answer })
        : undefined,
    );
    const at = costs.findIndex((cost) => cost !== undefined && limits.fits(amounts, cost));
    return at < 0 ? none('RULE-CFG-39', FULL) : { order, suggested, at, highest: costs[at] };
  };
  const receiverText = ({ model, price }) => ({
    ...{ model: model.model, model_name: price.full_name, provider: price.provider, data_note: model.data_note },
  });

  /* ---- The job ---- */
  const change = (id, work) =>
    database.housekeeping((transaction) => {
      const row = store.findCallById(transaction, id);
      const call = row && readRow(row);
      const result = call && work(transaction, call);
      if (result) store.updateCall(transaction, asRow(call), timeText(now()));
      return result;
    });
  const finish = (call, status) =>
    Object.assign(call, { status, prompt: null, sending: null, ended_at: timeText(now()) });
  const setModel = (call, index, more) => {
    call.models[index] = { ...call.models[index], ...more };
  };

  /** RULE-CFG-29 again, because everything can have changed while the call waited. Undefined: it may go on. */
  const whyClosed = (call, code) => {
    const { stage, prompt } = placeOf(call.prompt_name);
    try {
      const project = projects.requireApproved(code);
      const { id } = runs.requireActive(code);
      if (id !== call.run_id) return 'The run is not active any more.';
      const person = { id: call.created_by };
      const may = access.mayUse(person.id, CALL_FEATURE, project) && stage.mayWrite(person, code, prompt);
      return may ? undefined : 'You cannot let SIA ask a model here any more.';
    } catch (error) {
      if (!(error instanceof Refusal)) throw error;
      return error.message;
    }
  };

  /**
   * Chooses the next model of a call and sets aside what it can cost, all in one change, so two calls never use the same
   * dollar (RULE-CFG-39). Gives what "send" needs, or undefined when the call is over.
   */
  const prepare = (id) => {
    let next;
    change(id, (transaction, call) => {
      if (!['waiting', 'running'].includes(call.status)) return false; // stopped meanwhile
      // The result of an earlier job was never saved. What it can cost has to stay, so nobody may ask the next model.
      if (call.sending !== null) return Boolean(interrupt(call));
      const { code } = projects.projectWithId(call.project_id);
      const closed = whyClosed(call, code);
      const { content } = configuration.needed(transaction);
      const used = JSON.parse(store.findRevisionById(transaction, call.revision_id).content);
      const prices = usage.priceList(transaction);
      const excluded = limits.excludedOf(call.project_id, transaction);
      const characters = charactersOf(evenLines(call.prompt));
      for (const [index, { id: use, state }] of call.models.entries()) {
        if (state !== 'waiting') continue;
        if (closed) {
          setModel(call, index, { state: 'not_possible', end: 'closed', text: closed });
          break;
        }
        // As the revision says that chose it, but only while the current one still offers it.
        const model = used.models.find((one) => one.id === use);
        const offered = content.models.find((one) => one.id === use)?.offered ?? false;
        const price = prices.find((one) => one.model === model.model);
        const why = whyNot({ ...model, offered }, { characters }, { price, excluded, isSet: sender.isSet });
        if (why) {
          setModel(call, index, { state: 'not_possible', end: 'changed', text: why });
          continue;
        }
        const highest = highestCost(price, { bytes: bytesOf(call.prompt), longest_answer: model.longest_answer });
        if (!limits.fits(limits.amountsOf(call.project_id, transaction), highest)) {
          setModel(call, index, { state: 'not_possible', end: 'limit', text: NO_ROOM });
          continue;
        }
        setModel(call, index, { state: 'writing' });
        const from = timeText(now());
        const { provider, name, model_version, characters_per_ten, prices: rows } = price;
        const sending = { index, from, provider, name, model_version, characters_per_ten, prices: rows };
        Object.assign(call, { status: 'running', started_at: call.started_at ?? from, sending, held_running: highest });
        const { key_name, effort, longest_answer } = model;
        next = { key_name, model: model.model, prompt: call.prompt, effort, longest_answer };
        return true;
      }
      finish(call, 'failed');
      return true;
    });
    return next;
  };

  /** What a model used, as the provider reported it, or an estimate of what arrived before the connection broke. */
  const usedBy = (call, { text, tokens, isReported }, longest) => {
    if (isReported) return { tokens, source: 'measured' };
    const { characters_per_ten: perTen } = call.sending;
    const characters = { prompt: charactersOf(evenLines(call.prompt)), answer: charactersOf(text) };
    // Never more than what was set aside. A token has at least one character, so the prompt cannot be above its bytes, but
    // with many characters for one token the answer could be above the longest one.
    const input = estimatedTokens(characters.prompt, perTen);
    const output = Math.min(estimatedTokens(characters.answer, perTen), longest);
    const none = { input, cache_write: 0, cache_read: 0 };
    return { tokens: { ...none, ...tokens, output }, source: 'estimated', characters };
  };

  /** Records what a model did: its entry in the usage, both amounts, and how the call goes on. Gives whether it does. */
  const record = (id, message, result) =>
    change(id, (transaction, call) => {
      const { index, from, ...model } = call.sending;
      const isEmpty = result.end === 'complete' && result.text.trim() === '';
      if (result.isReported || result.end === 'broken') {
        const project = projects.findProject(projects.projectWithId(call.project_id).code);
        const { tokens, source, characters } = usedBy(call, result, message.longest_answer);
        const cost = usage.addMeasured(transaction, {
          ...{ project, run: runs.numberOf(call.run_id), person: call.created_by, ...JSON.parse(call.about) },
          ...{ call: `${call.number}/${index}`, model, from, tokens, source, characters },
        });
        // RULE-CFG-40: nobody knows what the provider charges for an answer that broke off.
        if (result.end === 'broken') call.held_broken += Math.max(0, call.held_running - cost);
      }
      call.held_running = 0;
      call.sending = null;
      const isStopped = call.is_active === 0;
      setModel(
        call,
        index,
        isEmpty ? { state: 'no_answer', end: 'empty', text: 'Its answer had no text.' } : afterModel(result),
      );
      if (result.end === 'complete' && !isEmpty) {
        finish(call, 'done');
        call.answer = isStopped ? null : result.text;
      } else if (isStopped || result.end === 'too_long' || !call.models.some(({ state }) => state === 'waiting')) {
        finish(call, 'failed');
      }
      return { goesOn: call.status === 'running' };
    });

  const tell = (id, { key_name: variable, model }, { end, why, status, request }) => {
    if (end === 'complete') return;
    if (end === 'key') log.error('models', 'key_not_accepted', { variable });
    log[end === 'wrong' ? 'error' : 'warn']('models', 'model_call_failed', {
      ...{ call: id, model, word: why ? `${end}, ${why}` : end, status, request },
    });
  };

  /** When saving is not possible, for example because the disk is full: tries for a minute. Until it is saved, everything stays set aside. */
  const recordInTime = async (id, message, result, signal) => {
    for (let tries = 1; ; tries += 1) {
      try {
        return record(id, message, result);
      } catch (error) {
        if (tries < TRIES_TO_SAVE && !signal.aborted) {
          await pause(BETWEEN_TRIES);
          continue;
        }
        log.error('models', 'model_call_not_saved', { call: id, error: error.message, tokens: result.tokens });
        return { goesOn: false };
      }
    }
  };

  /** The same before a model is asked. Nothing was sent then, so afterwards the call has only failed. */
  const prepareInTime = async (id, signal) => {
    for (let tries = 1; !signal.aborted; tries += 1) {
      try {
        if (tries <= TRIES_TO_SAVE) return prepare(id);
        change(id, (_transaction, call) => call.status === 'waiting' && finish(call, 'failed'));
        return undefined;
      } catch (error) {
        // From then on it tries only to say so, because a call that waits for ever would stop its person.
        if (tries === TRIES_TO_SAVE) log.error('models', 'model_call_not_begun', { call: id, error: error.message });
        await pause(BETWEEN_TRIES);
      }
    }
    return undefined;
  };

  const work = async ({ input: { call: id }, signal }) => {
    if (running.has(id)) return;
    const stop = new AbortController();
    const { promise: ended, resolve } = Promise.withResolvers();
    running.set(id, { stop, ended });
    try {
      const either = AbortSignal.any([signal, stop.signal]);
      for (let goesOn = true; goesOn; ) {
        const message = await prepareInTime(id, signal);
        if (!message) return;
        const result = await sender.send({ ...message, signal: either });
        // The server ends. Its database can be closed already, so the next start says what happened, see endInterrupted.
        if (signal.aborted) return;
        if (result.end === 'key') notAccepted.add(message.key_name);
        if (result.isReported) notAccepted.delete(message.key_name);
        tell(id, message, result);
        ({ goesOn } = await recordInTime(id, message, result, signal));
      }
    } finally {
      running.delete(id);
      resolve();
    }
  };
  // It can cost something to do it twice, and this module knows by itself when another attempt is free.
  jobs?.declare({ kind: JOB, run: work, waits: [], repeatable: false, atOnce: AT_ONCE });

  /** RULE-CFG-33: it can have cost something, so it is not repeated, and everything stays set aside. */
  const interrupt = (call) => {
    if (call.sending) setModel(call, call.sending.index, INTERRUPTED);
    call.held_broken += call.held_running;
    call.held_running = 0;
    return finish(call, 'failed');
  };

  runs.register({
    /** Inside the change that deletes a run. What is set aside stays, because the money can be spent. */
    remove(transaction, { run }) {
      for (const row of store
        .callsOfRun(transaction, run)
        .filter((one) => ['waiting', 'running'].includes(one.status))) {
        if (!isLost(row)) throw new Refusal(422, 'RULE-CFG-31', 'A model is still writing for this run.');
        store.updateCall(transaction, asRow(interrupt(readRow(row))), timeText(now()));
      }
      store.removeOfRun(transaction, { run, at: timeText(now()) });
    },
  });

  return {
    /** Before the jobs begin: calls that ran when the server ended. One that waited gets a job again, whatever became of its own. */
    endInterrupted() {
      for (const { id } of store.callsWith(database, 'running')) change(id, (_transaction, call) => interrupt(call));
      const waiting = store.callsWith(database, 'waiting');
      if (waiting.length === 0) return;
      database.housekeeping((transaction) => {
        for (const { id } of waiting) jobs.start(transaction, JOB, { call: id });
      });
    },
    /** At each start and every night (RULE-CFG-34, RULE-CFG-40). */
    removeOld(transaction) {
      const at = now();
      store.expireCalls(transaction, { until: timeText(daysBefore(at, DAYS_KEPT)), at: timeText(at) });
      store.removeCalls(transaction, monthOf(at).from);
    },

    /** Whether a text is the answer of this call of this person. Then what it used is counted already. */
    isAnswerOf(person, code, call, content) {
      const row = store.findCall(database, projects.findProject(code).id, callNumber(call));
      return row?.created_by === person.id && row.answer !== null && evenLines(row.answer) === evenLines(content);
    },

    /** For the page of a prompt: who would get it, what it costs at most, and the own call that is there already. */
    readCallChoice(person, code, run, { prompt: name }) {
      const project = projects.findProject(code);
      const { stage, prompt } = placeOf(name);
      const { id: runId } = runs.placeOf(code, run);
      const own = store.callForPrompt(database, { person: person.id, run: runId, prompt: name });
      const busy = busyWith(person, project.id);
      const isOther = busy && busy.row.id !== own?.id && busy.row.project_id === project.id;
      const data = {
        // biome-ignore lint/suspicious/noThenProperty: the name in the contract. It is a list, and nobody waits for it
        ...{ suggested: null, receiver: null, then: [], highest_cost: null },
        call: own && isKept(own) ? callOf(own) : null,
        other_call: isOther
          ? {
              ...{ call: callCode(busy.row.number), prompt: busy.row.prompt_name },
              run: runCode(runs.numberOf(busy.row.run_id)),
            }
          : null,
      };
      const answer = (more, why) => ({
        data: { ...data, ...more },
        can: { call: why ? { ok: false, why } : { ok: true } },
      });
      let made;
      try {
        made = stage.promptFor(person, { code, run, prompt });
      } catch (error) {
        if (!(error instanceof Refusal) || error.status === 404) throw error;
        return answer({}, error.message);
      }
      const { order, suggested, at, highest, why } = receiverOf(project, stage, made);
      const more = { suggested: suggested?.price.full_name ?? null };
      if (!access.mayUse(person.id, CALL_FEATURE, project)) return answer(more, NO_ROLE);
      if (why) return answer(more, why[1]);
      const then = order.slice(at + 1).filter((one) => one.why === null);
      const cost = access.seesCost(person.id, project) ? costOrNone(highest) : null; // RULE-CFG-43
      return answer(
        // biome-ignore lint/suspicious/noThenProperty: as above
        { ...more, receiver: receiverText(order[at]), then: then.map(receiverText), highest_cost: cost },
        busy?.why,
      );
    },

    /**
     * Sends one prompt that SIA makes from what is saved now. given: { prompt: vision/B, model: the code that the page named,
     * trial: null, or the version of the draft of a template that is tried (RULE-CFG-50) }. change: the one of the request key.
     */
    startCall(person, code, run, { prompt: name, model: named, trial }, change_) {
      const { stage, prompt, title } = placeOf(name);
      return change_((transaction) => {
        const refuse = (rule, text) => {
          throw new Refusal(422, rule, text);
        };
        const project = projects.requireApproved(code);
        runs.placeOf(code, run); // a run that is not there is said before one that is not active
        const { id: runId, number: runNumber } = runs.requireActive(code, run);
        const role = access.roleWith(person.id, CALL_FEATURE, project);
        if (!role) throw new Refusal(403, 'not_allowed', NO_ROLE);
        // Otherwise a prompt would be made with another draft than the one that the page showed.
        if (stage.isTrial(prompt) !== (trial !== null))
          refuse('RULE-CFG-50', 'Only a draft of a template can be tried, and its version has to be named.');
        const busy = busyWith(person, project.id, transaction);
        if (busy) refuse('RULE-CFG-31', busy.why);
        const made = stage.promptFor(person, { code, run, prompt, trial });
        const { order, at, why } = receiverOf(project, stage, made, transaction);
        if (why) refuse(why[0], `${why[1]} ${COPY}`);
        const first = order[at];
        if (first.model.model !== named) {
          const other = usage.priceList(transaction).find(({ model }) => model === named)?.full_name ?? named;
          const text = `${first.price.full_name} would get the prompt now, and not ${other}. Nothing was sent.`;
          throw new Refusal(409, 'other_receiver', text);
        }
        const stamp = { at: timeText(now()), by: person.id };
        const earlier = store.callForPrompt(transaction, { person: person.id, run: runId, prompt: name });
        if (earlier) discard(transaction, readRow(earlier));
        const { revision } = configuration.needed(transaction);
        store.useRevision(transaction, { id: revision.id, at: stamp.at });
        const id = store.addCall(transaction, {
          ...{ org: project.org_id, project: project.id, run: runId, revision: revision.id, ...stamp },
          ...{ number: store.takeNumber(transaction, project.id), prompt_name: name, prompt: made.text },
          ...{ about: JSON.stringify(made.about), made_from: JSON.stringify(made.made_from) },
          models: JSON.stringify(order.map((one, index) => modelIn(one, index < at))),
        });
        jobs.start(transaction, JOB, { call: id });
        activity.write(transaction, {
          ...{ action: ASK, person: { id: person.id, name: person.name, role }, text: `asked a model for ${title}` },
          ...{ stage: stage.stage, project: { id: project.id, code }, run: runNumber },
        });
        return { data: callOf(store.findCallById(transaction, id)) };
      });
    },

    readCall: (person, code, call) => ({ data: callOf(ownCall(person, code, call)) }),

    /** Removes the answer of an own call. One that waits or runs is stopped. */
    async discardCall(person, code, call) {
      const { id } = ownCall(person, code, call);
      const job = running.get(id);
      const { stopped } = change(id, (transaction, one) => {
        const isWriting = one.status === 'running';
        if (isWriting && job)
          one.is_active = 0; // its job writes the rest
        else discard(transaction, one);
        return { stopped: isWriting };
      });
      if (stopped && job) {
        job.stop.abort();
        // So the person can ask again at once. When saving is not possible, it goes on without the person.
        await Promise.race([job.ended, pause(TIME_TO_STOP)]);
      }
      return { data: { call, stopped } };
    },
  };

  /** Nobody needs its answer any more. The row goes in the night. */
  function discard(transaction, call) {
    if (call.status === 'running') interrupt(call);
    else if (call.status === 'waiting') finish(call, 'failed');
    Object.assign(call, { is_active: 0, answer: null, prompt: null });
    store.updateCall(transaction, asRow(call), timeText(now()));
  }
}

/** One model of the rule in a new call. isBefore: its highest cost does not fit, so a later one is asked first. */
function modelIn({ model, price, why }, isBefore) {
  const known = { id: model.id, name: price?.full_name ?? model.model, provider: price?.provider ?? '' };
  if (why) return { ...known, state: 'skipped', text: why };
  if (isBefore) return { ...known, state: 'not_possible', end: 'limit', text: NO_ROOM };
  return { ...known, state: 'waiting', text: '' };
}
