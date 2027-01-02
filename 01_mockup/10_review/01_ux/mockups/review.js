/* SIA mockup, capability 10_review: what waits for a review, the review of one chunk, and the card on the page of a chunk. All data is invented.
   Shown inside the SIA frame: 00_foundation/mockups/sia/index.html#/review
   Documents and their statuses come from 02_run, requirements from early/story.js, so every page says the same. */
(function () {
  'use strict';
  const { esc, badge, state, toast } = Shell;
  const PO = 'Product owner', BA = 'Business analyst', DL = 'Dev lead', XD = 'Experience designer';
  const TODAY = '26 Dec 2026', VISION = 'SIARAM-VISION-001', UXJ = 'SIARAM-UXJ-001', MOCK = 'SIARAM-MOCKUP-001', BRD = 'SIARAM-BRD-PROJECT';
  const HOLDS = { [PO]: ['Ravi Menon'], [BA]: ['Rajesh V'], [DL]: ['Tom Berg'], [XD]: ['Nina Park'] };
  /* Which roles have to validate. A stage says it for its documents, and can say it for each chunk */
  const rolesOf = (doc, chunk) => doc === VISION || doc === UXJ ? [PO] : doc === MOCK ? [PO, XD] : ['B', 'C'].includes(chunk) ? [BA, DL] : [PO, BA];
  const AREA = { [VISION]: '0 Initiation & Governance', [UXJ]: '1 Discovery & UX', [MOCK]: '1 Discovery & UX', [BRD]: '2 Business Requirements' };
  const NAME = { [VISION]: 'Vision', [UXJ]: 'Journeys and screens', [MOCK]: 'Mockups', [BRD]: 'BRD' };

  /* What people decided: [time, document, chunk, revision, role, who decided, ok, comment, entered by] */
  const DONE = [
    ['25 Dec 2026, 09:31', BRD, 'C', 'r0.3', DL, 'Tom Berg', false, 'Say what happens to open reviews.', ''],
    ['24 Dec 2026, 17:40', UXJ, 'UJ-02', 'r0.2', PO, 'Ravi Menon', true, '', ''],
    ['24 Dec 2026, 17:22', UXJ, 'UJ-01', 'r0.2', PO, 'Ravi Menon', true, '', ''],
    ['19 Dec 2026, 12:10', VISION, 'E', 'r0.4', PO, 'Ravi Menon', true, '', '']
  ];
  /* What waits: document, chunk: who sent it, when, and who wrote the text */
  const SENT = { [`${BRD} A`]: { by: 'Rajesh V', at: '23 Dec 2026, 15:48', writer: 'Rajesh V', written: '22 Dec 2026, 16:02' } };
  const TEXT = { [`${BRD} A`]: '## 1. Goals\nEvery application is described once, and work starts only after an approval.\n\n## 2. People\n| Who | What they do |\n| --- | --- |\n| Project admin | Describes a project, and archives it |\n| Platform admin | Approves it, or sends it back |\n\n## 3. Scope\n- Setting up, approving and archiving projects\n- Not in this document: runs, and the documents inside them\n\n## 4. Measures\n| No. | Goal | Measure |\n| --- | --- | --- |\n| 1 | Nobody waits for an approval | 9 of 10 projects are decided within one working day |\n| 2 | No record is lost | Every archived project can be brought back |' };

  /* The saved text as a document: headings, lists and tables. Everything else stays text */
  function asDocument(text) {
    const out = [], lines = text.split('\n'), cells = l => l.replace(/^\||\|$/g, '').split('|').map(c => esc(c.trim()));
    for (let i = 0; i < lines.length; i++) {
      const l = lines[i];
      if (/^#+ /.test(l)) out.push(`<h3 style="margin-top:16px">${esc(l.replace(/^#+ /, ''))}</h3>`);
      else if (l.startsWith('|') && /^\|[ -|]+$/.test(lines[i + 1] || '')) {
        const rows = []; let k = i + 2; while ((lines[k] || '').startsWith('|')) rows.push(cells(lines[k++]));
        out.push(`<div class="scroll" tabindex="0" role="region" aria-label="Table: ${cells(l).join(', ')}"><table><thead><tr>${cells(l).map(c => `<th scope="col">${c}</th>`).join('')}</tr></thead><tbody>${rows.map(r => `<tr>${r.map(c => `<td>${c}</td>`).join('')}</tr>`).join('')}</tbody></table></div>`); i = k - 1;
      } else if (l.startsWith('- ')) { const own = []; while ((lines[i] || '').startsWith('- ')) own.push(`<li>${esc(lines[i++].slice(2))}</li>`); i--; out.push(`<ul>${own.join('')}</ul>`); }
      else if (l.trim()) out.push(`<p style="margin-top:8px">${esc(l)}</p>`);
    }
    return out.join('');
  }

  window.ReviewScreens = function ({ common, retry, runs, activity, render, sample, current }) {
    const { card, tiles, table, list, checks, id, line, small, wrong, NEEDS } = Early;
    const key = (d, c) => `${d} ${c}`, run = () => runs.active();
    /* Chunks that were sent and that the run page does not draw: the plan and the mockups. setters: what the page of a chunk shows */
    const extra = [], setters = {}, docsNow = () => [...run()?.docs || [], ...extra];
    const docOf = (d, c) => docsNow().find(x => x[1] === d && x[3].some(y => y[0] === c)), chunkIn = (d, c) => docOf(d, c)?.[3].find(x => x[0] === c);
    const me = st => st === 'As product owner' ? { name: 'Ravi Menon', roles: [PO] } : st === 'As team member' ? { name: 'Tom Berg', roles: [DL] } : st === 'Cannot save here' ? { name: 'Omar Haddad', roles: [] } : { name: 'Rajesh V', roles: [BA] };
    const nameOf = (d, c) => d === UXJ ? (c === 'PLAN' ? 'Plan of the journeys' : `Journey ${c}`) : d === MOCK ? `Mockup ${c}` : `${NAME[d]} chunk ${c}`;
    const asked = {}; /* decisions since the chunk was sent: role: true */
    const open = (d, c) => rolesOf(d, c).filter(r => !asked[key(d, c)]?.[r]);
    const inReview = () => docsNow().flatMap(d => d[3].filter(c => c[2] === 'In review').map(c => [d[1], c[0], c[1], d[2]]));
    const needs = () => NEEDS.filter(n => n.open);
    const isEmpty = st => st === 'Empty' || current() !== sample;
    /* What waits: one decision for each role of a chunk, and each requirement to confirm. The menu and the first tiles say the same */
    const waiting = st => {
      const mine = me(st).roles, all = inReview().flatMap(([d, c]) => open(d, c)), to = needs();
      const ownReviews = all.filter(r => mine.includes(r)).length, ownNeeds = mine.length ? to.filter(n => !n.fresh || mine.includes(PO)).length : 0;
      return { ownReviews, ownNeeds, reviews: all.length, needs: to.length, own: ownReviews + ownNeeds, all: all.length + to.length };
    };
    const count = st => { const w = isEmpty(st) || !run() ? { all: 0 } : waiting(st); return w.all ? `${w.own} of ${w.all}` : ''; };
    const both = (a, b) => `${a} ${a === 1 ? 'review' : 'reviews'}, ${b} ${b === 1 ? 'requirement' : 'requirements'} to confirm`;
    const off = st => st === 'No active run' || !run() ? 'No run is active, so nothing can be reviewed. A project admin can activate one.' : me(st).roles.length ? '' : 'You need a reviewer role in this project. A project admin can give it to you.';
    const note = (kind, title, rest = '', action = '') => `<div class="note ${kind}" ${kind === 'bad' ? 'role="alert"' : ''}><div><b>${title}</b> ${rest}</div>${action}</div>`;
    const notes = st => `${st === 'No active run' || !run() ? note('warn', 'No run is active.', 'Everything can be read. Nothing can be sent, validated or sent back.', '<a class="btn" href="#/runs">Go to runs</a>') : ''}${st === 'Cannot save here' ? note('info', 'You can read this page.', 'To decide, you need a reviewer role in this project. Ask a project admin.') : ''}${st === 'Changed by someone else' ? note('bad', 'Ravi Menon saved this chunk in the meantime, so nothing was done.', 'It is a draft again and has to be sent for review anew. Your comment is still here.', '<button data-calm>Show it as it is now</button>') : ''}`;
    const calm = v => { retry(v); v.querySelectorAll('[data-calm]').forEach(b => { b.onclick = () => { document.getElementById('mock').value = 'Populated'; render(); }; }); };
    const said = d => `${badge(d[6] ? 'Validated' : 'Rework', d[6] ? 'Validated' : 'Sent back')} ${esc(d[5])}, ${d[4].toLowerCase()}, ${d[0]}${d[8] ? `, entered by ${esc(d[8])}` : ''}${d[7] ? `: "${esc(d[7])}"` : ''}`;
    const href = (d, c) => `#/review/${d}/${c}`;
    const people = (r, st) => st === 'Nobody has the role' && r === PO ? [] : HOLDS[r];
    const who = (r, st) => people(r, st).length ? `${r} (${people(r, st).join(', ')})` : `${r} <span class="tag">Nobody has this role</span>`;

    /* ---- Everything that waits ---- */
    function overview({ state: st }) {
      const page = { crumbs: ['Work', 'Section review'], title: 'Section review', intro: 'Nothing counts before people have read it. Here is what waits, and what was decided.', after: calm };
      page.html = common(st === 'Empty' ? '' : st, page.title); if (page.html) return page;
      if (isEmpty(st)) { page.html = state({ title: 'Nothing waits for a review', text: 'A chunk appears here after somebody selected "Send for review" on its page.', action: '<a class="btn primary" href="#/vision">Open the vision canvas</a>' }); return page; }
      const mine = me(st).roles, rows = inReview(), own = rows.filter(([d, c]) => open(d, c).some(r => mine.includes(r))), others = rows.filter(x => !own.includes(x)), to = needs();
      const docs = docsNow(), all = docs.flatMap(d => d[3]), rest = docs.flatMap(d => d[3].filter(c => !['Validated', 'In review', 'Not started'].includes(c[2])).map(c => [d[1], c]));
      const w = waiting(st);
      const listOf = (label, some) => table(label, ['Chunk', 'What it is', 'Still has to decide', 'Sent', ''], some.map(([d, c, t, rev]) => [`<a href="${href(d, c)}"><b>${nameOf(d, c)}</b></a><br><span class="small muted mono">${d} ${rev}</span>`, t, open(d, c).map(r => who(r, st)).join('<br>'), line(`${SENT[key(d, c)]?.at.split(',')[0] || TODAY}<br><span class="small muted">${SENT[key(d, c)]?.by || 'Rajesh V'}</span>`), ['act', `<a class="btn" href="${href(d, c)}">${some === own ? 'Review' : 'Open'}<span class="sr"> ${nameOf(d, c)}</span></a>`]]));
      page.html = `${notes(st)}
        ${tiles([['Waiting for you', w.own, both(w.ownReviews, w.ownNeeds)], ['All that waits', w.all, both(w.reviews, w.needs)], ['Validated in this run', `${all.filter(c => c[2] === 'Validated').length} of ${all.length}`, `Chunks of ${run()?.id || 'the run'}`]])}
        ${own.length ? card('Waiting for you', listOf('Waiting for you', own)) : ''}
        ${others.length ? card('Waiting for others', `${listOf('Waiting for others', others)}${mine.length ? small('You can enter what somebody else decided. Both names are kept.') : ''}`) : ''}
        ${!rows.length ? card('Waiting for a review', '<p class="muted">No chunk waits for a review.</p>') : ''}
        ${to.length ? card('Requirements to confirm', `${table('Requirements to confirm', ['Id', 'Requirement', 'Who confirms', ''], to.map(n => [id(n.id), n.text, n.fresh ? 'Ravi Menon, product owner' : 'Who asked for it, or somebody for them', ['act', `<a class="btn" href="#/expectations">Open<span class="sr"> ${n.id}</span></a>`]]))}`) : ''}
        ${rest.length ? card('Not ready for a review', list(rest.map(([d, c]) => `${badge(c[2])} <a href="${d === BRD ? `#/brd/${c[0]}` : '#/journeys'}">${nameOf(d, c[0])}</a>. ${c[2] === 'Rework' ? (x => x ? `${esc(x[5])}, ${x[4].toLowerCase()}, sent it back: "${esc(x[7])}"` : 'It was sent back.')(DONE.find(x => x[1] === d && x[2] === c[0] && !x[6])) : c[0] === 'B' ? 'A check fails: 2 confirmed requirements are not covered.' : 'It was not sent for review yet.'}`))) : ''}
        ${card('Documents', list(docs.map(x => { const own = x[3].map(y => y[2]), is = own.every(y => y === 'Validated') ? 'Approved' : own.includes('In review') ? 'In review' : 'Draft'; return `${badge(is)} ${x[0]} <span class="small muted mono">${x[1]}</span>`; })))}
        ${card('Decided so far', `${list(DONE.map(d => `<a href="${href(d[1], d[2])}">${nameOf(d[1], d[2])}</a> <span class="small muted">${d[3]}</span><br>${said(d)}`))}${small('Newest first. Nothing is ever taken out of this list, also not after a chunk was written again.')}`)}`;
      return page;
    }

    /* ---- One chunk ---- */
    let typed = {};
    function review({ params: [d, c], state: st }) {
      const found = chunkIn(d, c); if (!found || !NAME[d]) return null;
      const k = key(d, c), status = found[2], doc = docOf(d, c), sent = SENT[k], left = open(d, c), mine = me(st).roles, waits = status === 'In review', gone = st === 'Changed by someone else';
      const page = { crumbs: [['Section review', '#/review'], nameOf(d, c)], title: `${nameOf(d, c)}: ${found[1]}`, intro: `<span class="row">${badge(status)}<span><span class="mono">${d}</span> ${doc[2]} · ${run().id}</span></span>`, after: v => { calm(v); events(v, d, c, st); } };
      page.html = common(st, page.title); if (page.html) return page;
      const why = off(st), fails = st === 'A check fails now' && waits, own = left.filter(r => mine.includes(r)), every = rolesOf(d, c), decided = x => !waits || !left.includes(x), role = every.includes(typed.role) ? typed.role : own[0] || left[0] || every.find(x => mine.includes(x)) || every[0], isOwn = mine.includes(role), wrote = sent?.writer === me(st).name;
      const text = TEXT[k] || run().text[`${doc[0]} ${c}`] || '', before = DONE.filter(x => x[1] === d && x[2] === c);
      const form = !(waits || status === 'Validated') || why || gone ? '' : `<form id="rev" novalidate>
        <div class="two"><div class="field"><label for="role">Decide as</label><select id="role">${every.map(r => `<option ${r === role ? 'selected' : ''}>${r}</option>`).join('')}</select><span class="hint">${isOwn ? 'This is your own role.' : 'This is not your role. SIA records that you entered it.'}${decided(role) ? ' It has validated this chunk, so it can only be sent back.' : ''}</span></div>
        ${isOwn ? '' : `<div class="field"><label for="person">Who decided?</label><input id="person" maxlength="60" value="${esc(typed.person ?? people(role, st)[0] ?? '')}" aria-describedby="personh"><span class="hint" id="personh">${people(role, st).length ? `${people(role, st).join(', ')} has this role.` : 'Nobody in this project has this role. A project admin can give it to somebody.'} Everybody can read both names later.</span></div>`}</div>
        ${isOwn && wrote ? note('info', 'You also wrote this text.', 'You can decide, and everybody can see it.') : ''}
        <div class="field"><label for="comment">Comment</label><textarea id="comment" aria-describedby="commenth" style="min-height:70px">${esc(typed.comment || '')}</textarea><span class="hint" id="commenth">Needed when you send it back: say what has to change.</span></div>
        <div class="row">${decided(role) ? '' : `<button type="button" class="primary" id="ok" ${fails ? 'disabled aria-describedby="okh"' : ''}>Validate</button>`}<button type="button" class="danger" id="back">Send back</button>${fails ? '<span class="small muted" id="okh">A check fails, so it cannot be validated.</span>' : ''}</div></form>`;
      page.html = `${notes(st)}
        ${fails ? note('bad', 'This chunk cannot be validated now.', 'NT-0019 was confirmed after this was written, and no section names it. Send it back, or wait until it is covered.') : ''}
        ${!waits && status !== 'Validated' && !gone ? note('info', `This chunk is not in review.`, status === 'Rework' ? 'It was sent back, and comes here again after a new text was saved and sent.' : 'It comes here once somebody sends it for review.', `<a class="btn" href="${d === BRD ? `#/brd/${c}` : d === VISION ? `#/vision/${c}` : `#/journeys/${c}`}">Open the chunk</a>`) : ''}
        ${card('1. Read it', `${sent ? `<p class="small muted">Written by ${sent.writer} on ${sent.written}. Sent for review by ${sent.by} on ${sent.at}.</p>` : ''}
          ${d === MOCK ? '<p class="muted">The mockup stands here in its frame, wide or as on a phone, with the links of its actions beside it. See <a href="#/journeys/SCR-02">SCR-02</a>.</p>' : asDocument(text) || '<p class="muted">No text yet</p>'}
          <details style="margin-top:16px"><summary>Show the text as it was saved</summary><pre class="small" style="white-space:pre-wrap;margin-top:8px">${esc(text)}</pre></details>`)}
        ${card('2. What SIA checked', `${checks([...fails ? [['Blocking', 'NT-0019 is a confirmed requirement, and no section names it.']] : [], ['Passed', 'Every section is there, and none is empty.'], ...d === BRD ? [['Warning', 'The measure "within one working day" is an assumption. Nobody confirmed it.']] : []])}${small('Checked again just now, against everything that is saved and confirmed today.')}`)}
        ${card(waits ? '3. Decide' : '3. Decisions', `<ul class="list" style="margin-bottom:16px">${rolesOf(d, c).map(r => { const x = before.find(y => y[4] === r && (!waits || asked[k]?.[r])); return `<li>${x ? said(x) : `${badge('In review', waits ? 'Waits' : 'Not decided')} ${who(r, st)}`}</li>`; }).join('')}</ul>${why && waits ? `<p class="muted">${why}</p>` : ''}${form}`)}
        ${before.length ? card('Earlier decisions', list(before.map(x => `<span class="mono">${x[3]}</span> ${said(x)}`))) : ''}`;
      return page;
    }
    function events(v, d, c, st) {
      const q = s => v.querySelector(s), keep = () => { typed = { role: q('#role')?.value, person: q('#person')?.value, comment: q('#comment')?.value }; };
      if (q('#role')) q('#role').onchange = () => { keep(); delete typed.person; render(); document.getElementById('role').focus(); };
      const decide = ok => {
        keep();
        const k = key(d, c), chunk = chunkIn(d, c), role = typed.role || rolesOf(d, c).find(r => me(st).roles.includes(r)), mine = me(st).roles.includes(role), person = mine ? me(st).name : (typed.person || '').trim(), comment = (typed.comment || '').trim();
        if (!person) return wrong(v, 'person', 'Name the person who decided.');
        if (!mine && person.toLowerCase() === me(st).name.toLowerCase()) return wrong(v, 'person', 'You do not have this role. Name the person who decided.');
        if (!ok && !comment) return wrong(v, 'comment', 'Say what has to change.');
        const by = mine ? '' : me(st).name, rev = docOf(d, c)[2], name = nameOf(d, c);
        DONE.unshift([`${TODAY}, 10:30`, d, c, rev, role, person, ok, comment, by]);
        const before = chunk[2]; asked[k] = ok ? { ...asked[k], [role]: true } : {};
        const left = open(d, c); chunk[2] = !ok ? 'Rework' : left.length ? 'In review' : 'Validated'; setters[k]?.(chunk[2]);
        runs.touch(); typed = {};
        const as = mine ? `as ${role.toLowerCase()}` : `for the ${role.toLowerCase()}, ${person}`;
        activity.add(ok ? `validated ${name} ${as}` : `sent ${name} back ${as}: "${comment}"`, { who: me(st).name, role: (mine ? role : me(st).roles[0]).toLowerCase(), kind: AREA[d], run: run().id, doc: d, ...before !== chunk[2] ? { diff: [['Status', before, chunk[2]]] } : {} });
        render(); document.querySelector('#view h1').focus({ preventScroll: true });
        toast(!ok ? 'Sent back. Everybody who can write reads your comment on the chunk.' : left.length ? `Validated. ${left.join(' and ')} still has to decide.` : `${name} is validated.`);
      };
      if (q('#ok')) q('#ok').onclick = () => decide(true);
      if (q('#back')) q('#back').onclick = () => decide(false);
    }

    /* ---- The card at the end of every chunk page ---- */
    /* given: { doc, chunk, status, why: nothing can be saved, unsaved: text that is not saved, fails: a check that stops it } */
    function cardOf({ doc, chunk, status, why, unsaved, fails }) {
      const roles = rolesOf(doc, chunk).join(' and '), stop = why || (unsaved ? 'Save the text first.' : '') || fails || '';
      const body = status === 'Draft' ? `<p>${roles} ${rolesOf(doc, chunk).length > 1 ? 'have' : 'has'} to validate it. It counts only then.</p><div class="row" style="margin-top:12px"><button data-send ${stop ? 'disabled aria-describedby="sendh"' : ''}>Send for review</button>${stop ? `<span class="small muted" id="sendh">${stop}</span>` : ''}</div>`
        : status === 'In review' ? `<p>It waits for: ${open(doc, chunk).map(r => who(r, '')).join(', ')}. A new save makes it a draft again, and decisions that were made already do not count for the new text.</p><a class="btn" style="margin-top:12px" href="${href(doc, chunk)}">Open the review</a>`
        : status === 'Validated' ? `<p>Validated by ${roles.toLowerCase()}.</p>${chunkIn(doc, chunk) ? `<a class="btn" style="margin-top:12px" href="${href(doc, chunk)}">See who decided</a>` : ''}`
        : status === 'Rework' ? `<p>It was sent back. Save a new text, then send it again. When the text is still right, save it as it is.</p><a class="btn" style="margin-top:12px" href="${href(doc, chunk)}">See what was said</a>`
        : status === 'Needs regeneration' ? '<p>It can be sent for review after it was saved again.</p>' : '<p class="muted">It can be sent for review once it has a text.</p>';
      return card('Review', body);
    }
    /* given: { doc, chunk, title, text, set(status): of its own page } */
    function send({ doc, chunk, title, text, set }) {
      const who = 'Rajesh V', k = key(doc, chunk); setters[k] = set; if (text) TEXT[k] = text;
      if (!chunkIn(doc, chunk)) extra.push([NAME[doc], doc, 'r0.2', [[chunk, title, 'Draft']]]);
      SENT[key(doc, chunk)] = { by: who, at: `${TODAY}, 10:30`, writer: who, written: `${TODAY}, 10:30` }; asked[key(doc, chunk)] = {};
      chunkIn(doc, chunk)[2] = 'In review'; set?.('In review');
      runs.touch(); activity.add(`sent ${nameOf(doc, chunk)} for review`, { role: 'business analyst', kind: AREA[doc], run: run()?.id, doc, diff: [['Status', 'Draft', 'In review']] });
      toast(`Sent for review. ${rolesOf(doc, chunk).join(' and ')} ${rolesOf(doc, chunk).length > 1 ? 'have' : 'has'} to decide.`);
    }
    const startCard = (v, given) => { const b = v.querySelector('[data-send]'); if (b) b.onclick = () => { send(given); render(); }; };
    return { STATES: ['A check fails now', 'Nobody has the role'], count, card: cardOf, startCard, routes: [[/^\/review$/, overview], [/^\/review\/([A-Z0-9-]+)\/([A-Z0-9-]+)$/, review]] };
  };
})();
