/* SIA and RAM mockup, capability 06_usage: what the work used and what it would cost. All data is invented.
   SIA shows every entry, the sums and the price list. RAM shows what SIA published: by stage and outcome, and by session. */
(function () {
  'use strict';
  const { esc, state, toast, dialog } = Shell;
  const SIZE = 10; /* The product shows 50 entries and 20 sessions on a page. The mockup shows fewer, so that the buttons can be tried */
  const STAGES = ['Initiation & Governance', 'Discovery & UX', 'Business Requirements', 'Solution Design', 'Agile Planning', 'Build', 'Testing', 'Release & Deployment', 'Go-Live & Hypercare'];
  const num = v => v.toLocaleString('en-US'), plural = (k, one, many) => `${num(k)} ${k === 1 ? one : many}`;
  /* Money is whole millionths of a US dollar. RULE-USE-17 */
  const money = a => a === null ? 'No price' : a > 0 && a < 10000 ? 'less than $0.01' : `$${(Math.floor((a + 5000) / 10000) / 100).toLocaleString('en-US', { minimumFractionDigits: 2 })}`;
  const OPUS = 'Claude Opus 5.6', HAIKU = 'Claude Haiku 5.5', RAJESH = 'Rajesh V', RAVI = 'Ravi Menon';

  /* RULE-USE-08 and RULE-USE-13, with 2.7 characters for one token, or 3 when the model is not stated. $4 in, $20 out */
  let session = 100;
  const guess = (day, from, to, by, run, stage, type, sub, text, outcome, prompt, answer, model, fresh = true) => {
    const per = model ? 27 : 30, input = Math.ceil(prompt * 10 / per), output = Math.ceil(answer * 10 / per);
    if (fresh) session++;
    return { day, from, to, by, run, stage, type, sub, text, outcome, model, source: 'Estimated', input, write: 0, read: 0, output, cost: model ? input * 4 + output * 20 : null, rates: model ? '$4 in and $20 out for a million tokens' : '', session, characters: [prompt, answer, per / 10] };
  };
  const logged = (day, from, to, stage, type, sub, text, outcome, model, input, write, read, output, cost, s, note = '') => ({ day, from, to, by: '', run: '', stage, type, sub, text, outcome, model, source: 'Measured', input, write, read, output, cost, rates: '', session: s, note });
  const vision = (c, ...rest) => ['Draft', `Chunk ${c}`, `Vision chunk ${c} drafted`, 'Vision', ...rest];
  const journey = (c, ...rest) => ['Draft', `Chunk ${c}`, `Journey ${c} drafted`, 'Journeys and screens', ...rest];
  const brd = (c, ...rest) => ['Draft', `Chunk ${c}`, `BRD chunk ${c} drafted`, 'BRD', ...rest];
  const ALL = [
    logged('24 Nov 2026', '09:10', '11:40', 0, 'Planning', 'Way forward', 'First plan, and the list of features', 'Platform roadmap', OPUS, 12, 120890, 506889, 10390, 1276300, 1, 'Logged afterwards from the transcript'),
    logged('24 Nov 2026', '09:12', '11:40', 0, 'Planning', 'Way forward', 'First plan, and the list of features', 'Platform roadmap', HAIKU, 6, 59461, 55001, 4628, 10300, 1),
    logged('25 Nov 2026', '10:00', '12:30', 1, 'Mockup', 'UX foundation', 'Frame, theme and first screens', 'UX foundation', OPUS, 40, 231004, 2360300, 33406, 3296100, 2),
    logged('26 Nov 2026', '14:00', '16:20', 3, 'Design', 'Architecture', 'Architecture with 14 rules', '', OPUS, 44, 268310, 2706482, 39106, 3663100, 3),
    guess('2 Dec 2026', '14:10', '14:16', RAJESH, 'RUN-001', 0, ...vision('A', 3424, 2700, OPUS)),
    guess('3 Dec 2026', '09:30', '09:38', RAJESH, 'RUN-001', 0, ...vision('B', 3900, 3300, OPUS)),
    guess('10 Dec 2026', '10:31', '10:39', RAJESH, 'RUN-002', 0, ...vision('A', 3424, 2700, OPUS)),
    guess('10 Dec 2026', '10:50', '10:58', RAJESH, 'RUN-002', 0, ...vision('B', 3900, 3600, OPUS), false),
    guess('11 Dec 2026', '15:02', '15:11', RAVI, 'RUN-002', 1, ...journey('UJ-01', 8800, 5200, OPUS)),
    guess('19 Dec 2026', '09:05', '09:12', RAJESH, 'RUN-003', 0, 'Questions', 'What is missing', 'Asked what is missing in the vision', 'Vision', 4774, 600, OPUS),
    guess('19 Dec 2026', '10:10', '10:15', RAJESH, 'RUN-003', 0, ...vision('A', 3424, 2700, ''), false),
    guess('19 Dec 2026', '11:20', '11:25', RAJESH, 'RUN-003', 0, ...vision('B', 3424, 5400, OPUS)),
    guess('19 Dec 2026', '11:40', '11:49', RAJESH, 'RUN-003', 0, ...vision('C', 5200, 4600, OPUS), false),
    guess('19 Dec 2026', '12:05', '12:11', RAJESH, 'RUN-003', 0, ...vision('D', 4100, 2200, OPUS), false),
    guess('20 Dec 2026', '09:15', '09:27', RAJESH, 'RUN-003', 0, ...vision('E', 6900, 7800, OPUS)),
    guess('21 Dec 2026', '10:02', '10:12', RAVI, 'RUN-003', 1, ...journey('UJ-01', 8800, 5400, OPUS)),
    guess('21 Dec 2026', '10:40', '10:52', RAVI, 'RUN-003', 1, ...journey('UJ-02', 9100, 6100, OPUS), false),
    guess('22 Dec 2026', '14:30', '14:41', RAJESH, 'RUN-003', 2, ...brd('A', 14200, 8900, OPUS)),
    guess('22 Dec 2026', '15:20', '15:33', RAJESH, 'RUN-003', 2, ...brd('A', 14900, 9100, OPUS), false),
    guess('24 Dec 2026', '09:40', '09:52', RAJESH, 'RUN-003', 2, ...brd('B', 18400, 9800, OPUS)),
    guess('24 Dec 2026', '10:15', '10:26', RAJESH, 'RUN-003', 2, ...brd('C', 17600, 8700, ''), false)
  ];
  const tokens = e => e.input + e.write + e.read + e.output;
  const sum = list => {
    const priced = list.filter(e => e.cost !== null), about = list.filter(e => e.source === 'Estimated');
    return { entries: list.length, tokens: list.reduce((s, e) => s + tokens(e), 0), about: about.reduce((s, e) => s + tokens(e), 0), cost: priced.length ? priced.reduce((s, e) => s + e.cost, 0) : null, aboutCost: about.reduce((s, e) => s + (e.cost ?? 0), 0), none: list.length - priced.length };
  };
  const noPrice = k => `${plural(k, 'entry has', 'entries have')} no price`;
  /* "7,303 tokens, $0.06, estimated. 1 entry has no price" */
  const fact = s => !s.entries ? 'Not measured yet' : `${num(s.tokens)} tokens, ${s.cost === null ? 'no price' : money(s.cost)}${s.about ? s.about === s.tokens ? ', estimated' : ', partly estimated' : ''}${s.cost !== null && s.none ? `. ${noPrice(s.none)}` : ''}`;
  const share = s => !s.about ? 'All measured' : s.about === s.tokens ? 'All estimated' : `${num(s.about)} of them estimated`;
  const tile = (l, v, d) => `<div class="kpi"><div class="l">${l}</div><div class="v num">${v}</div><div class="d">${d}</div></div>`;
  const tiles = (s, more) => `<div class="kpis">${tile('Tokens', num(s.tokens), share(s))}${tile('Cost at list price', money(s.cost), [s.aboutCost && `${money(s.aboutCost)} of it estimated`, s.none && noPrice(s.none)].filter(Boolean).join('. ') || 'In US dollars')}${more}</div>`;
  const WHAT = 'Cost is calculated with the list prices of the providers in US dollars, also when somebody has a subscription. It is not a bill.';
  const ESTIMATE = 'Estimated from the length of prompt and answer. What the assistant thought, and what else was in its chat, is not included.';
  const pager = (page, pages, label) => pages < 2 ? '' : `<div class="row pager" role="group" aria-label="${label}"><button data-page="${page - 1}" ${page === 1 ? 'disabled' : ''}>Newer</button><span class="small num">Page ${page} of ${pages}</span><button data-page="${page + 1}" ${page === pages ? 'disabled' : ''}>Older</button></div>`;
  const cut = (list, page, size) => { const pages = Math.max(1, Math.ceil(list.length / size)), at = Math.min(Math.max(1, page), pages); return { rows: list.slice((at - 1) * size, at * size), at, pages }; };
  const priceText = s => s.cost === null ? '<span class="muted">No price</span>' : money(s.cost);
  const denied = () => state({ title: 'Usage is not shown to you', text: 'Tokens and cost are shown only to people of the company that runs this platform.', action: '' });

  window.UsageScreens = function ({ app, common, retry, render, level, sample, current, runs, notice = () => '' }) {
    const mine = () => current() === sample ? ALL : [], ofRun = id => mine().filter(e => e.run === id);
    const outside = st => st === 'As person of a customer';

    /* ---- SIA: the usage of one project ---- */
    let filter = { run: '', stage: '', source: '', page: 1 };
    function usagePage({ state: st }) {
      const page = { crumbs: ['Work', 'Usage'], title: 'Usage', html: common(st, 'Usage'), after: retry };
      if (outside(st)) page.html = denied();
      if (page.html) return page;
      const top = level(st) === 'platform', list = st === 'Empty' ? [] : mine();
      page.intro = `What the work on this project used, and what it would cost. ${WHAT}`;
      const scope = top ? '<div class="row" style="margin-bottom:16px"><span class="seg" role="group" aria-label="Which projects"><button aria-pressed="true">This project</button><button data-all aria-pressed="false">All projects</button></span></div>' : '';
      page.after = v => { retry(v); usageEvents(v); };
      if (!list.length) { page.html = scope + state({ title: 'No usage yet', text: 'The first entry appears when somebody reads an answer that was pasted, for example in the vision.', action: '<a class="btn primary" href="#/vision">Open the vision canvas</a>' }); return page; }
      const names = [...new Set(list.map(e => e.run).filter(Boolean))].sort().reverse(), kept = list.filter(e => (!filter.run || (filter.run === 'none' ? !e.run : e.run === filter.run)) && (filter.stage === '' || e.stage === +filter.stage) && (!filter.source || e.source === filter.source));
      const s = sum(kept), { rows, at, pages } = cut([...kept].reverse(), filter.page, SIZE), option = (v, l, on) => `<option value="${esc(v)}" ${String(on) === String(v) ? 'selected' : ''}>${esc(l)}</option>`;
      const status = id => runs.has(id) ? '' : ' <span class="tag">Deleted</span>', runLink = id => runs.has(id) ? `<a href="#/runs/${id}">${id}</a>` : id;
      const count = `<b tabindex="-1" id="count">${plural(kept.length, 'entry', 'entries')}</b>`;
      page.html = `${scope}${tiles(s, tile('Entries', num(s.entries), filter.run || filter.stage !== '' || filter.source ? 'With these filters' : 'Of the whole project'))}
        <section class="card"><h2>By run</h2><div class="scroll" tabindex="0" role="region" aria-label="Usage by run"><table><thead><tr><th scope="col">Run</th><th scope="col">Entries</th><th scope="col">Tokens</th><th scope="col">Cost</th></tr></thead><tbody>${[...names, ''].map(id => { const r = sum(list.filter(e => e.run === id)); return `<tr><td>${id ? runLink(id) + status(id) : 'Not from a run'}</td><td class="num">${r.entries}</td><td class="num">${num(r.tokens)}</td><td class="num">${priceText(r)}${r.none && r.cost !== null ? `<br><span class="muted">${noPrice(r.none)}</span>` : ''}</td></tr>`; }).join('')}</tbody></table></div></section>
        <form class="card filters" aria-label="Filter the entries">
          <div class="field"><label for="u-run">Run</label><select id="u-run" name="run">${option('', 'All', filter.run)}${names.map(id => option(id, id, filter.run)).join('')}${option('none', 'Not from a run', filter.run)}</select></div>
          <div class="field"><label for="u-stage">Stage</label><select id="u-stage" name="stage">${option('', 'All', filter.stage)}${[...new Set(list.map(e => e.stage))].sort().map(k => option(k, `${k} ${STAGES[k]}`, filter.stage)).join('')}</select></div>
          <div class="field"><label for="u-source">Kind</label><select id="u-source" name="source">${option('', 'All', filter.source)}${['Measured', 'Estimated'].map(k => option(k, k, filter.source)).join('')}</select></div></form>
        ${kept.length ? `<section class="card"><div class="row" style="margin-bottom:12px">${count}${pager(at, pages, 'Pages, above the list')}</div>
        <div class="scroll" tabindex="0" role="region" aria-label="Entries"><table class="log"><thead><tr><th scope="col">When</th><th scope="col">What</th><th scope="col">Run</th><th scope="col">Model</th><th scope="col">Tokens</th><th scope="col">Cost</th></tr></thead><tbody>${rows.map(entry).join('')}</tbody></table></div>
        <div style="margin-top:12px">${pager(at, pages, 'Pages, below the list')}</div></section>` : state({ title: 'No entry matches these filters', text: `${plural(list.length, 'entry is', 'entries are')} hidden.`, action: '<button data-clear>Show all entries</button>' })}`;
      return page;

      function entry(e) {
        const how = e.characters ? `<p>${ESTIMATE}</p><p>Prompt: ${num(e.characters[0])} characters ÷ ${e.characters[2]} = ${num(e.input)} tokens. Answer: ${num(e.characters[1])} characters ÷ ${e.characters[2]} = ${num(e.output)} tokens.</p><p>${e.rates ? `Price then: ${e.rates}.` : 'The model was not stated, so there is no price.'}</p>`
          : `<p>Measured, from the token log. Input ${num(e.input)}, written to the cache ${num(e.write)}, read from the cache ${num(e.read)}, output ${num(e.output)}.</p>${e.note ? `<p>Note: ${esc(e.note)}</p>` : ''}`;
        return `<tr><td style="white-space:nowrap">${e.day}<br><span class="muted">${e.from} to ${e.to}</span></td><td class="what">${esc(e.text)}<br><span class="muted">${e.stage} ${STAGES[e.stage]} · ${esc(e.outcome || 'Outcome not stated')}${e.by ? ` · ${e.by}` : ''}</span><details class="small"><summary>How it was counted</summary><div class="muted">${how}</div></details></td><td style="white-space:nowrap">${e.run ? runLink(e.run) + status(e.run) : '<span class="muted">None</span>'}</td><td>${e.model || '<span class="muted">Not stated</span>'}</td><td class="num">${num(tokens(e))}<br><span class="tag">${e.source}</span></td><td class="num" style="white-space:nowrap">${e.cost === null ? '<span class="muted">No price</span>' : money(e.cost)}</td></tr>`;
      }
    }
    function usageEvents(v) {
      const again = (more, focus) => { filter = { ...filter, ...more }; render(); document.querySelector(focus)?.focus(); };
      v.querySelectorAll('.filters select').forEach(s => { s.onchange = () => again({ [s.name]: s.value, page: 1 }, `#${s.id}`); });
      v.querySelectorAll('[data-page]').forEach(b => { b.onclick = () => again({ page: +b.dataset.page }, '#count'); });
      const clear = v.querySelector('[data-clear]'); if (clear) clear.onclick = () => again({ run: '', stage: '', source: '', page: 1 }, '#count');
      const all = v.querySelector('[data-all]'); if (all) all.onclick = () => { location.hash = '#/usage/all'; };
    }

    /* ---- SIA: every project, for platform admins ---- */
    function allPage({ state: st }) {
      const page = { crumbs: ['Work', ['Usage', '#/usage'], 'All projects'], title: 'Usage of all projects', intro: `One line for each project with usage, for its customer. ${WHAT}`, after: v => { retry(v); const one = v.querySelector('[data-one]'); if (one) one.onclick = () => { location.hash = '#/usage'; }; } };
      page.html = common(level(st) === 'platform' || !['Populated', 'Empty', 'As person of a customer', 'As team member'].includes(st) ? st : 'No permission', 'Usage');
      if (page.html) return page;
      const sdc = sum([guess('20 Dec 2026', '09:00', '09:10', RAJESH, 'RUN-001', 0, ...vision('A', 3424, 2700, ''))]), own = sum(ALL);
      const total = { entries: own.entries + 1, tokens: own.tokens + sdc.tokens, about: own.about + sdc.about, cost: own.cost, aboutCost: own.aboutCost, none: own.none + sdc.none };
      page.html = `<div class="row" style="margin-bottom:16px"><span class="seg" role="group" aria-label="Which projects"><button data-one aria-pressed="false">This project</button><button aria-pressed="true">All projects</button></span></div>${tiles(total, tile('Entries', total.entries, '2 projects'))}
        <section class="card"><h2>By project</h2><div class="scroll" tabindex="0" role="region" aria-label="Usage by project"><table><thead><tr><th scope="col">Customer</th><th scope="col">Project</th><th scope="col">Entries</th><th scope="col">Tokens</th><th scope="col">Cost</th></tr></thead><tbody>
        ${[['AISMITH', 'Software Development Center', 'SDC', sdc], ['SOFTSMITH', sample, 'SIARAM', own]].map(([c, t, code, s]) => `<tr><td>${c}</td><td>${t} <span class="tag mono">${code}</span></td><td class="num">${s.entries}</td><td class="num">${num(s.tokens)}<br><span class="muted">${share(s)}</span></td><td class="num">${priceText(s)}${s.none && s.cost !== null ? `<br><span class="muted">${noPrice(s.none)}</span>` : ''}</td></tr>`).join('')}</tbody></table></div></section>`;
      return page;
    }

    /* ---- SIA: the price list ---- */
    const FIRST = { since: '30 Nov 2026', by: 'came with SIA' };
    const model = (code, name, per, r, long) => ({ code, provider: 'Anthropic', name, per, offered: true, price: { ...FIRST, r, long }, earlier: [] });
    const MODELS = [model('claude-fable-5-2', 'Claude Fable 5.2', '2.7', ['8', '40', '0.2', '10', '16']), model('claude-haiku-5-5', HAIKU, '2.7', ['0.1', '0.5', '0.01', '0.125', '0.2'], ['100000', '0.5', '2.5', '0.05', '0.625', '1']), model('claude-opus-5-6', OPUS, '2.7', ['4', '20', '0.2', '5', '8']), model('claude-sonnet-5-6', 'Claude Sonnet 5.6', '2.7', ['2', '10', '0.1', '2.5', '4'])];
    const KINDS = ['Input', 'Output', 'Read from the cache', 'Written to the cache for 5 minutes', 'Written to the cache for 1 hour'];
    function pricesPage({ state: st }) {
      const page = { crumbs: ['Configuration', 'Model prices'], title: 'Model prices', html: common(st === 'Empty' ? '' : st, 'The prices'), after: v => { retry(v); priceEvents(v); } };
      if (outside(st)) page.html = denied();
      if (page.html) return page;
      const top = level(st) === 'platform', d = x => x ? `$${x}` : '<span class="muted">None</span>';
      page.intro = 'What a million tokens cost, in US dollars. A new price counts from the moment it is saved. What was counted before keeps its cost.';
      page.actions = top ? '<button class="primary" id="addmodel">Add a model</button>' : '';
      const line = (m, r, label) => `<td class="num">${label}${d(r[0])}</td><td class="num">${d(r[1])}</td><td class="num">${d(r[2])}</td><td class="num">${d(r[3])}</td><td class="num">${d(r[4])}</td>`;
      page.html = `${top ? '' : '<div class="note info"><div>Only a platform admin changes models and prices.</div></div>'}<section class="card"><div class="scroll" tabindex="0" role="region" aria-label="Models and prices"><table><thead><tr><th scope="col">Model</th>${KINDS.map(k => `<th scope="col">${k.replace('Written to the cache for', 'Cache,').replace('Read from the cache', 'Cache, read')}</th>`).join('')}<th scope="col">Characters for one token</th><th scope="col">Since</th>${top ? '<th scope="col"><span class="sr">Actions</span></th>' : ''}</tr></thead><tbody>
        ${MODELS.map(m => `<tr><td><b>${esc(m.name)}</b>${m.offered ? '' : ' <span class="tag">Not offered</span>'}<br><span class="muted">${esc(m.provider)}</span> <span class="mono">${esc(m.code)}</span></td>${line(m, m.price.r, '')}<td class="num">${m.per}</td><td style="white-space:nowrap">${m.price.since}<br><span class="muted">${esc(m.price.by)}</span></td>${top ? `<td class="act"><button class="quiet" data-edit="${m.code}">Change<span class="sr"> ${esc(m.name)}</span></button></td>` : ''}</tr>
          ${m.price.long ? `<tr><td class="muted">Prompt with more than ${num(+m.price.long[0])} tokens</td>${line(m, m.price.long.slice(1), '')}<td></td><td></td>${top ? '<td></td>' : ''}</tr>` : ''}${m.earlier.map(p => `<tr><td class="muted">Until ${p.until}</td>${line(m, p.r, '')}<td></td><td>${p.since}<br><span class="muted">${esc(p.by)}</span></td>${top ? '<td></td>' : ''}</tr>`).join('')}`).join('')}</tbody></table></div></section>
        <p class="small muted">"Characters for one token" is used to estimate pasted answers. 2.7 was measured with Claude Opus 5.6 and English documents. When nobody says which model it was, SIA uses 3.</p>`;
      return page;
    }
    function priceEvents(v) {
      const field = (id, label, value, hint = '') => `<div class="field"><label for="${id}">${label}</label><input id="${id}" name="${id}" value="${esc(value)}" ${hint ? `aria-describedby="${id}h"` : ''}>${hint ? `<span class="hint" id="${id}h">${hint}</span>` : ''}</div>`;
      const AMOUNT = /^\d{1,4}(\.\d{1,6})?$/;
      const form = m => dialog({
        title: m ? `Change ${m.name}` : 'Add a model', confirm: m ? 'Save' : 'Add model',
        body: `${m ? '' : field('code', 'Name in the API of the provider', '', 'For example claude-opus-5-6. It cannot be changed later.') + field('provider', 'Provider', '') + field('mname', 'Name and version', '')}<div class="two">${KINDS.map((k, i) => field(`r${i}`, i < 2 ? k : `${k} (optional)`, m?.price.r[i] ?? '')).join('')}${field('per', 'Characters for one token', m?.per ?? '3', 'From 1 to 20')}</div>
          <details ${m?.price.long ? 'open' : ''}><summary>Other prices for long prompts</summary><div class="two" style="margin-top:12px">${field('over', 'For a prompt with more tokens than', m?.price.long?.[0] ?? '')}${KINDS.map((k, i) => field(`l${i}`, k, m?.price.long?.[i + 1] ?? '')).join('')}</div></details>
          ${m ? `<label class="pick"><input type="checkbox" name="offered" ${m.offered ? 'checked' : ''}><span>Offered when an answer is pasted</span></label>` : ''}<p class="small muted">Prices are US dollars for a million tokens. They count from now on.</p>`,
        onConfirm: (f, dlg) => {
          const wrong = ['r0', 'r1'].find(k => !AMOUNT.test(f.get(k)));
          if (wrong) { const i = dlg.querySelector(`#${wrong}`); i.setAttribute('aria-invalid', 'true'); let h = i.parentElement.querySelector('.fail'); if (!h) { h = document.createElement('span'); h.className = 'fail'; h.id = `${wrong}f`; i.after(h); i.setAttribute('aria-describedby', h.id); } h.textContent = 'Enter US dollars for a million tokens, for example 4 or 0.125.'; i.focus(); return false; }
          const r = KINDS.map((k, i) => f.get(`r${i}`)), long = f.get('over') ? [f.get('over'), ...KINDS.map((k, i) => f.get(`l${i}`))] : undefined;
          if (!m) MODELS.push({ code: f.get('code') || 'model-a', provider: f.get('provider') || 'Provider', name: f.get('mname') || 'Model A', per: f.get('per'), offered: true, price: { since: '26 Dec 2026', by: 'Meera Shah', r, long }, earlier: [] });
          else { if (String([r, long]) !== String([m.price.r, m.price.long])) { m.earlier.unshift({ ...m.price, until: '26 Dec 2026' }); m.price = { since: '26 Dec 2026', by: 'Meera Shah', r, long }; } m.per = f.get('per'); m.offered = f.get('offered') !== null; }
          render(); toast(m ? `${m.name} saved.` : 'Model added.');
        }
      });
      const add = v.querySelector('#addmodel'); if (add) add.onclick = () => form();
      v.querySelectorAll('[data-edit]').forEach(b => { b.onclick = () => form(MODELS.find(m => m.code === b.dataset.edit)); });
    }

    /* ---- RAM: what SIA published ---- */
    let sessionsAt = 1;
    function publishedPage({ state: st }) {
      const page = { crumbs: [['Overview', '#/'], 'Usage'], title: 'Usage', html: common(st), after: retry };
      if (outside(st)) page.html = denied();
      if (page.html) return page;
      page.intro = `What the work on this project used, as SIA published it with RUN-003 on 24 Dec 2026, 18:30. ${WHAT}`;
      if (st === 'No usage published') { page.html = state({ title: 'No usage published yet', text: 'The last publish has no usage in it. It appears with the next publish in SIA.' }); return page; }
      const others = ALL.filter(e => e.run === 'RUN-001'), shown = ALL.filter(e => e.run !== 'RUN-001'), s = sum(ALL);
      const groups = [...Map.groupBy(shown, e => e.session).values()].reverse(), { rows, at, pages } = cut(groups, sessionsAt, 6), u = (l, k) => [...new Set(l.map(e => e[k]).filter(Boolean))];
      const row = (name, x, head) => `<tr><${head ? 'th scope="row" style="color:var(--ink);font-size:inherit;white-space:normal"' : 'td style="padding-left:28px"'}>${name}</${head ? 'th' : 'td'}><td class="num">${x.entries}</td><td class="num" style="white-space:nowrap">${num(x.tokens)}<br><span class="muted">${share(x)}</span></td><td class="num" style="white-space:nowrap">${priceText(x)}${x.none && x.cost !== null ? `<br><span class="muted">${noPrice(x.none)}</span>` : ''}</td></tr>`;
      const stages = [...new Set(shown.map(e => e.stage))].sort();
      page.html = `${notice(st)}${tiles(s, tile('Sessions', groups.length, `${plural(s.entries, 'entry', 'entries')}`))}
        <section class="card"><h2>By stage and outcome</h2><div class="scroll" tabindex="0" role="region" aria-label="Usage by stage and outcome"><table><thead><tr><th scope="col">Stage and outcome</th><th scope="col">Entries</th><th scope="col">Tokens</th><th scope="col">Cost</th></tr></thead><tbody>
          ${stages.map(k => { const l = shown.filter(e => e.stage === k); return row(`${k} ${STAGES[k]}`, sum(l), 1) + [...Map.groupBy(l, e => e.outcome)].map(([name, x]) => [name, sum(x)]).sort((a, b) => b[1].tokens - a[1].tokens).map(([name, x]) => row(esc(name || 'Outcome not stated'), x)).join(''); }).join('')}
          ${row('1 run that was not published', sum(others), 1)}</tbody></table></div></section>
        <section class="card"><h2>Sessions</h2><p class="small muted" style="margin-bottom:12px">Work of one person on one outcome, without a break of more than 60 minutes. Sessions from the token log are as they were logged.</p><div class="row" style="margin-bottom:12px"><b tabindex="-1" id="count">${plural(groups.length, 'session', 'sessions')}</b>${pager(at, pages, 'Pages, above the list')}</div>
          <div class="scroll" tabindex="0" role="region" aria-label="Sessions"><table class="log"><thead><tr><th scope="col">When</th><th scope="col">What</th><th scope="col">Run</th><th scope="col">Model</th><th scope="col">Tokens</th><th scope="col">Cost</th></tr></thead><tbody>
          ${rows.map(l => { const x = sum(l); return `<tr><td style="white-space:nowrap">${l[0].day}<br><span class="muted">${l[0].from} to ${l.at(-1).to}</span></td><td class="what"><b>${esc(u(l, 'outcome').join(', ') || 'Outcome not stated')}</b><br><span class="muted">${u(l, 'text').map(esc).join(' · ')}</span></td><td style="white-space:nowrap">${l[0].run || '<span class="muted">None</span>'}</td><td>${u(l, 'model').join(', ') || '<span class="muted">Not stated</span>'}</td><td class="num">${num(x.tokens)}<br><span class="tag">${x.about ? 'Estimated' : 'Measured'}</span></td><td class="num">${priceText(x)}</td></tr>`; }).join('')}</tbody></table></div>
          <div style="margin-top:12px">${pager(at, pages, 'Pages, below the list')}</div></section>
        <p class="small muted">${ESTIMATE}</p>`;
      page.after = v => { retry(v); v.querySelectorAll('[data-page]').forEach(b => { b.onclick = () => { sessionsAt = +b.dataset.page; render(); document.querySelector('#count').focus(); }; }); };
      return page;
    }

    /* The choice beside a pasted answer. It is remembered in the browser */
    let chosen = '';
    const choice = () => `<div class="field"><label for="model">Which model gave the answer? (optional)</label><select id="model" aria-describedby="modelh">${['', ...MODELS.filter(m => m.offered).map(m => m.name)].map(n => `<option value="${esc(n)}" ${n === chosen ? 'selected' : ''}>${esc(n || 'Not stated')}</option>`).join('')}</select><span class="hint" id="modelh">SIA cannot see it. It is used to estimate what the work costs.</span></div>`;
    const choiceEvents = v => { const s = v.querySelector('#model'); if (s) s.onchange = () => { chosen = s.value; }; };
    return { choice, choiceEvents, fact: id => fact(sum(ofRun(id))), hidden: outside, routes: app === 'SIA' ? [[/^\/usage$/, usagePage], [/^\/usage\/all$/, allPage], [/^\/prices$/, pricesPage]] : [[/^\/usage$/, publishedPage]] };
  };
})();
