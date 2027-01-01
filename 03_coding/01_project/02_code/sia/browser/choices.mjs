// The parts "Business domain" and "Regions, data and compliance" of the project page. The server suggests and decides (AD-3).
import { choice, field, hintPlace, noticeOf, ticks } from '../../../../00_foundation/02_code/packages/browser/form.mjs';
import { html, show } from '../../../../00_foundation/02_code/packages/browser/html.mjs';
import { dayOf } from '../../../../00_foundation/02_code/packages/browser/time.mjs';

export const CHOICE_LABELS = {
  primary_domain: 'Primary domain',
  secondary_domain: 'Secondary domain',
  other_domain: 'Description of the domain',
  sub_domains: 'Sub-domains',
  other_sub_domains: 'Other sub-domains',
  regions: 'Regions',
  data_types: 'Sensitive data',
  packs: 'Compliance packs',
  packs_removed: 'Removed packs',
};
/** Nothing chosen. */
export const NO_CHOICES = {
  ...{ primary_domain: null, secondary_domain: null, other_domain: '', sub_domains: [], other_sub_domains: '' },
  ...{ regions: [], data_types: [], packs: [], packs_removed: [] },
};
const [OTHER, NONE] = ['other', 'none']; // always there: "Other", and "None of these" for sensitive data
const GONE = 'No longer offered';

/* ---- Names ---- */
const domainOf = (id, { domains }) => domains.find((one) => one.id === id);
const namesIn = (items, ids) =>
  items
    .filter(({ id }) => ids.includes(id))
    .map(({ short_name, name }) => short_name ?? name)
    .join(', ');
/** What is chosen in one field, for people. Texts are given back as they are. */
export function nameOfChoice(field, value, options) {
  const { domains, regions, data_types, packs } = options;
  const parts = domains.flatMap(({ name, sub_domains }) =>
    sub_domains.map((one) => ({ ...one, name: `${name}: ${one.name}` })),
  );
  const lists = { sub_domains: parts, regions, data_types, packs, packs_removed: packs };
  if (lists[field]) return namesIn(lists[field], value);
  return field.endsWith('ary_domain') ? (domainOf(value, options)?.name ?? '') : value;
}
/**
 * After a conflict: a sub-domain has a place only under its domain. So who has chosen one keeps their domains with it.
 * mine: what the form will show. values: all that the person had chosen.
 */
export function withDomains(mine, values, { domains }) {
  const chosen = domains.filter(({ id }) => domainsOf(mine).includes(id)).flatMap(({ sub_domains }) => sub_domains);
  if (mine.sub_domains.every((id) => chosen.some((one) => one.id === id))) return mine;
  const { primary_domain, secondary_domain } = values;
  return { ...mine, primary_domain, secondary_domain };
}
/** The packs with their revisions of now (RULE-CFG-15). */
export const packsInForce = (ids, { packs }) =>
  packs
    .filter(({ id }) => ids.includes(id))
    .map(({ short_name, revision }) => `${short_name} ${revision}`)
    .join(', ');

/* ---- Both cards ---- */
/** What is no longer offered is there only for a project that has it (RULE-CFG-16). ids: what is saved or chosen. */
const offeredOr = (items, ids) => items.filter(({ id, offered }) => offered || ids.includes(id));
const withTag = (items) => items.map(({ id, name, offered }) => ({ id, name, tag: !offered && GONE }));
const domainsOf = ({ primary_domain, secondary_domain }) => [primary_domain, secondary_domain].filter(Boolean);

/** values: what the form shows. saved: what the project has. isFixed: only to read. */
export function domainCard(values, saved, { options, isFixed }) {
  const domains = offeredOr(options.domains, [...domainsOf(saved), ...domainsOf(values)]).map(
    ({ id, name, offered }) => ({ id, name: offered ? name : `${name} (no longer offered)` }),
  );
  const list = (name, label, none) =>
    choice({ ...{ name, label, none, isFixed }, options: domains, value: values[name] });
  return html`<section class="card"><h2>2. Business domain</h2>
    ${!isFixed && html`<div aria-live="polite" data-domains></div>`}
    <div class="two">${list('primary_domain', CHOICE_LABELS.primary_domain, isFixed ? 'Not chosen yet' : 'Choose a domain')}
      ${list('secondary_domain', `${CHOICE_LABELS.secondary_domain} (optional)`, 'None')}</div>
    <div data-other${!domainsOf(values).includes(OTHER) && html` hidden`}>${field({
      ...{ name: 'other_domain', label: 'Describe the domain', value: values.other_domain, longest: 80 },
      ...{ autocomplete: 'off', isFixed },
    })}</div>
    <div data-sub-domains>${subDomains(values, saved, { options, isFixed })}</div>${hintPlace('sub_domains')}
    ${field({
      ...{ name: 'other_sub_domains', label: `${CHOICE_LABELS.other_sub_domains} (optional)`, longest: 200 },
      ...{ value: values.other_sub_domains, autocomplete: 'off', isFixed },
    })}</section>`;
}

