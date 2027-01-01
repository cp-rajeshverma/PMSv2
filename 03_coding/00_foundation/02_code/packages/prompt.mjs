// What the prompts of all stages have in common: filling them in, what they are made from, and how a trial is called. Pure
// functions. project: of describe in 01_project.
import { createHash } from 'node:crypto';

const NOT_STATED = 'Not stated';
const NONE = 'None';

/** One pass, so what a person wrote is never searched for a placeholder. A name without a value is a mistake of ours. */
export function fill(text, values) {
  return text.replace(/\{\{(\w+)\}\}/g, (_found, name) => {
    if (!Object.hasOwn(values, name)) throw new Error(`Nothing is known for the placeholder ${name}`);
    return values[name];
  });
}

export function projectText({ title, description, customer, domains, regions, data_types, packs }) {
  const lines = {
    Title: title,
    Description: description,
    Customer: customer,
    Domains: domains.join(', '),
    Regions: regions.join(', '),
    'Sensitive data': data_types.join(', '),
    'Compliance packs': packs.map(({ short_name }) => short_name).join(', '),
  };
  return Object.entries(lines)
    .map(([name, value]) => `${name}: ${value || NOT_STATED}`)
    .join('\n');
}

/** rules: of rulesFor of the library. */
export const rulesText = (rules) =>
  rules
    .map((pack) => [pack.short_name, ...pack.rules.map(({ id, title, text }) => `${id} ${title}: ${text}`)].join('\n'))
    .join('\n\n') || NONE;

/** As people count them, whatever line breaks the browser sent. */
export const charactersOf = (text) => [...text.replace(/\r\n?/g, '\n')].length;

/* ---- What a prompt was made from. inputs: as in the contracts, a hash for each thing ---- */
export const hashOf = (text) => createHash('sha256').update(text).digest('hex');

/** The names of what differs. Both: as "inputs" in the contract. What came or went counts too. */
export const changedIn = (earlier, now) =>
  [...new Set([...Object.keys(earlier), ...Object.keys(now)])].filter((id) => earlier[id] !== now[id]);

/** Whose template it is: the two words of the contract. One that an earlier version of a page kept says nothing. */
export const ownerOf = ({ own }) => (own ? 'project' : 'platform');
/**
 * RULE-CFG-52 of 08_configuration: a project began or ended its own template since the prompt was made. The revisions of the two
 * say nothing about each other. Another revision of the same one is no warning.
 */
export const changedTemplate = ({ template_of: of = 'platform' }, template) =>
  of === ownerOf(template) ? [] : ['The template'];

/** What makes it another prompt: other answers, texts, template or project, but not the time. As a text, in one order. */
export const basisOf = ({ inputs, template, template_of: of = 'platform', configuration }) =>
  JSON.stringify([
    Object.entries(inputs).sort(),
    of === 'platform' ? template : `${of} ${template}`, // as it was before a project could have its own
    Object.entries(configuration).sort(),
  ]);

/* ---- A prompt that is made with a draft of the template (RULE-CFG-50): B-trial, of an own template B-own-trial ---- */
const TRIAL = '-trial';
const OWN_TRIAL = `-own${TRIAL}`;
export const isTrial = (prompt) => prompt.endsWith(TRIAL);
export const isOwnTrial = (prompt) => prompt.endsWith(OWN_TRIAL);
export const withoutTrial = (prompt) => prompt.slice(0, isOwnTrial(prompt) ? -OWN_TRIAL.length : -TRIAL.length);
export const trialOf = (prompt, own) => `${prompt}${own ? OWN_TRIAL : TRIAL}`;
/** What a person reads behind the title of such a prompt. */
export const trialTitle = (prompt) =>
  `with a draft of ${isOwnTrial(prompt) ? 'the own template of the project' : 'its template'}`;
