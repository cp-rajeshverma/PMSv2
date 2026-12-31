/* Early ideas for the overview of RAM: timeline, what changed, SIA lane, module filter. All data is invented. See story.js */
(function () {
  'use strict';
  const { esc, badge } = Shell;
  const { STAGES, MODULES, approvedIn, RUN, CHUNKS, PENDING, NEEDS, dayOf, short, sum, table, app, toSia, small } = Early;
  const mark = '<span class="tag" title="A first idea to talk about. Nothing here is approved."><span aria-hidden="true">☺ </span>Early idea</span>';
  const card = (title, body) => `<section class="card noprint"><h2>${title} ${mark}</h2>${body}</section>`;
  let module = '';

  /* ---- Timeline ---- */
  const TODAY = '24 Dec 2026';
  function timeline() {
    const W = 940, L = 190, ROW = 30, T = 28, H = T + STAGES.length * ROW + 8, a = dayOf('28 Nov 2026'), b = dayOf('12 Apr 2027');
    const x = d => L + (d - a) / (b - a) * (W - L - 10), text = (px, py, t, more = '') => `<text x="${px}" y="${py}" ${more} style="font-size:var(--fs-label);paint-order:stroke;stroke:var(--panel);stroke-width:4px;fill:var(--${more.includes('data-ink') ? 'ink' : 'muted'})">${t}</text>`;
    const months = ['1 Dec 2026', '1 Jan 2027', '1 Feb 2027', '1 Mar 2027', '1 Apr 2027'].map(d => `<path d="M${x(dayOf(d))} ${T - 6}V${H}" style="stroke:var(--line)"/>${text(x(dayOf(d)) + 4, 14, d.slice(2))}`).join('');
    const rows = STAGES.map((s, n) => {
      const y = T + n * ROW, from = x(dayOf(s.from)), to = x(dayOf(s.to) + 1), st = n < 2 ? ['ok', 'done'] : n === 2 ? ['warn', 'in progress'] : ['none', 'planned'], days = `${short(s.from)} to ${short(s.to)}`, right = to + 150 < W;
      return `<g><title>Stage ${n}, ${esc(s.name)}: ${s.from} to ${s.to}, ${st[1]}</title>${text(0, y + 16, `${n} ${esc(s.name)}`, 'data-ink')}<rect x="${from}" y="${y + 4}" width="${to - from}" height="16" rx="4" style="fill:var(--${n < 3 ? st[0] : 'none-soft'});stroke:var(--${st[0]})"/>${text(right ? to + 6 : from - 6, y + 16, `${days}, ${st[1]}`, `text-anchor="${right ? 'start' : 'end'}"`)}</g>`;
    }).join('');
    const now = x(dayOf(TODAY));
    return `<div class="scroll" tabindex="0" role="region" aria-label="Timeline of the stages"><svg viewBox="0 0 ${W} ${H}" width="${W}" height="${H}" role="img" aria-label="${STAGES.map((s, n) => `Stage ${n}, ${esc(s.name)}: ${s.from} to ${s.to}`).join('. ')}">${months}<path d="M${now} ${T - 6}V${H}" style="stroke:var(--accent);stroke-width:2"/>${rows}</svg></div>
      ${small(`The upright line is ${TODAY}, when SIA published last. Days after it are planned.`)}`;
  }

  /* ---- What changed, in the week before the publish ---- */
  const CHANGED = [
    ['24 Dec 2026', 'Journeys and 3 mockups were approved', '#/artifacts/SIARAM-UXJ-PROJECT'], ['24 Dec 2026', 'The gap score from stage 1 to 2 rose from 70 to 76', '#/quality/GS-002'], ['23 Dec 2026', 'BRD chunk A was sent for review', '#/artifacts/SIARAM-BRD-PROJECT'],
    ['23 Dec 2026', 'Decided: a project code has three to six letters', '#/decisions'], ['19 Dec 2026', 'The vision was approved in r0.4', '#/artifacts/SIARAM-VISION-001'], ['18 Dec 2026', 'RUN-003 was started', '#/runs']
  ];
  const changed = () => `<ul class="list small">${CHANGED.map(([on, what, href]) => `<li><span class="muted">${on}</span> <a href="${href}">${what}</a></li>`).join('')}</ul><p class="small" style="margin-top:8px"><a href="#/activity">All activity</a></p>`;

  /* ---- SIA lane ---- */
  const lane = () => {
    const done = CHUNKS.filter(c => c[2] === 'Validated').length;
    return `<p><b>${RUN.id}</b> ${RUN.purpose}. ${done} of ${CHUNKS.length} chunks validated.</p>
      <ul class="list small" style="margin-top:8px">${RUN.docs.map(([type, , , all]) => `<li><b>${type}</b><br><span class="row" style="gap:4px 12px">${all.map(c => `<span>${c[0]} ${badge(c[2])}</span>`).join('')}</span></li>`).join('')}
      <li><b>${sum(PENDING, p => p[2].length)} reviews wait</b><br>${PENDING.map(([role, , all]) => `${role}: ${all.length}`).join(' · ')}</li>
      <li><b>Requirement packs</b><br>${NEEDS.filter(n => !n.open).length} confirmed, ${NEEDS.filter(n => n.open).length} to confirm</li><li><b>Compliance packs</b><br>DPDP, ISO 27001</li></ul>
      <p class="row small" style="margin-top:8px"><a href="#/runs">All about the run</a>${toSia(`#/runs/${RUN.id}`, 'Open in SIA', '')}</p>`;
  };

  Early.overview = {
    filter: () => `<div class="card row noprint"><label for="module"><b>Module</b></label><select id="module"><option value="">All modules</option>${MODULES.map(m => `<option ${m === module ? 'selected' : ''}>${m}</option>`).join('')}</select><span class="small muted" style="flex:1 1 220px">Changes "Artifacts approved". The other figures are for the whole project.</span>${mark}</div>`,
    approved: () => { const [ok, all] = approvedIn(module); return [`${ok} of ${all}`, module || 'All modules']; },
    more: () => `${card('Timeline', timeline())}<div class="two">${card('What changed since 17 Dec 2026', changed())}${card('SIA lane', lane())}</div>`,
    after: v => { const s = v.querySelector('#module'); if (s) s.onchange = () => { module = s.value; app.render(); document.querySelector('#module').focus(); }; }
  };
})();