/** Under the name of each domain, because two can have a sub-domain with the same name. */
const subDomains = (values, saved, { options, isFixed }) =>
  domainsOf(values)
    .map((id) => domainOf(id, options))
    .filter((domain) => domain?.sub_domains.length > 0)
    .map(({ name, sub_domains }) =>
      ticks({
        ...{ name: 'sub_domains', legend: `Sub-domains of ${name}`, chosen: values.sub_domains, isFixed },
        options: withTag(offeredOr(sub_domains, [...saved.sub_domains, ...values.sub_domains])),
      }),
    );

/** owner: the field of the compliance owner. */
export function complianceCard(values, saved, { options, isFixed, owner }) {
  const list = (name, legend) =>
    html`${ticks({
      ...{ name, legend, chosen: values[name], isFixed },
      options: withTag(offeredOr(options[name], [...saved[name], ...values[name]])),
    })}${hintPlace(name)}`;
  return html`<section class="card"><h2>3. Regions, data and compliance</h2>
    ${list('regions', 'Where will it be used?')}${list('data_types', 'Which sensitive data will it hold?')}
    <fieldset class="plain" aria-describedby="packs-hint"><legend>${CHOICE_LABELS.packs}</legend>
      <p class="muted small above">The rules of the chosen packs are added to the prompts. The packs are checklists, not legal advice. "Starter" means that no expert has confirmed the pack yet.</p>
      <div data-packs tabindex="-1">${plainPacks([...saved.packs, ...values.packs], values.packs, options, isFixed)}</div>
      <div role="status" data-packs-failed></div><p class="sr" role="status" data-packs-said></p></fieldset>
    <div class="under">${hintPlace('packs')}</div>${owner}</section>`;
}

/* ---- Packs ---- */
const GROUPS = {
  suggested: 'Suggested for this project',
  chosen_earlier: 'Chosen earlier, no longer suggested',
  only_project: 'Only this project',
  any_project: 'For any project',
};
const sentence = (text) => (text.endsWith('.') ? text : `${text}.`);
const confirmation = ({ by, on }) => `Confirmed by: ${by}, ${dayOf(on)}.`;
/** pack: of a suggestion, or of the options, which know no reason. */
function packLine({ id, name, reason, confirmed, offered, check_region }, { isTicked, isFixed, isUnsaved }) {
  const tags = [
    !offered && GONE,
    !confirmed && 'Starter',
    check_region && 'check the region',
    isUnsaved && 'not saved yet',
  ];
  const text = [reason && sentence(reason), confirmed && confirmation(confirmed)].filter(Boolean).join(' ');
  return html`<label class="pick"><input type="checkbox" id="packs-${id}" name="packs" value="${id}"${
    isTicked && html` checked`
  }${isFixed && html` disabled`}><span><b>${name}</b>${tags
    .filter(Boolean)
    .map((tag) => html` <span class="tag">${tag}</span>`)}<br><span class="muted small">${text}</span></span></label>`;
}

/** Until the suggestions are there: the packs with these ids. */
const plainPacks = (ids, chosen, { packs }, isFixed) =>
  packs
    .filter(({ id }) => ids.includes(id))
    .map((pack) => packLine(pack, { isTicked: chosen.includes(pack.id), isFixed }));

