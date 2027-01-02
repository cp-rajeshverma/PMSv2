// "Is this what you meant?" (BR-DIS-04 to BR-DIS-06): confirming, deciding about a new feature, another wording, answers, and
// explaining again. Only what a person confirmed counts.
import { Refusal } from '../../../../00_foundation/02_code/packages/refusal.mjs';
import {
  cleanLine,
  cleanText,
  keyOf,
  problemOf,
  saysSomething,
} from '../../../../00_foundation/02_code/packages/text.mjs';
import { someOf, together } from '../../../../00_foundation/02_code/packages/words.mjs';
import { refuse, wrongInput } from './begin.mjs';
import { requirementCode } from './codes.mjs';
import { CONFIRM_FEATURE, DECIDE_FEATURE, SAVE_FEATURE } from './features.mjs';
import { codeOf, inForce, lostTarget, mayExplain, openQuestion } from './state.mjs';
import * as store from './store.mjs';
import { countOf } from './words.mjs';

const ANSWER = 'expectation_answer';
const CHANGE = 'requirement_change';
const CONFIRM = 'requirement_confirm';
const DECISIONS = { confirm: 'feature_confirm', decline: 'feature_decline' };
const REQUIREMENTS = 'Requirements';
const STATUS = 'Status';
export const CONFIRM_ACTIONS = [
  { action: ANSWER, area: 'stage', fields: [REQUIREMENTS] },
  { action: CHANGE, area: 'stage' },
  { action: CONFIRM, area: 'stage', ramType: 'decision', fields: [REQUIREMENTS] },
  { action: DECISIONS.confirm, area: 'stage', ramType: 'decision', fields: [STATUS] },
  { action: DECISIONS.decline, area: 'stage', ramType: 'decision', fields: [STATUS], needsReason: true },
];
const LONGEST_SENTENCE = 180; // with a name there is still room in the activity log
const LONGEST_NAME = 80; // as in the contract, like the next ones
const LONGEST_STATEMENT = 500;
const LONGEST_ANSWER = 2000;
const LONGEST_QUESTION = 500;
const MOST_ANSWERS = 40; // to one expectation, so a prompt stays a prompt

/** Ends a change that was made already, so nothing is written a second time (S03-4). */
const DONE_ALREADY = new Error('This was done already');
const oneLine = (text) => cleanLine(cleanText(text).replaceAll('\n', ' '));

/** "NT-0019, which replaces NT-0011" or "NT-0019 and NT-0020": what one person confirmed, in a sentence. */
function sentenceOf(links) {
  const [brings, covers, ends] = ['brings', 'covers', 'ends'].map((relation) =>
    links.filter(({ map }) => map.relation === relation),
  );
  const replaced = brings.filter(({ target }) => target).map(({ target }) => requirementCode(target));
  const replaces = `${brings.length === 1 ? 'which replaces' : 'replacing'} ${someOf(replaced)}`;
  return together(
    [
      brings.length > 0 && `${someOf(brings.map(codeOf))}${replaced.length > 0 ? `, ${replaces}` : ''}`,
      covers.length > 0 && `that ${someOf(covers.map(codeOf))} covers it already`,
      ends.length > 0 && `that ${someOf(ends.map(codeOf))} is no longer wanted`,
    ].filter(Boolean),
  );
}

