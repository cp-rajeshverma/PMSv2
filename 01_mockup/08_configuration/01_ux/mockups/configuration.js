/* SIA mockup, capability 08_configuration: models and routing, calls and limits, compliance packs, templates, and the
   answer of a model on the page of a prompt. All data is invented. */
(function () {
  'use strict';
  const { esc, badge, state, toast, dialog, setDirty } = Shell;
  const OPUS = 'Claude Opus 5.6', SONNET = 'Claude Sonnet 5.6', HAIKU = 'Claude Haiku 5.5';
  const PRICE = { [OPUS]: [4, 20], [SONNET]: [2, 10], [HAIKU]: [0.1, 0.5] };
  const KEEPS = 'Keeps prompts and answers for 30 days.';
  const num = v => Number(v).toLocaleString('en-US'), money = m => `$${(Math.floor((m + 5000) / 10000) / 100).toLocaleString('en-US', { minimumFractionDigits: 2 })}`;
  const plural = (k, one, many) => `${k} ${k === 1 ? one : many}`;
  const field = (id, label, value, hint = '', more = '') => `<div class="field"><label for="${id}">${label}</label><input id="${id}" name="${id}" value="${esc(value)}" ${hint ? `aria-describedby="${id}h"` : ''} ${more}>${hint ? `<span class="hint" id="${id}h">${hint}</span>` : ''}</div>`;
  const area = (id, label, value, hint = '', more = '') => `<div class="field"><label for="${id}">${label}</label><textarea id="${id}" name="${id}" ${hint ? `aria-describedby="${id}h"` : ''} ${more}>${esc(value)}</textarea>${hint ? `<span class="hint" id="${id}h">${hint}</span>` : ''}</div>`;
  const pick = (id, label, list, value) => `<div class="field"><label for="${id}">${label}</label><select id="${id}" name="${id}">${list.map(([v, l]) => `<option value="${esc(v)}" ${String(v) === String(value) ? 'selected' : ''}>${esc(l)}</option>`).join('')}</select></div>`;
  const table = (label, heads, rows) => `<div class="scroll" tabindex="0" role="region" aria-label="${label}"><table><thead><tr>${heads.map(h => `<th scope="col">${h}</th>`).join('')}</tr></thead><tbody>${rows.join('')}</tbody></table></div>`;
  const ACTIONS = '<span class="sr">Actions</span>';
  const note = (kind, title, text, action = '') => `<div class="note ${kind}" ${kind === 'bad' ? 'role="alert"' : ''}><div><b>${title}</b> ${text}</div>${action}</div>`;
  /* The mistake stands at its field, and the dialog stays open */
  function wrong(box, id, text) {
    const i = box.querySelector(`#${id}`); let h = box.querySelector(`#${id}f`);
    if (!h) { h = document.createElement('span'); h.className = 'fail'; h.id = `${id}f`; i.after(h); }
    i.setAttribute('aria-invalid', 'true'); i.setAttribute('aria-describedby', h.id); h.textContent = text; i.focus(); return false;
  }
  const REASON = area('reason', 'Reason', '', 'It is kept in the activity log.');

  window.ConfigurationScreens = function ({ common, retry, render, level, activity }) {
    const on = (v, sel, fn) => v.querySelectorAll(sel).forEach(b => { b.onclick = () => fn(b); });
    const top = st => level(st) === 'platform' || ['Save failed', 'Changed by someone else'].includes(st);
    const log = text => activity.add(text, { role: 'platform admin', kind: 'Templates, packs and models' });
    /* Pages for platform admins say who can use them. The mockup shows them to the project admin too when nothing else is chosen */
    const begin = (st, what) => common(st === 'As team member' ? 'No permission' : ['Empty', 'Save failed', 'Changed by someone else'].includes(st) ? '' : st, what);
    const saveNotes = st => st === 'Save failed' ? note('bad', 'Your changes were not saved.', 'The SIA server did not answer. They are still on this page. Try again.')
      : st === 'Changed by someone else' ? note('warn', 'Meera Shah saved this at 10:42.', 'Nothing of yours was saved. Your changes stay on this page. See what differs before you save again.', '<button data-differs>See what differs</button>') : '';
    const differs = v => on(v, '[data-differs]', () => dialog({ title: 'What differs', confirm: 'Keep my changes', body: '<dl class="kv"><dt>Longest answer of "Drafting"</dt><dd>Yours: 24,000. Saved now: 32,000</dd></dl><p class="small muted" style="margin-top:12px">Everything that you did not change is taken over.</p>', onConfirm: () => toast('Your changes are on the page. They are not saved yet.') }));

    /* ---- Models and routing ---- */
    const MODELS = [
      { id: 'drafting', name: 'Drafting', model: OPUS, use: 'Chunks of documents', effort: 'Medium', largest: 400000, answer: 32000, key: 'SIA_KEY_ANTHROPIC', data: KEEPS, offered: true },
      { id: 'drafting-2', name: 'Drafting, second choice', model: SONNET, use: 'When the first one cannot answer, or a project does not allow it', effort: 'Medium', largest: 400000, answer: 32000, key: 'SIA_KEY_ANTHROPIC', data: '', offered: true },
      { id: 'questions', name: 'Questions', model: SONNET, use: 'What is missing in the answers', effort: 'Medium', largest: 400000, answer: 16000, key: 'SIA_KEY_ANTHROPIC', data: '', offered: true }
    ];
    const RULES = [{ kind: 'Questions', stage: '', chunk: '', from: 0, to: 0, use: ['questions', 'drafting'] }, { kind: 'Draft', stage: '', chunk: '', from: 0, to: 400000, use: ['drafting', 'drafting-2'] }];
    let revision = 'r0.1', changed = false, tried = null;
    const nameOf = id => MODELS.find(m => m.id === id)?.name ?? id;
    const keyed = st => st !== 'No key';
    const keyBadge = st => !keyed(st) ? badge('Blocked', 'Not set') : st === 'Key not accepted' ? badge('Fail', 'Not accepted') : badge('Passed', 'Set');
    const sizeText = r => r.from && r.to ? `${num(r.from)} to ${num(r.to)}` : r.to ? `up to ${num(r.to)}` : r.from ? `from ${num(r.from)}` : 'Any';
    /* RULE-CFG-20 and RULE-CFG-21 */
    function choose({ kind, stage, chunk, size, excluded = [] }, st) {
      const at = RULES.findIndex(r => (!r.kind || r.kind === kind) && (r.stage === '' || String(r.stage) === String(stage)) && (!r.chunk || r.chunk === chunk) && size >= r.from && (!r.to || size <= r.to));
      if (at < 0) return { rule: 0, order: [] };
      return { rule: at + 1, order: RULES[at].use.map(id => { const m = MODELS.find(x => x.id === id); return { m, why: !m.offered ? 'not offered' : excluded.includes(m.model) ? 'not allowed in this project' : size > m.largest ? 'the prompt is too large' : !keyed(st) ? 'its key is not set' : '' }; }) };
    }
    function modelsPage({ state: st }) {
      const page = { crumbs: ['Configuration', 'Models and routing'], title: 'Models and routing', html: begin(st, 'Models and routing'), after: v => { retry(v); modelEvents(v, st); } };
      if (page.html) return page;
      if (!top(st)) { page.html = state({ title: 'This area is for platform admins', text: 'They decide which model SIA uses for what. Which models your project allows is on the page Calls by SIA.', action: '<a class="btn" href="#/calls">Open calls by SIA</a>' }); return page; }
      page.intro = `<span class="row"><span class="tag mono">${revision}</span><span>Which model SIA uses for what. The rules are read from top to bottom, and the first one that fits counts.</span></span>`;
      const blocked = changed ? '' : 'Nothing has changed.';
      page.html = `${saveNotes(st)}${!keyed(st) ? note('warn', 'No key is set, so SIA cannot call a model.', 'Whoever runs the server enters it there, as SIA_KEY_ANTHROPIC, and starts SIA again. Copy and paste works meanwhile.') : ''}${st === 'Key not accepted' ? note('bad', 'The provider does not accept SIA_KEY_ANTHROPIC.', 'It may have been replaced or withdrawn. Whoever runs the server can enter another one.') : ''}
        <section class="card"><div class="row" style="margin-bottom:12px"><h2 style="flex:1">Models</h2><button id="addmodel">Add a model with a use</button></div>
          ${table('Models with their use', ['Name and use', 'Model', 'Largest prompt', 'Longest answer', 'Key', ACTIONS], MODELS.map(m => `<tr><td><div style="min-width:170px"><b>${esc(m.name)}</b>${m.offered ? '' : ' <span class="tag">Not offered</span>'}<br><span class="muted">${esc(m.use)}</span></div></td><td><div style="min-width:170px">${m.model}<br><span class="muted">Anthropic${m.data ? `. ${esc(m.data)}` : ''}</span></div></td><td class="num oneline">${num(m.largest)} characters</td><td class="num oneline">${num(m.answer)} tokens</td><td>${keyBadge(st)}<br><span class="mono small muted">${esc(m.key)}</span></td><td class="act"><button class="quiet" data-model="${m.id}">Change<span class="sr"> ${esc(m.name)}</span></button><button class="quiet" data-check="${m.id}">Check key<span class="sr"> of ${esc(m.name)}</span></button></td></tr>`))}
          <p class="small muted" style="margin-top:12px">SIA never shows a key. It is entered only on the server.</p></section>
        <section class="card"><div class="row" style="margin-bottom:12px"><h2 style="flex:1">Rules</h2><button id="addrule">Add a rule</button></div>
          ${table('Rules', ['No.', 'Kind of prompt', 'Stage', 'Chunk', 'Size in characters', 'Models, in this order', ACTIONS], RULES.map((r, k) => `<tr><td class="num">${k + 1}</td><td>${r.kind || 'Any'}</td><td>${r.stage === '' ? 'Any' : r.stage}</td><td>${r.chunk || 'Any'}</td><td class="num oneline">${sizeText(r)}</td><td>${r.use.map((id, n) => `${n + 1}. ${esc(nameOf(id))}`).join('<br>')}</td><td class="act"><button class="quiet" data-up="${k}" ${k ? '' : 'disabled'}>Up<span class="sr">, rule ${k + 1}</span></button><button class="quiet" data-rule="${k}">Change<span class="sr"> rule ${k + 1}</span></button></td></tr>`))}
          <p class="small muted" style="margin-top:12px">Copy and paste is always possible, also when no rule fits.</p></section>
        <form class="card" id="try"><h2>Try a prompt</h2><p class="muted" style="margin-bottom:12px">Uses the rules as they are on this page, also when they are not saved. Nothing is sent.</p>
          <div class="filters">${pick('tkind', 'Kind of prompt', [['Draft', 'Draft'], ['Questions', 'Questions']], tried?.kind)}${pick('tstage', 'Stage', [[0, '0 Initiation & Governance'], [2, '2 Business Requirements']], tried?.stage)}${pick('tchunk', 'Chunk', ['A', 'B', 'C', 'D', 'E'].map(c => [c, c]), tried?.chunk ?? 'B')}${field('tsize', 'Size in characters', tried?.size ?? '9400', '', 'inputmode="numeric"')}<button type="submit">Try</button></div>
          <div id="tried" role="status">${tried ? triedText(st) : ''}</div></form>
        ${Shell.saveBar({ rev: revision, blocked })}`;
      return page;
    }
    function triedText(st) {
      const { rule, order } = choose(tried, st);
      if (!rule) return '<p style="margin-top:12px"><b>No rule fits.</b> Copy and paste.</p>';
      const first = order.find(o => !o.why);
      return `<p style="margin-top:12px"><b>Rule ${rule}: ${first ? esc(`${first.m.name}, ${first.m.model}`) : 'no model can be called, so copy and paste'}</b></p><ol>${order.map(o => `<li>${esc(o.m.name)}${o.why ? `: skipped, ${o.why}` : o === first ? ': is used' : ': comes next when it fails'}</li>`).join('')}<li>Copy and paste</li></ol>`;
    }
    function modelEvents(v, st) {
      differs(v);
      const touch = () => { changed = true; setDirty(true); render(); };
      const form = m => dialog({ title: m ? `Change ${m.name}` : 'Add a model with a use', confirm: m ? 'Take over' : 'Add',
        body: `${field('name', 'Name', m?.name ?? '')}${pick('model', 'Model', [OPUS, SONNET, HAIKU].map(x => [x, `${x}, Anthropic`]), m?.model)}${field('use', 'What it is for', m?.use ?? '')}<div class="two">${pick('effort', 'How thorough', ['Low', 'Medium', 'High'].map(x => [x, x]), m?.effort ?? 'Medium')}${field('largest', 'Largest prompt, in characters', m?.largest ?? 400000, '', 'inputmode="numeric"')}${field('answer', 'Longest answer, in tokens', m?.answer ?? 32000, 'From 1,000 to 64,000. What the model thinks counts too. The more, the more is set aside.', 'inputmode="numeric"')}${field('key', 'Name of the key', m?.key ?? 'SIA_KEY_ANTHROPIC', 'Only the name of the variable on the server, never the key.')}</div>${field('data', 'What the provider does with the data (optional)', m?.data ?? '', 'People read it before a call.')}${m ? `<label class="pick"><input type="checkbox" name="offered" ${m.offered ? 'checked' : ''}><span>Can be used</span></label>` : ''}`,
        onConfirm: (f, d) => {
          if (!f.get('name').trim()) return wrong(d, 'name', 'Enter a name.');
          if (/^sk-/i.test(f.get('key').trim())) return wrong(d, 'key', 'This looks like a key. Enter only the name of the variable, and replace this key at the provider.');
          if (!/^SIA_KEY_[A-Z0-9_]{1,40}$/.test(f.get('key'))) return wrong(d, 'key', 'Enter a name that begins with SIA_KEY_, in capital letters.');
          if (!/^\d+$/.test(f.get('largest'))) return wrong(d, 'largest', 'Enter a whole number.');
          if (!/^\d+$/.test(f.get('answer'))) return wrong(d, 'answer', 'Enter a whole number.');
          const next = { name: f.get('name').trim(), model: f.get('model'), use: f.get('use'), effort: f.get('effort'), largest: +f.get('largest'), answer: +f.get('answer'), key: f.get('key'), data: f.get('data'), offered: m ? f.has('offered') : true };
          if (m) Object.assign(m, next); else MODELS.push({ id: `model-${MODELS.length}`, ...next });
          touch(); } });
      const ruleForm = k => { const r = RULES[k]; dialog({ title: r ? `Change rule ${k + 1}` : 'Add a rule', confirm: r ? 'Take over' : 'Add',
        body: `<div class="two">${pick('kind', 'Kind of prompt', [['', 'Any'], ['Questions', 'Questions'], ['Draft', 'Draft']], r?.kind ?? '')}${pick('stage', 'Stage', [['', 'Any'], [0, '0 Initiation & Governance'], [2, '2 Business Requirements']], r?.stage ?? '')}${pick('chunk', 'Chunk', [['', 'Any'], ...['A', 'B', 'C', 'D', 'E'].map(c => [c, c])], r?.chunk ?? '')}${field('from', 'Smallest size (optional)', r?.from || '', '', 'inputmode="numeric"')}${field('to', 'Largest size (optional)', r?.to || '', '', 'inputmode="numeric"')}</div>${[0, 1, 2].map(n => pick(`use${n}`, n ? `Then (optional)` : 'First', [...(n ? [['', 'None']] : []), ...MODELS.map(m => [m.id, m.name])], r?.use[n] ?? '')).join('')}`,
        onConfirm: (f, d) => { const use = [0, 1, 2].map(n => f.get(`use${n}`)).filter(Boolean); if (new Set(use).size < use.length) return wrong(d, 'use1', 'This model is there already.'); const next = { kind: f.get('kind'), stage: f.get('stage'), chunk: f.get('chunk'), from: +f.get('from') || 0, to: +f.get('to') || 0, use }; if (r) RULES[k] = next; else RULES.push(next); touch(); } }); };
      on(v, '#addmodel', () => form()); on(v, '[data-model]', b => form(MODELS.find(m => m.id === b.dataset.model)));
      on(v, '#addrule', () => ruleForm()); on(v, '[data-rule]', b => ruleForm(+b.dataset.rule));
      on(v, '[data-up]', b => { const k = +b.dataset.up; [RULES[k - 1], RULES[k]] = [RULES[k], RULES[k - 1]]; touch(); });
      on(v, '[data-check]', () => toast(!keyed(st) ? 'The key is not set on the server.' : st === 'Key not accepted' ? 'The provider does not accept this key.' : 'The provider accepts this key, and the model is there.'));
      const t = v.querySelector('#try'); if (t) t.onsubmit = e => { e.preventDefault(); const f = new FormData(t); tried = { kind: f.get('tkind'), stage: f.get('tstage'), chunk: f.get('tchunk'), size: +String(f.get('tsize')).replace(/\D/g, '') }; v.querySelector('#tried').innerHTML = triedText(st); };
      on(v, '[data-save]', b => { if (st === 'Save failed') return; revision = b.dataset.save; changed = false; setDirty(false); log(`changed models and routing, ${revision}`); render(); toast(`Models and routing saved in ${revision}.`); });
    }

    /* ---- Calls by SIA: limit and models of the project, and all projects ---- */
    let limit = 20; const excluded = new Set();
    const usedOf = st => st === 'Limit nearly used' ? 16400000 : st === 'Limit reached' ? 19650000 : 3120000;
    const limitOf = st => st === 'No limit set' ? 0 : limit;
    const shareOf = st => { const l = limitOf(st); return l ? usedOf(st) / (l * 1e6) : 0; };
    const statusOf = st => !limitOf(st) ? badge('Inactive', 'Off') : st === 'Limit reached' || shareOf(st) >= 1 ? badge('Blocked', 'Limit reached') : shareOf(st) >= 0.8 ? badge('Warning', `${Math.floor(shareOf(st) * 100)}% used`) : badge('Active', 'On');
    let every = false;
    function callsPage({ state: st }) {
      const page = { crumbs: ['Configuration', 'Calls by SIA'], title: 'Calls by SIA', html: begin(st, 'The calls'), after: v => { retry(v); callEvents(v, st); } };
      if (st === 'As person of a customer') page.html = `<section class="card"><h2>Models of this project</h2>${allowed(st, false)}</section>`;
      page.intro = 'SIA can send a prompt to a model itself. Copy and paste always works too.';
      if (page.html) return page;
      const admin = top(st), seg = admin ? `<div class="row" style="margin-bottom:16px"><span class="seg" role="group" aria-label="Which projects"><button data-every="" aria-pressed="${!every}">This project</button><button data-every="1" aria-pressed="${every}">All projects</button></span></div>` : '';
      if (admin && every) { page.html = seg + `<section class="card">${table('Limits of all projects', ['Project', 'Customer', 'State', 'Used this month', 'Limit', ACTIONS], [['AI SDLC Pipe Platform', 'SIARAM', 'SOFTSMITH', statusOf(st), money(usedOf(st)), limitOf(st) ? `$${limitOf(st)}` : 'None', 1], ['Software Development Center', 'SDC', 'AISMITH', badge('Inactive', 'Off'), money(0), 'None', 0]].map(r => `<tr><td>${r[0]} <span class="tag mono">${r[1]}</span></td><td>${r[2]}</td><td>${r[3]}</td><td class="num">${r[4]}</td><td class="num">${r[5]}</td><td class="act">${r[6] ? '<button class="quiet" data-limit>Change limit<span class="sr"> of SIARAM</span></button>' : '<button class="quiet" data-other>Set a limit<span class="sr"> for SDC</span></button>'}</td></tr>`))}</section>`; return page; }
      const l = limitOf(st), aside = st === 'Limit reached' ? 0 : st === 'Call running' ? 681600 : 0;
      page.html = `${seg}${!l ? note('', 'SIA makes no calls for this project.', admin ? 'Set a monthly limit to switch them on.' : 'A platform admin can switch them on with a monthly limit.', admin ? '<button class="primary" data-limit>Set a limit</button>' : '') : st === 'Limit reached' ? note('bad', 'No more calls fit into the limit of this month.', 'The next month begins on 1 Jan. A platform admin can set a higher limit. Copy and paste works.') : shareOf(st) >= 0.8 ? note('warn', `${Math.floor(shareOf(st) * 100)}% of the limit is used.`, 'At 100% SIA makes no more calls until the next month.') : ''}
        ${l ? `<section class="card"><div class="row" style="margin-bottom:12px"><h2 style="flex:1">Limit for December 2026</h2>${statusOf(st)}${admin ? '<button data-limit>Change limit</button>' : ''}</div>
          <div class="kpis">${[['Used', money(usedOf(st)), `${Math.floor(shareOf(st) * 100)}% of the limit`], ['Set aside', money(aside), aside ? 'For 1 call that is running' : 'No call is running'], ['Limit', `$${l}.00`, 'Set by Meera Shah on 1 Dec 2026']].map(([a, b, c]) => `<div class="kpi"><div class="l">${a}</div><div class="v num">${b}</div><div class="d">${c}</div></div>`).join('')}</div>
          <progress value="${Math.min(100, shareOf(st) * 100)}" max="100" style="margin-top:12px" aria-label="Used of the limit"></progress>
          <p class="small muted" style="margin-top:12px">At list price, on the clock of the server. Before each call SIA sets aside what it can cost at most, so the limit is never exceeded. It can stop a little below it. Pasted answers do not count.</p></section>` : ''}
        <section class="card"><h2>Models of this project</h2><p class="muted" style="margin-bottom:12px">Take the tick away when this project may not send its prompts to a model. It counts from the next call on.</p>${allowed(st, true)}</section>
        <p class="small"><a href="#/usage">See every call in Usage</a></p>`;
      return page;
    }
    const allowed = (st, may) => table('Models of this project', ['Allowed', 'Model', 'Who receives the prompt', 'What the provider does with the data'], [[OPUS, KEEPS], [SONNET, '']].map(([m, d]) => `<tr><td>${may ? `<label class="pick"><input type="checkbox" data-allow="${m}" ${excluded.has(m) ? '' : 'checked'}><span class="sr">${m} is allowed</span></label>` : excluded.has(m) ? 'No' : 'Yes'}</td><td class="oneline">${m}</td><td>Anthropic</td><td><div style="min-width:180px">${d || '<span class="muted">Not stated</span>'}</div></td></tr>`));
    function callEvents(v, st) {
      const ask = () => dialog({ title: 'Monthly limit', confirm: 'Save limit', body: `${field('amount', 'US dollars a month', limitOf(st) || '', 'A whole number from 1 to 100,000. Leave it empty to switch calls off.', 'inputmode="numeric"')}<p class="small muted">Counts at once. A limit below what was used stops further calls.</p>`,
        onConfirm: (f, d) => { const a = f.get('amount').replace(/[ ,]/g, ''); if (a && !/^[1-9]\d{0,4}$|^100000$/.test(a)) return wrong(d, 'amount', 'Enter a whole number from 1 to 100,000, or leave the field empty.'); limit = +a; if (st === 'No limit set') document.getElementById('mock').value = 'As platform admin'; log(a ? `set the monthly limit of SIARAM` : 'switched off calls for SIARAM'); render(); toast(a ? 'Limit saved.' : 'Calls are switched off.'); } });
      on(v, '[data-limit]', ask); on(v, '[data-other]', ask);
      on(v, '[data-every]', b => { every = Boolean(b.dataset.every); render(); document.querySelector(`[data-every="${b.dataset.every}"]`).focus(); });
      v.querySelectorAll('[data-allow]').forEach(i => { i.onchange = () => { excluded[i.checked ? 'delete' : 'add'](i.dataset.allow); activity.add(`${i.checked ? 'allowed' : 'excluded'} ${i.dataset.allow} for the project`, { kind: 'Project setup' }); toast(i.checked ? `${i.dataset.allow} is allowed.` : `${i.dataset.allow} is not used for this project any more.`); }; });
    }

    /* ---- The answer of a model, on the page of any prompt ---- */
    let mode = 'manual', running = false, stopped = false, answered = '';
    /* manual: the card for copy and paste as it was. Gives the inside of "2. Answer" */
    function answerCard({ manual, prompt, st }) {
      const kind = prompt === 'missing' ? 'Questions' : 'Draft', size = kind === 'Draft' ? 9400 : 6900;
      const { order } = choose({ kind, stage: 0, chunk: prompt, size, excluded: [...excluded] }, st), first = order.find(o => !o.why)?.m, showsCost = st !== 'As person of a customer';
      const why = st === 'No limit set' || !limit ? 'Calls are switched off for this project. A platform admin can switch them on.' : !keyed(st) ? 'No key is set on the server. Tell a platform admin.' : st === 'Limit reached' ? 'No more calls fit into the limit of this month.' : !first ? 'No model that this project allows can take this prompt.' : '';
      const second = order.filter(o => !o.why)[1]?.m;
      const seg = `<div class="row" style="margin-bottom:12px"><span class="seg" role="group" aria-label="How to get the answer"><button data-mode="manual" aria-pressed="${mode === 'manual'}">Copy and paste</button><button data-mode="api" aria-pressed="${mode === 'api'}">SIA asks a model</button></span></div>`;
      if (mode === 'manual') return seg + manual;
      if (why) return `${seg}${note('', 'SIA cannot send this prompt now.', why, '<button data-mode="manual">Copy and paste</button>')}`;
      if (running || st === 'Call running') return `${seg}<div role="status"><p><b>${first.model} is writing.</b> This can take some minutes. You can leave this page and come back.</p><div class="skel" style="width:90%"></div><div class="skel" style="width:70%"></div></div><button id="stop">Stop</button> <span class="small muted">What it has written until then can cost something.</span>`;
      const failed = st === 'Call failed' ? note('bad', 'No model answered.', `${OPUS} was overloaded, also at two more attempts. ${SONNET} did not finish in 10 minutes. Your answers are saved.`, '<button data-mode="manual">Copy and paste</button>') : st === 'Answer too long' ? note('bad', 'The answer is not complete.', `${OPUS} reached the longest answer that is set for it. Try copy and paste, or ask a platform admin for a longer one.`, '<button data-mode="manual">Copy and paste</button>') : '';
      const cost = (size + 1000) * PRICE[first.model][0] + first.answer * PRICE[first.model][1];
      return `${seg}${failed}<dl class="kv" style="margin-bottom:12px"><dt>Model</dt><dd>${first.model}</dd><dt>Who receives the prompt</dt><dd>Anthropic. ${esc(first.data)}</dd>${second ? `<dt>If it does not answer</dt><dd>${second.model}, Anthropic. ${esc(second.data)}</dd>` : ''}${showsCost ? `<dt>Costs at most</dt><dd>${money(cost)} at list price</dd>` : ''}</dl><button class="primary" id="ask">${failed ? 'Try again' : 'Send the prompt'}</button>${answered === prompt && !failed ? ` <span class="small muted">The last answer came from ${first.model}. It is checked below.</span>` : ''}`;
    }
    function answerEvents(v, { prompt, done }) {
      on(v, '[data-mode]', b => { mode = b.dataset.mode; render(); document.querySelector(`.seg [data-mode=${mode}]`)?.focus(); });
      on(v, '#stop', () => { running = false; stopped = true; const m = document.getElementById('mock'); if (m.value === 'Call running') m.value = 'Populated'; render(); toast('Stopped. Nothing was saved.'); });
      on(v, '#ask', () => { running = true; stopped = false; const m = document.getElementById('mock'); if (['Call failed', 'Answer too long'].includes(m.value)) m.value = 'Populated'; render(); setTimeout(() => { if (stopped) return; running = false; answered = prompt; done(); toast('The answer is there. Read the checks before you save.'); }, 1500); });
    }
    const suggested = (prompt, st) => { const { order } = choose({ kind: prompt === 'missing' ? 'Questions' : 'Draft', stage: 0, chunk: prompt, size: prompt === 'missing' ? 6900 : 9400, excluded: [...excluded] }, 'Populated'); const m = order.find(o => !o.why)?.m; return m ? `<span class="tag">Suggested model: ${m.model}</span>` : ''; };

    /* ---- Compliance packs ---- */
    const pack = (id, short, name, scope, rules, more = {}) => ({ id, short, name, scope, rules, rev: 'r0.1', confirmed: '', pdf: null, offered: true, projects: 0, draft: null, ...more });
    const rule = (id, title, text, stages, artifacts) => ({ id, title, text, stages, artifacts });
    const PACKS = [
      pack('dpdp', 'DPDP', 'DPDP Act (India)', 'Solutions that process digital personal data of people in India. Most duties apply from May 2027.', [rule('DPDP-01', 'Personal data and purpose identified', 'Every personal data item and the purpose it is processed for are identified in the requirements and the data model.', '2, 3', 'BRD, design'), rule('DPDP-02', 'Notice and consent', 'Where consent is the basis, the notice, the capture of consent and its withdrawal are designed.', '2, 3', 'BRD, design'), rule('DPDP-05', 'Security safeguards and breach intimation', 'Reasonable security safeguards are described, and the steps after a breach are assigned.', '3', 'Design')], { projects: 1 }),
      pack('iso-27001', 'ISO 27001', 'ISO/IEC 27001', 'Any solution that handles information of the company or its customers.', [rule('ISO-01', 'Information assets named', 'The information that the solution handles is listed with its owner.', '2, 3', 'BRD, design')], { rev: 'r0.2', confirmed: 'Information security officer, 15 Dec 2026', pdf: { name: 'iso-27001-checklist.pdf', size: '1.8 MB', rev: 'r0.2' }, projects: 1 }),
      pack('togaf', 'TOGAF', 'TOGAF', 'Any project that documents its architecture.', [rule('TOGAF-01', 'Goals traced', 'Each goal has a measure and is traced to the requirements.', '0, 2', 'Vision, BRD')]),
      pack('hipaa', 'HIPAA', 'HIPAA (United States)', 'Solutions with health data of people in the United States.', [rule('HIPAA-01', 'Health data identified', 'Protected health information is identified in the data model.', '2, 3', 'BRD, design')], { rev: 'r0.2', offered: false })
    ];
    const OWN = [pack('own-hosting', 'House rules', 'Hosting rules of SOFTSMITH', 'Only this project.', [rule('HOST-01', 'Place of the data', 'The country in which the data is kept is named.', '3', 'Design')], { own: true })];
    const find = id => [...PACKS, ...OWN].find(p => p.id === id);
    const packState = p => `${p.confirmed ? badge('Approved', 'Confirmed') : '<span class="tag">Starter</span>'}${p.offered ? '' : ' <span class="tag">No longer offered</span>'}${p.draft ? ` ${badge('Draft', 'Change waiting')}` : ''}`;
    const NO_ADVICE = 'A pack is a short checklist in our own words. It is not legal advice.';
    function packsPage({ state: st }) {
      const page = { crumbs: ['Configuration', 'Compliance packs'], title: 'Compliance packs', intro: `${NO_ADVICE} Which packs a project uses is chosen in Project setup.`, html: begin(st, 'The packs'), after: v => { retry(v); on(v, '#addpack', () => addPack(false)); on(v, '#addown', () => addPack(true)); } };
      if (page.html) return page;
      const admin = top(st), list = st === 'Empty' ? [] : PACKS;
      const rows = l => l.map(p => `<tr><td><a href="#/packs/${p.id}"><b>${esc(p.short)}</b></a><br><span class="muted">${esc(p.name)}</span></td><td>${packState(p)}</td><td class="num">${p.rules.length}</td><td>${p.pdf ? `Yes${p.pdf.rev === p.rev ? '' : `, of ${p.pdf.rev}`}` : '<span class="muted">None</span>'}</td><td class="mono">${p.rev}</td><td class="num">${p.projects}</td></tr>`), heads = ['Pack', 'State', 'Rules', 'Certified PDF', 'Revision', 'Projects'];
      page.html = `<section class="card"><div class="row" style="margin-bottom:12px"><h2 style="flex:1">For all projects</h2>${admin ? '<button id="addpack">Add a pack</button>' : ''}</div>${list.length ? table('Packs for all projects', heads, rows(list)) : '<p class="muted">No packs are loaded yet. They come with the library of SIA.</p>'}</section>
        <section class="card"><div class="row" style="margin-bottom:12px"><h2 style="flex:1">Only this project</h2><button id="addown">Add a pack for this project</button></div>${st === 'Empty' || !OWN.length ? '<p class="muted">None. A pack for this project is seen by nobody else.</p>' : table('Packs of this project', heads, rows(OWN))}</section>`;
      return page;
    }
    const addPack = own => dialog({ title: own ? 'Add a pack for this project' : 'Add a pack', confirm: 'Start a draft', body: `${field('pid', 'Id', '', 'Small letters, digits and hyphens. It never changes.')}${field('pshort', 'Short name', '')}<p class="small muted">Nobody can choose it before you put it into use.</p>`, onConfirm: (f, d) => { const id = f.get('pid'); if (!/^[a-z][a-z0-9-]{1,39}$/.test(id)) return wrong(d, 'pid', 'Enter small letters, digits and hyphens, for example eu-ai-act.'); if (find(id)) return wrong(d, 'pid', 'There is a pack with this id already.'); const p = pack(id, f.get('pshort') || id, f.get('pshort') || id, '', [], { rev: 'r0.0', own }); (own ? OWN : PACKS).push(p); location.hash = `#/packs/${id}/edit`; } });
    function packPage({ params: [id], state: st }) {
      const p = find(id); if (!p) return null;
      const may = p.own || top(st), page = { crumbs: ['Configuration', ['Compliance packs', '#/packs'], p.short], title: p.name, intro: `<span class="row"><span class="tag mono">${p.rev}</span>${packState(p)}${p.own ? '<span class="tag">Only this project</span>' : ''}</span>`, html: begin(st, p.short), after: v => { retry(v); packEvents(v, p); } };
      if (page.html) return page;
      page.actions = may ? `<a class="btn primary" href="#/packs/${id}/edit">${p.draft ? 'Go on with the change' : 'Change'}</a>` : '';
      page.html = `${p.draft ? note('warn', 'A change is waiting.', 'Meera Shah saved it on 30 Dec 2026, 16:20. Projects use the text below until it is put into use.') : ''}${p.offered ? '' : note('', 'This pack is no longer offered.', 'Projects that have it keep it. No other project can choose it.')}
        <section class="card"><dl class="kv"><dt>For whom</dt><dd>${esc(p.scope)}</dd><dt>Suggested for</dt><dd>${p.own ? 'Never. It has to be chosen in Project setup' : 'Personal data, health data, payment card data, data of children. Region India'}</dd><dt>Confirmed by</dt><dd>${p.confirmed ? esc(p.confirmed) : 'Nobody yet. It is a starter'}</dd><dt>Used by</dt><dd>${p.projects ? 'AI SDLC Pipe Platform' : 'No project'}</dd></dl>
          ${may ? `<div class="row" style="margin-top:12px"><button id="confirm">Record a confirmation</button><button id="offer">${p.offered ? 'No longer offer' : 'Offer again'}</button></div>` : ''}</section>
        <section class="card"><h2>Rules <span class="tag num">${p.rules.length}</span></h2><p class="muted" style="margin-bottom:12px">Each rule is added to the prompts of its stages and documents.</p>${table('Rules', ['Id', 'Rule', 'Stages', 'Documents'], p.rules.map(r => `<tr><td class="mono">${r.id}</td><td><div style="min-width:240px"><b>${esc(r.title)}</b><br>${esc(r.text)}</div></td><td>${r.stages}</td><td>${r.artifacts}</td></tr>`))}</section>
        <section class="card"><h2>Certified PDF</h2>${st === 'File too large' ? note('bad', 'The file was not added.', 'It has 14.2 MB. At most 10 MB are possible.') : ''}${p.pdf ? `<div class="row"><b>${esc(p.pdf.name)}</b><span class="muted">${p.pdf.size}, belongs to ${p.pdf.rev}${p.pdf.rev === p.rev ? '' : `. The pack is ${p.rev} now`}</span><button id="load">Save on this computer</button></div>` : '<p class="muted">None yet.</p>'}${may ? '<div class="field" style="margin-top:12px"><label for="pdf">Add a file for this revision</label><input id="pdf" type="file" accept="application/pdf" aria-describedby="pdfh"><span class="hint" id="pdfh">A PDF of at most 10 MB. Everybody with a role in SIA can save it.</span></div>' : ''}</section>
        <section class="card"><details><summary><b>Earlier revisions</b></summary><ul class="list" style="margin-top:8px">${p.rev === 'r0.2' ? '<li>r0.1, came with SIA on 29 Nov 2026</li>' : '<li class="muted">None</li>'}</ul></details></section>`;
      return page;
    }
    function packEvents(v, p) {
      on(v, '#confirm', () => dialog({ title: `Confirm ${p.short} ${p.rev}`, confirm: 'Record confirmation', body: `${field('who', 'Position of the expert', '', 'A position, not a name. For example: Data protection officer.')}${field('when', 'Date', '2026-12-31', '', 'type="date"')}`, onConfirm: (f, d) => { if (!f.get('who').trim()) return wrong(d, 'who', 'Enter the position of the expert.'); p.confirmed = `${f.get('who')}, 31 Dec 2026`; p.rev = Shell.next(p.rev); log(`recorded a confirmation of ${p.short} ${p.rev}`); render(); toast(`${p.short} is confirmed, ${p.rev}.`); } }));
      on(v, '#offer', () => dialog({ title: p.offered ? `No longer offer ${p.short}?` : `Offer ${p.short} again?`, confirm: p.offered ? 'No longer offer' : 'Offer again', body: `<p style="margin-bottom:12px">${p.offered ? 'Projects that have it keep it, and its rules go on counting there. No other project can choose it.' : 'Every project can choose it again.'}</p>${REASON}`, onConfirm: (f, d) => { if (!f.get('reason').trim()) return wrong(d, 'reason', 'Enter a reason.'); p.offered = !p.offered; log(`${p.offered ? 'offers' : 'no longer offers'} ${p.short}`); render(); } }));
      on(v, '#load', () => toast('The file is saved in your downloads.'));
      const pdf = v.querySelector('#pdf'); if (pdf) pdf.onchange = () => { p.pdf = { name: pdf.files[0].name, size: '1.2 MB', rev: p.rev }; log(`added a PDF to ${p.short} ${p.rev}`); render(); toast('The file was added.'); };
    }
    function packEditPage({ params: [id], state: st }) {
      const p = find(id); if (!p) return null;
      const d = p.draft ?? p, bad = st === 'Draft with a mistake', page = { crumbs: ['Configuration', ['Compliance packs', '#/packs'], [p.short, `#/packs/${id}`], 'Change'], title: `Change ${p.short}`, intro: 'Projects use the earlier text until you put this one into use.', html: begin(st, p.short), after: v => { retry(v); differs(v); editEvents(v, p); } };
      if (page.html) return page;
      if (!p.own && !top(st)) { page.html = state({ title: 'This area is for platform admins', text: 'A pack for all projects is changed by them. You can add a pack only for your project.', action: `<a class="btn" href="#/packs/${id}">Back to the pack</a>` }); return page; }
      page.html = `${saveNotes(st)}${p.confirmed ? note('warn', 'The confirmation ends with a changed text.', `It was given by the ${esc(p.confirmed.split(',')[0])}. After that the pack is a starter again.`) : ''}
        ${bad ? `<section class="card"><h2>What has to be corrected</h2><ul class="checks"><li>${badge('Blocking')}<span>Rule DPDP-02 names no stage.</span></li><li>${badge('Blocking')}<span>The id DPDP-06 was used for another rule before. Take a new one.</span></li></ul></section>` : ''}
        <section class="card"><h2>About the pack</h2><div class="two">${field('short', 'Short name', d.short)}${field('name', 'Name', d.name)}</div>${area('scope', 'For whom', d.scope)}${p.own ? '' : `<fieldset class="plain"><legend>Suggested for these kinds of data</legend><div class="ticks">${['Personal data', 'Health data', 'Payment card data', 'Data of children', 'Financial records'].map((x, k) => `<label><input type="checkbox" ${k < 4 ? 'checked' : ''}><span>${x}</span></label>`).join('')}</div></fieldset>`}</section>
        <section class="card"><div class="row" style="margin-bottom:12px"><h2 style="flex:1">Rules</h2><button id="addrule">Add a rule</button></div>${table('Rules', ['Id', 'Rule', 'Stages', 'Documents', ACTIONS], d.rules.map((r, k) => `<tr><td class="mono">${r.id}</td><td><div style="min-width:240px"><b>${esc(r.title)}</b><br>${esc(r.text)}</div></td><td>${bad && k === 1 ? '<span class="muted">None</span>' : r.stages}</td><td>${r.artifacts}</td><td class="act"><button class="quiet" data-rule="${k}">Change<span class="sr"> ${r.id}</span></button><button class="quiet danger" data-remove="${k}">Remove<span class="sr"> ${r.id}</span></button></td></tr>`))}</section>
        <div class="save" role="group" aria-label="Save"><div class="why" id="why">${bad ? 'Correct 2 mistakes before putting it into use.' : p.draft ? 'The draft is saved. Nobody uses it yet.' : 'Nobody uses a draft.'}</div>${p.draft ? '<button class="danger" id="discard">Discard the draft</button>' : ''}<button id="keep">Save draft</button><button class="primary" id="use" aria-describedby="why" ${bad || !p.draft ? 'disabled' : ''}>Put into use</button></div>`;
      return page;
    }
    function editEvents(v, p) {
      const copy = () => p.draft ??= { ...p, rules: p.rules.map(r => ({ ...r })) };
      const form = k => { const r = (p.draft ?? p).rules[k]; dialog({ title: r ? `Change ${r.id}` : 'Add a rule', confirm: r ? 'Take over' : 'Add', body: `${field('rid', 'Id', r?.id ?? '', r ? 'It never changes.' : 'Capital letters and a number, for example DPDP-07.', r ? 'readonly class="fixed"' : '')}${field('rtitle', 'Title', r?.title ?? '')}${area('rtext', 'What has to be true', r?.text ?? '', 'In your own words. Do not copy the text of a standard.')}<div class="two">${field('rstages', 'Stages', r?.stages ?? '', 'For example 2, 3')}${field('rart', 'Documents', r?.artifacts ?? '')}</div>`, onConfirm: (f, d) => { if (!/^[A-Z][A-Z0-9]*-\d{2,}$/.test(f.get('rid'))) return wrong(d, 'rid', 'Enter an id like DPDP-07.'); const next = rule(f.get('rid'), f.get('rtitle'), f.get('rtext'), f.get('rstages'), f.get('rart')); const c = copy(); if (r) c.rules[k] = next; else c.rules.push(next); render(); toast('In the draft. Nobody uses it yet.'); } }); };
      on(v, '#addrule', () => form()); on(v, '[data-rule]', b => form(+b.dataset.rule)); on(v, '[data-remove]', b => { copy().rules.splice(+b.dataset.remove, 1); render(); });
      on(v, '#keep', () => { const c = copy(); for (const k of ['short', 'name', 'scope']) c[k] = v.querySelector(`#${k}`).value; render(); toast('Draft saved.'); });
      on(v, '#discard', () => dialog({ title: 'Discard the draft?', confirm: 'Discard the draft', danger: true, body: `<p>The changes are lost. ${p.rev === 'r0.0' ? 'The pack was never in use, so it goes too.' : `${p.short} ${p.rev} stays as it is.`}</p>`, onConfirm: () => { p.draft = null; if (p.rev === 'r0.0') { for (const l of [PACKS, OWN]) if (l.includes(p)) l.splice(l.indexOf(p), 1); location.hash = '#/packs'; } else render(); } }));
      on(v, '#use', () => dialog({ title: `Put ${p.short} ${Shell.next(p.rev)} into use?`, confirm: 'Put into use', body: `<p style="margin-bottom:12px">It counts at once in every project that has this pack: ${p.projects || 'none now'}. Saved drafts keep what they were built with, and active runs say that the configuration changed.</p>${REASON}`, onConfirm: (f, d) => { if (!f.get('reason').trim()) return wrong(d, 'reason', 'Enter a reason.'); Object.assign(p, p.draft, { draft: null, rev: Shell.next(p.rev), confirmed: '' }); log(`put ${p.short} ${p.rev} into use`); location.hash = `#/packs/${p.id}`; toast(`${p.short} ${p.rev} is in use.`); } }));
    }

    /* ---- Templates ---- */
    const CHUNKS = [['A', '§1 to §4'], ['B', '§5 to §7'], ['C', '§8 and §9'], ['D', '§10'], ['E', '§11 to §16']];
    const TEXTS = { B: ['Give each goal an id from OBJ-01 on, in the order of the answers. A goal without a number or date in the answers gets the target "Open", and you ask for it.', '## 5. Objectives\n\n| Id | Objective | How it is measured | Target | Priority |\n| --- | --- | --- | --- | --- |\n| OBJ-01 | <goal> | <measure> | <target> | <Must or Should> |\n\n## 6. Products and services\n\n<text>\n\n## 7. Market\n\n<text>'] };
    const T = { rev: 'r0.1', draft: false, tried: false, own: false };
    function templatesPage({ state: st }) {
      const page = { crumbs: ['Configuration', 'Templates'], title: 'Templates', intro: 'What SIA asks, and how it asks a model for each document. A change counts from the next prompt on.', html: begin(st, 'The templates'), after: retry };
      if (page.html) return page;
      page.html = st === 'Empty' ? state({ title: 'No templates are loaded yet', text: 'They come with the library of SIA. A platform admin decides about the import.' }) : `<section class="card">${table('Templates', ['Template', 'Stage', 'Chunks', 'Questions', 'Revision', 'This project uses'], [`<tr><td><a href="#/templates/vision"><b>Vision</b></a>${T.draft ? ` ${badge('Draft', 'Change waiting')}` : ''}</td><td>0 Initiation &amp; Governance</td><td class="num">5</td><td class="num">20</td><td class="mono">${T.rev}</td><td>${T.own ? 'Its own' : 'That of the platform'}</td></tr>`])}<p class="small muted" style="margin-top:12px">The templates of the other stages come with these stages.</p></section>`;
      return page;
    }
    function templatePage({ state: st }) {
      const page = { crumbs: ['Configuration', ['Templates', '#/templates'], 'Vision'], title: 'Template: Vision', intro: `<span class="row"><span class="tag mono">${T.rev}</span>${T.draft ? badge('Draft', 'Change waiting') : ''}${T.own ? '<span class="tag">This project uses its own</span>' : ''}</span>`, html: begin(st, 'The template'), after: v => { retry(v); differs(v); templateEvents(v, st); } };
      if (page.html) return page;
      const admin = top(st), may = admin || T.own, bad = st === 'Draft with a mistake';
      page.html = `${saveNotes(st)}${T.own ? note('', 'This project uses its own template.', `It began with r0.1 of the platform. ${T.rev === 'r0.1' ? 'The platform still has this one.' : `The platform has ${T.rev} now.`}`, '<button id="end">Use that of the platform again</button>') : admin ? '' : note('', 'This is the template of the platform.', 'You can change its texts only for your project.', '<button id="own">Make an own one</button>')}
        ${bad ? `<section class="card"><h2>What has to be corrected</h2><ul class="checks"><li>${badge('Blocking')}<span>Chunk B: the heading "## 6. Products and services" is missing.</span></li><li>${badge('Blocking')}<span>Prompt for a draft: SIA does not know {{ANSWER}}. It is called {{ANSWERS}}.</span></li></ul></section>` : ''}
        <section class="card"><h2>Chunks</h2>${table('Chunks', ['Chunk', 'Sections', 'What is asked in particular', ACTIONS], CHUNKS.map(([c, s]) => `<tr><td><b>${c}</b></td><td class="oneline">${s}</td><td>${esc(TEXTS[c] ? `${TEXTS[c][0].slice(0, 90)}…` : 'Only what the template shows.')}</td><td class="act"><button class="quiet" data-chunk="${c}">${may ? 'Change' : 'Read'}<span class="sr"> chunk ${c}</span></button></td></tr>`))}</section>
        <section class="card"><h2>Prompts</h2>${table('Prompts', ['Prompt', 'Used for', ACTIONS], [['draft', 'For a draft', 'Every chunk'], ['missing', 'For what is missing', 'The questions that come back']].map(([k, a, b]) => `<tr><td><b>${a}</b></td><td>${b}</td><td class="act"><button class="quiet" data-prompt="${k}">${may ? 'Change' : 'Read'}<span class="sr"> the prompt ${a.toLowerCase()}</span></button></td></tr>`))}</section>
        <section class="card"><details><summary><b>Questions</b> <span class="tag num">20</span></summary>${table('Questions', ['Id', 'Question', 'Used in', ACTIONS], [['Q01', 'In one or two sentences, what do you want to build?', 'A'], ['Q09', 'What should be better once this is live?', 'B']].map(q => `<tr><td class="mono">${q[0]}</td><td>${q[1]}</td><td>${q[2]}</td><td class="act"><button class="quiet" data-question="${q[0]}">${may ? 'Change' : 'Read'}<span class="sr"> ${q[0]}</span></button></td></tr>`))}<p class="small muted">The mockup shows two of them.</p></details></section>
        ${may ? `<section class="card"><h2>Try the draft</h2><p class="muted" style="margin-bottom:12px">Makes the prompt with the saved answers of a run and checks the answer. Nothing is saved in that run. A call counts for its project.</p><div class="filters">${pick('trun', 'Answers of', [['1', 'SIARAM, RUN-003'], ['2', 'SIARAM, RUN-002']], '1')}${pick('tprompt', 'Prompt', [...CHUNKS.map(([c]) => [c, `Chunk ${c}`]), ['missing', 'What is missing']], 'B')}<button id="trial" ${T.draft && !bad ? '' : 'disabled'}>Try</button></div>${T.tried ? `<ul class="checks" style="margin-top:12px"><li>${badge('Passed')}<span>Sections 5 to 7 are complete.</span></li><li>${badge('Passed')}<span>Every goal has an id of its own.</span></li></ul>` : ''}</section>
        <div class="save" role="group" aria-label="Save"><div class="why" id="why">${bad ? 'Correct 2 mistakes before putting it into use.' : !T.draft ? 'Nothing has changed.' : T.tried ? 'The draft was tried. Nobody uses it yet.' : 'The draft was not tried yet. Nobody uses it.'}</div>${T.draft ? '<button class="danger" id="discard">Discard the draft</button>' : ''}<button class="primary" id="use" aria-describedby="why" ${T.draft && !bad ? '' : 'disabled'}>Put into use</button></div>` : ''}`;
      return page;
    }
    function templateEvents(v, st) {
      const may = top(st) || T.own, done = () => { T.draft = true; T.tried = false; render(); toast('Draft saved. Nobody uses it yet.'); };
      const open = (title, body) => dialog({ title, confirm: may ? 'Save draft' : 'Close', body, onConfirm: () => { if (may) done(); } }), ro = may ? '' : 'readonly class="fixed"';
      on(v, '[data-chunk]', b => { const c = b.dataset.chunk, t = TEXTS[c] ?? ['Only what the template shows.', '## …']; open(`Chunk ${c}`, `${area('ins', 'What is asked in particular', t[0], '', ro)}${area('txt', 'Text of the chunk', t[1], 'Headings and tables stay as they are, because SIA reads them. What stands in angle brackets is replaced by the model.', `${ro} style="min-height:220px"`)}`); });
      on(v, '[data-prompt]', b => open(b.dataset.prompt === 'draft' ? 'Prompt for a draft' : 'Prompt for what is missing', area('ptx', 'Prompt', 'You write one part of the vision document of an application, from the answers of a person who may have no technical knowledge.\nWrite only these sections: {{SECTIONS}}\n…', 'Names in double brackets are filled in by SIA. The dividing lines at the end have to stay.', `${ro} style="min-height:220px"`)));
      on(v, '[data-question]', b => open(b.dataset.question, `${area('qtx', 'Question', 'What should be better once this is live?', '', ro)}${area('qex', 'Example', 'Salaries are ready in 1 day instead of 4.', '', ro)}`));
      on(v, '#trial', () => { T.tried = true; render(); toast('The answer was checked. Nothing was saved in the run.'); });
      on(v, '#own', () => { T.own = true; render(); toast('The project has its own template now. Its texts are still the same.'); });
      on(v, '#end', () => dialog({ title: 'Use the template of the platform again?', confirm: 'Use that of the platform', danger: true, body: '<p>The next prompt uses the template of the platform. The own one stays in the history, and saved drafts stay as they are.</p>', onConfirm: () => { T.own = false; T.draft = false; render(); } }));
      on(v, '#discard', () => dialog({ title: 'Discard the draft?', confirm: 'Discard the draft', danger: true, body: `<p>The changes are lost. ${T.rev} stays as it is.</p>`, onConfirm: () => { T.draft = false; T.tried = false; render(); } }));
      on(v, '#use', () => dialog({ title: `Put Vision ${Shell.next(T.rev)} into use?`, confirm: 'Put into use', body: `${T.tried ? '' : note('warn', 'This draft was not tried.', 'A changed prompt can give worse drafts. Try it with the answers of a run first.')}<p style="margin-bottom:12px">It counts from the next prompt on. Saved drafts keep what they were built with.</p>${REASON}`, onConfirm: (f, d) => { if (!f.get('reason').trim()) return wrong(d, 'reason', 'Enter a reason.'); T.rev = Shell.next(T.rev); T.draft = T.tried = false; log(`put the template Vision ${T.rev} into use`); render(); toast(`Vision ${T.rev} is in use.`); } }));
    }

    return { answerCard, answerEvents, suggested, asks: () => mode === 'api', STATES: ['No key', 'Key not accepted', 'No limit set', 'Limit nearly used', 'Limit reached', 'Call running', 'Call failed', 'Answer too long', 'Draft with a mistake', 'File too large'],
      routes: [[/^\/models$/, modelsPage], [/^\/calls$/, callsPage], [/^\/packs$/, packsPage], [/^\/packs\/([a-z0-9-]+)$/, packPage], [/^\/packs\/([a-z0-9-]+)\/edit$/, packEditPage], [/^\/templates$/, templatesPage], [/^\/templates\/vision$/, templatePage]] };
  };
})();