/** code: of a saved project, which can have packs of its own (RULE-CFG-51). */
function packList({ packs, not_covered }, optionsOf, code) {
  const group = (name) => packs.filter((pack) => pack.group === name);
  const part = (name, empty) => {
    const lines = group(name).map((pack) => packLine(pack, optionsOf(pack)));
    return (lines.length > 0 || empty) && html`<h3>${GROUPS[name]}</h3>${lines.length > 0 ? lines : empty}`;
  };
  const nothing = html`<p class="muted small">Nothing yet. Choose a domain, a region and the data types first.</p>`;
  return html`${part('suggested', nothing)}${part('chosen_earlier')}${
    code &&
    html`${part('only_project', html`<p class="muted small">None yet.</p>`)}<p class="small"><a id="own-packs" href="#/projects/${code}/packs">Packs of this project</a></p>`
  }${part('any_project')}${
    not_covered.length > 0 &&
    html`<div class="note warn under"><div><b>Not covered by a pack.</b> ${not_covered.join(' ')} Ask the compliance owner.</div></div>`
  }`;
}

/* ---- Domains that fit the text ---- */
function domainHint(found, { title, description, primary_domain, secondary_domain }, options) {
  if (!title.trim() && !description.trim())
    return html`<p class="muted small above">Enter a title and a description to get a suggestion.</p>`;
  const [first, second] = found;
  if (!first)
    return html`<p class="muted small above">No suggestion: the text does not point to a known domain. Choose one below.</p>`;
  const isInUse = first.id === primary_domain && (!second || second.id === secondary_domain);
  const names = found.map(
    ({ id }, index) => `${nameOfChoice('primary_domain', id, options)} (${index ? 'secondary' : 'primary'})`,
  );
  const words = found.flatMap((one) => one.words).map((word) => `"${word}"`);
  return html`<div class="note info"><div><b>Suggested: ${names.join(', ')}.</b> The text mentions ${words.join(', ')}.</div>${
    isInUse ? html`<span>In use</span>` : html`<button type="button" data-use>Use suggestion</button>`
  }</div>`;
}

/**
 * Makes both cards work. values: what the form shows. saved, code: what the project has, or undefined for a new one.
 * own: { packs: whether the person decided another thing about a pack than what is saved, decided: the ids of the packs
 * whose ticks they changed }, which this changes. isFixed: only to read.
 */