/** base: of beginning. reading: of read.mjs. requirementsChanged(transaction, work, links): inside the change, see service.mjs. */
export function confirming({ database, base, reading, requirementsChanged }) {
  const { begin, changedBy, expectationIn, requirementIn, touch } = base;
  /** work(transaction), which can find that this person did the same before. */
  const change = (work) => {
    try {
      database.change(work);
    } catch (error) {
      if (error !== DONE_ALREADY) throw error;
    }
  };
  const isMine = (row, version, person) => row.version === version + 1 && row.changed_by === person.id;
  const refuseLost = (state, links) => {
    const lost = links.map(lostTarget).find(Boolean);
    if (lost) refuse('RULE-DIS-20', reading.blockedText(state, lost));
  };
  /** RULE-DIS-11: two people can have waited with the same words. links: that would be in force from now on. */
  const refuseSame = (state, links) => {
    const fresh = links.filter(({ map }) => map.relation === 'brings').map(({ requirement }) => requirement);
    for (const { text } of fresh) {
      const same = inForce(state).find((one) => keyOf(one.text) === keyOf(text));
      const why = 'Explain this expectation again, so it is connected with that.';
      if (same) refuse('RULE-DIS-11', `${requirementCode(same)} says the same, and it is confirmed. ${why}`);
    }
    const keys = fresh.map(({ text }) => keyOf(text));
    if (new Set(keys).size < keys.length)
      refuse('RULE-DIS-11', 'Two of these requirements say the same. Change the wording of one, or explain it again.');
  };
  /** What a confirmation does. links: of one expectation, all of them in force or waiting. behalf: a name, or ''. */
  const carryOut = (transaction, work, links, behalf) => {
    const { stamp, person } = work;
    const who = { ...stamp, role: person.role, behalf };
    for (const { map, requirement, target } of links) {
      if (map.relation === 'brings') {
        store.confirmRequirement(transaction, { ...who, id: requirement.id });
        if (target) store.setState(transaction, { ...stamp, id: target.id, state: 'replaced' }); // RULE-DIS-18
        continue;
      }
      store.confirmMap(transaction, { ...who, id: map.id });
      if (map.relation === 'ends') store.setState(transaction, { ...stamp, id: requirement.id, state: 'ended' });
    }
    if (links.some(({ map }) => map.relation !== 'covers')) requirementsChanged(transaction, work, links);
  };
  const raise = (transaction, { stamp }, { row }, more = {}) =>
    store.updateExpectation(transaction, {
      ...{ ...stamp, id: row.id, understood: row.understood, isToTranslate: row.is_to_translate, ...more },
    });

  return {
    /**
     * Confirms everything of an expectation that waits, without new features. given: { version: of the expectation, requirements:
     * [{ id, version }] that the page showed, on_behalf_of: a name, or '' }.
     */
    confirmExpectation(person, code, run, expectation, { version, requirements, on_behalf_of }) {
      const behalf = cleanLine(on_behalf_of);
      if (behalf && problemOf(behalf, LONGEST_NAME))
        wrongInput({ on_behalf_of: 'Write a name of up to 80 characters.' });
      change((transaction) => {
        const work = begin(transaction, person, code, run, CONFIRM_FEATURE);
        const one = expectationIn(work, expectation);
        const shown = new Map(requirements.map(({ id, version: seen }) => [id, seen]));
        // Another change of the same person, for example an explanation in another tab, is no repeat.
        const isDone = [...shown.keys()].every((id) => one.links.some((link) => codeOf(link) === id && !link.waits));
        if (isDone && isMine(one.row, version, work.person)) throw DONE_ALREADY;
        const waiting = one.links.filter((link) => link.waits);
        if (waiting.some((link) => link.isNew && shown.has(codeOf(link))))
          refuse('RULE-DIS-16', 'A new feature is confirmed alone, by the product owner. Nothing was confirmed.');
        const own = waiting.filter((link) => !link.isNew);
        refuseLost(work.state, own); // also when the page saw an earlier state of it: this says more
        // Nobody confirms a wording that they did not see (RULE-DIS-05). What changed is named as exactly as possible.
        const other = own.find(
          (link) => shown.has(codeOf(link)) && shown.get(codeOf(link)) !== link.requirement.version,
        );
        if (other) throw changedBy(other.requirement, work.person, `changed ${codeOf(other)}`);
        if (one.row.version !== version || own.some((link) => !shown.has(codeOf(link))))
          throw changedBy(one.row, work.person, `changed ${expectation}`);
        if (own.length !== shown.size)
          throw new Refusal(409, 'changed', `${expectation} has changed by now, so nothing was confirmed.`);
        refuseSame(work.state, own);
        carryOut(transaction, work, own, behalf);
        raise(transaction, work, one);
        touch(transaction, work);
        const all = sentenceOf(own);
        const said = all.length > LONGEST_SENTENCE ? countOf(own.length, 'requirement') : all;
        const ids = own.map(codeOf);
        work.write({
          ...{ action: CONFIRM, text: `confirmed ${said}${behalf && ` on behalf of ${behalf}`}` },
          changed: [{ field: REQUIREMENTS, before: '', after: ids.join(', ') }],
          ramText: `confirmed ${said}`, // names nobody on whose behalf it was
        });
        if (own.some(({ map }) => map.relation !== 'covers')) work.count();
      });
      return reading.readExpectations(person, code, run);
    },

    /** RULE-DIS-16. given: { version: of the requirement, decision: confirm or decline, reason }. Never on behalf of somebody. */
    decideFeature(person, code, run, requirement, { version, decision, reason: text }) {
      const reason = oneLine(text);
      const isDeclined = decision === 'decline';
      if (isDeclined && !saysSomething(reason)) wrongInput({ reason: 'Say why it is declined.' });
      if ([...reason].length > LONGEST_STATEMENT) wrongInput({ reason: 'Write up to 500 characters.' });
      const state = isDeclined ? 'declined' : 'confirmed';
      change((transaction) => {
        const work = begin(transaction, person, code, run, DECIDE_FEATURE);
        const link = requirementIn(work, (row) => requirementCode(row) === requirement);
        const { requirement: row, expectation } = link;
        if (isMine(row, version, work.person) && row.state === state) throw DONE_ALREADY;
        if (row.version !== version) throw changedBy(row, work.person, `changed ${requirement}`);
        if (!link.isNew) refuse('RULE-DIS-16', `${requirement} is no new feature that waits for a decision.`);
        if (isDeclined) store.setState(transaction, { ...work.stamp, id: row.id, state, reason });
        else {
          refuseLost(work.state, [link]);
          refuseSame(work.state, [link]);
          carryOut(transaction, work, [link], '');
        }
        // Only when it was the last one: the others of the card do not wait for it, and nobody else has to look again.
        if (!expectation.links.some((one) => one.waits && one.map.id !== link.map.id))
          raise(transaction, work, expectation);
        touch(transaction, work);
        const said = `${isDeclined ? 'declined' : 'confirmed'} the new feature ${requirement}`;
        work.write({
          ...{ action: DECISIONS[decision], text: said, reason: isDeclined ? reason : '' },
          changed: [{ field: STATUS, before: 'To confirm', after: isDeclined ? 'Declined' : 'Confirmed' }],
          ramText: said,
        });
        work.count();
      });
      return reading.readExpectations(person, code, run);
    },

    /** RULE-DIS-17: another wording, before anybody confirmed it. A new feature stays one. */
    changeRequirement(person, code, run, requirement, { version, text: typed }) {
      const text = oneLine(typed);
      if (!saysSomething(text) || [...text].length > LONGEST_STATEMENT)
        wrongInput({ text: 'Write what is required, in up to 500 characters.' });
      change((transaction) => {
        const work = begin(transaction, person, code, run, SAVE_FEATURE);
        const { requirement: row, expectation } = requirementIn(work, (one) => requirementCode(one) === requirement);
        if (isMine(row, version, work.person) && row.text === text) throw DONE_ALREADY;
        if (row.version !== version) throw changedBy(row, work.person, `changed ${requirement}`);
        if (row.state !== 'to_confirm')
          refuse('RULE-DIS-18', `${requirement} is decided already, so its wording stays. Write another expectation.`);
        const same = inForce(work.state).find((one) => keyOf(one.text) === keyOf(text));
        if (same) refuse('RULE-DIS-11', `${requirementCode(same)} says this already, and it is confirmed.`, 'text');
        store.setWording(transaction, { ...work.stamp, id: row.id, text });
        raise(transaction, work, expectation); // so nobody explains away a wording that they did not see
        touch(transaction, work);
        work.write({
          ...{ action: CHANGE, text: `changed the wording of ${requirement}` },
        });
      });
      return reading.readExpectations(person, code, run);
    },

    /**
     * Answers to questions, or an explanation in own words, or both. given: { version: of the expectation, explanation: '' for
     * none, answers: [{ question, answer }] }. An explanation drops what waits. change: the one of the request key.
     */
    answerExpectation(person, code, run, expectation, { version, explanation: typed, answers }, changeOnce) {
      const explanation = cleanText(typed);
      const read = answers.map((one) => ({ question: oneLine(one.question), answer: cleanText(one.answer) }));
      const wrong = {};
      if (typed.trim() !== '' && (!saysSomething(explanation) || [...explanation].length > LONGEST_ANSWER))
        wrong.explanation = 'Write up to 2,000 characters.';
      if (explanation === '' && read.length === 0) wrong.explanation = 'Write what you meant.';
      read.forEach(({ question, answer }, index) => {
        if (!saysSomething(question) || [...question].length > LONGEST_QUESTION)
          wrong[`answers.${index}.question`] = 'This question cannot be read.';
        if (answer === '' || [...answer].length > LONGEST_ANSWER)
          wrong[`answers.${index}.answer`] = 'Write an answer of up to 2,000 characters.';
      });
      if (Object.keys(wrong).length > 0) wrongInput(wrong);
      return changeOnce((transaction) => {
        const work = begin(transaction, person, code, run, SAVE_FEATURE);
        const { stamp } = work;
        const one = expectationIn(work, expectation);
        const { row } = one;
        if (row.version !== version) throw changedBy(row, work.person, `changed ${expectation}`);
        if (explanation && !mayExplain(one)) {
          const isDraft = one.links.length === 0;
          const why = isDraft
            ? 'It is not translated yet, so change its words instead.'
            : 'Everything is confirmed. Write another expectation for what is different.';
          refuse('RULE-DIS-17', `${expectation} cannot be explained again. ${why}`);
        }
        const open = openQuestion(one);
        if (!explanation && row.is_to_translate === 0 && !open)
          refuse('RULE-DIS-12', `${expectation} is translated already. Explain it again instead.`);
        if (one.answers.length + read.length + (explanation ? 1 : 0) > MOST_ANSWERS)
          refuse('too_many', `${expectation} can have ${MOST_ANSWERS} answers. Write another expectation.`);

        for (const { question, answer } of read) {
          const asked = one.answers.find((known) => known.answer === '' && known.question === question);
          if (asked) store.setAnswer(transaction, { ...stamp, id: asked.id, answer });
          else store.addAnswer(transaction, { ...stamp, expectation: row.id, question, answer });
        }
        const dropped = explanation ? one.links.filter(({ waits }) => waits) : [];
        if (explanation) {
          store.removeOpenQuestions(transaction, { ...stamp, expectation: row.id });
          store.addAnswer(transaction, { ...stamp, expectation: row.id, question: '', answer: explanation });
          for (const { map, requirement } of dropped) {
            store.dropMap(transaction, { ...stamp, id: map.id });
            if (map.relation === 'brings')
              store.setState(transaction, { ...stamp, id: requirement.id, state: 'dropped' });
          }
        }
        raise(transaction, work, one, { isToTranslate: 1, ...(explanation ? { understood: '' } : {}) });
        touch(transaction, work);
        const what = read.length === 1 ? 'a question' : countOf(read.length, 'question');
        work.write({
          action: ANSWER,
          text: explanation ? `explained ${expectation} again` : `answered ${what} about ${expectation}`,
          changed:
            dropped.length > 0
              ? [{ field: REQUIREMENTS, before: dropped.map(codeOf).join(', '), after: 'No longer proposed' }]
              : [],
        });
        if (dropped.some(({ map }) => map.relation === 'brings')) work.count();
        return reading.readExpectations(person, code, run);
      });
    },
  };
}