export function startChoices(element, { options, code, values, saved, own, isFixed }) {
  const before = saved ?? NO_CHOICES;
  const place = (name) => element.querySelector(`[data-${name}]`);
  const input = (name) => element.querySelector(`#${name}`);
  let { packs, packs_removed: removed } = values; // the list of packs comes and goes, so they are kept here
  const subs = new Set(values.sub_domains); // also those of a domain that is not chosen now, while the page is open
  let parked; // a secondary domain that had to go because it became the primary one
  let shown; // the last suggestions
  let said;

  const ticked = (name) =>
    [...element.querySelectorAll(`input[name="${name}"]:checked`)].map(({ value }) => value).sort();
  const now = () => {
    if (isFixed) return values;
    const domains = {
      primary_domain: input('primary_domain').value || null,
      secondary_domain: input('secondary_domain').value || null,
    };
    return {
      ...domains,
      other_domain: domainsOf(domains).includes(OTHER) ? input('other_domain').value : '', // nobody sees it otherwise
      ...{ sub_domains: ticked('sub_domains'), other_sub_domains: input('other_sub_domains').value },
      ...{ regions: ticked('regions'), data_types: ticked('data_types'), packs, packs_removed: removed },
    };
  };

  /** Only when something is different, because it takes the focus and a screen reader reads it again. */
  const texts = new Map();
  const renew = (name, content) => {
    if (texts.get(name) === String(content)) return;
    texts.set(name, String(content));
    const { id } = place(name).contains(document.activeElement) ? document.activeElement : {};
    show(place(name), content);
    // What had the focus can be gone, for example "Try again".
    if (id) (element.querySelector(`#${id}`) ?? place('packs')).focus();
  };
  const showPacks = () => {
    renew(
      'packs',
      packList(
        shown,
        ({ id }) => {
          const isTicked = packs.includes(id);
          return {
            isTicked,
            isFixed,
            isUnsaved: isTicked && saved && !saved.packs.includes(id) && !own.decided.includes(id),
          };
        },
        code,
      ),
    );
  };

  /** The primary domain cannot be chosen as the secondary one too. The keyboard passes over it. */
  const closePrimary = () => {
    const { value } = input('primary_domain');
    for (const option of input('secondary_domain').options) option.disabled = value !== '' && option.value === value;
  };
  /** The keyboard passes over other domains on its way. What was chosen before comes back with its domain. */
  const changeDomains = (name) => {
    const [first, second] = [input('primary_domain').value, input('secondary_domain')];
    if (name === 'secondary_domain') parked = undefined;
    else if (first && second.value === first) {
      parked = first;
      second.value = '';
    } else if (parked && parked !== first) {
      second.value = parked;
      parked = undefined;
    }
    closePrimary();
    const chosen = now();
    place('other').hidden = !domainsOf(chosen).includes(OTHER);
    renew('sub-domains', html`${subDomains({ ...chosen, sub_domains: [...subs] }, before, { options })}`);
  };
  /** "None of these" stands alone. */
  const changeData = ({ value, checked }) => {
    if (!checked) return;
    for (const one of element.querySelectorAll('input[name="data_types"]:checked'))
      if ((one.value === NONE) !== (value === NONE)) one.checked = false;
  };
  const changePack = ({ value: id, checked }) => {
    const without = (list) => list.filter((one) => one !== id);
    const { group } = shown?.packs.find((pack) => pack.id === id) ?? {};
    // A tick for a pack that SIA never suggests is no decision against a suggestion, when it was never saved.
    const isKnown = before.packs.includes(id) || before.packs_removed.includes(id);
    const isDecision = !checked && (!['any_project', 'only_project'].includes(group) || isKnown);
    packs = (checked ? [...without(packs), id] : without(packs)).sort();
    removed = (isDecision ? [...without(removed), id] : without(removed)).sort();
    own.decided = [...new Set([...own.decided, id])];
    const isOther = (list, earlier) => own.decided.some((one) => list.includes(one) !== earlier.includes(one));
    own.packs = isOther(packs, before.packs) || isOther(removed, before.packs_removed);
  };

  if (!isFixed) {
    closePrimary();
    place('domains').onclick = ({ target }) => {
      if (!target.closest('[data-use]') || element.hasAttribute('aria-busy')) return;
      const [first, second] = shown.domains;
      input('primary_domain').value = first.id;
      if (second) input('secondary_domain').value = second.id;
      for (const name of second ? ['secondary_domain', 'primary_domain'] : ['primary_domain'])
        input(name).dispatchEvent(new Event('input', { bubbles: true })); // the same as choosing it
      input('primary_domain').focus();
    };
  }

  return {
    values: now,
    /** With every change of the form. Gives whether the suggestions can be others now. */
    typed(target) {
      const { name } = target;
      if (name === 'primary_domain' || name === 'secondary_domain') changeDomains(name);
      if (name === 'sub_domains') subs[target.checked ? 'add' : 'delete'](target.value);
      if (name === 'data_types') changeData(target);
      if (name === 'packs') changePack(target);
      return ['primary_domain', 'secondary_domain', 'regions', 'data_types', 'packs', 'title', 'description'].includes(
        name,
      );
    },
    /** found: what the server suggests. text: { title, description }. keepsTicks: SIA must not change what was sent. */
    use(found, text, { keepsTicks = false } = {}) {
      shown = found;
      if (!isFixed && !keepsTicks)
        packs = found.packs
          .filter(({ chosen }) => chosen)
          .map(({ id }) => id)
          .sort();
      showPacks();
      renew('packs-failed', html``);
      if (!isFixed) renew('domains', domainHint(found.domains, { ...text, ...now() }, options));
      const line = found.packs.filter(({ group }) => group === 'suggested').map(({ name }) => name);
      const isFirst = said === undefined;
      const sum = line.length > 0 ? `Suggested packs: ${line.join(', ')}.` : 'No pack is suggested.';
      if (!isFirst && sum !== said) place('packs-said').textContent = sum;
      said = sum;
    },
    /** No suggestions came. What was there before stays. again(): asks once more. */
    failed(again) {
      // With what the person has just changed, so that a wrong key can be taken back.
      const ids = [...before.packs, ...values.packs, ...own.decided];
      if (!shown) renew('packs', html`${plainPacks(ids, packs, options, isFixed)}`);
      const problem = 'The suggestions could not be loaded. The chosen packs stay as they are.';
      renew(
        'packs-failed',
        html`${noticeOf(problem)}<button type="button" id="packs-again" data-more>Try again</button>`,
      );
      place('more').onclick = () => {
        texts.delete('packs-failed'); // so that the next failure is said again
        again();
      };
    },
  };
}
