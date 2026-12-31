/* Early ideas for RAM: quality and delivery metrics. All data is invented. See story.js */
(function () {
  'use strict';
  const { esc, badge, toast, dialog } = Shell;
  const { SCORES, formerOf, goal, scoreBadge, RUBRICS, STAGES, MODULES, ARTIFACTS, METRICS, ACTIONS, sum, table, card, tiles, id, line, small, chart, wrong, addRam, app } = Early;
  const none = text => `<span class="muted">${text}</span>`;
  const quality = SCORES.filter(s => !s.gap), gap = SCORES.find(s => s.gap), art = code => ARTIFACTS.find(a => a.id === code);
  const flags = s => `${s.old ? ' <span class="tag">out of date</span>' : ''}${s.by ? '' : ' <span class="tag">unconfirmed</span>'}`;
  const history = s => [...formerOf(s).map(f => [f[3], f[4], f[2], f[0]]), [s.on, s.score, s.rev, s.id]];
  const picture = s => chart({ title: s.gap ? 'Journeys to BRD' : s.name, points: history(s).map(h => [h[0], h[1]]), min: 50, max: 100, target: goal(s.gap), from: '12 Dec 2026', to: '24 Dec 2026' });

  addRam('/quality', sub => {
    if (!sub) return {
      label: 'Quality', sia: '#/brd', intro: 'How good the documents are, and whether they fit together. Scores inform, people decide',
      html: `
        ${tiles([['Average of completed stages', '80.5', 'Stages 0 and 1'], ['Lowest gap score', gap.score, 'Stage 1 to 2'], ['To be scored again', quality.filter(s => s.old).length, 'Its document changed'], ['Not confirmed by a person', SCORES.filter(s => !s.by).length, SCORES.filter(s => !s.by).map(s => s.id).join(', ') || 'All are confirmed']])}
        ${card('Stages', table('Scores and decisions by stage', ['Stage', 'Quality', 'Gap to the stage before', 'Go or no-go'], STAGES.map((s, n) => {
          const q = quality.find(x => x.stage === n), d = n === 2 && app.decision();
          return [`<a href="#/stage/${n}">${n} ${s.name}</a>`, q ? `<a href="#/quality/${q.id}">${scoreBadge(q.score)}</a>${flags(q)}` : badge(n < 5 ? 'Not reviewed' : 'Not applicable'), n === 2 ? `<a href="#/quality/${gap.id}">${scoreBadge(gap.score, 1)}</a>${flags(gap)}` : badge(n === 0 || n === 5 || n > 6 ? 'Not applicable' : n === 1 || n === 6 ? 'No rubric yet' : 'Not reviewed'), n < 2 ? `${badge('Go')} <span class="small muted">Ravi Menon</span>` : d ? badge(d.go) : n === 2 ? badge('Awaiting decision') : n === 7 ? none('Decided in SIA') : badge('Not started')];
        })))}
        ${card('Documents', table('Scores by document', ['Document', 'Scored on', 'Quality', 'Confirmed by', 'Date'], quality.map(s => [`<a href="#/quality/${s.id}">${s.name}</a>`, `${s.rev}${s.old ? `, now ${art(s.doc).rev}` : ''}`, `${scoreBadge(s.score)}${flags(s)}`, s.by || none('Nobody yet'), line(s.on)])))}
        ${card('Where things get lost', `${table('Gap scores by module', ['Module', 'Journeys to BRD', 'BRD to design', 'Design to stories', 'Stories to tests'], MODULES.map((m, i) => [`<b>${m}</b>`, i ? badge('Not reviewed') : `<a href="#/quality/${gap.id}">${scoreBadge(gap.score, 1)}</a>`, badge('Not reviewed'), badge('Not reviewed'), badge('No rubric yet')]))}${small('A field without a score says why. It is never 0.')}`)}
        ${card('How the scores changed', `<div class="two">${[...SCORES].reverse().map(picture).join('')}</div>${small('Each revision is scored once. Nobody can repeat a review to get a better number.')}`)}
        <div class="two">${card('What a score means', table('Bands', ['Result', 'Quality', 'Gap'], [[badge('Pass'), '75 to 100', '85 to 100'], [badge('Conditional'), '60 to 74', '70 to 84'], [badge('Fail'), 'Below 60', 'Below 70']]) + small('Some rules are critical. When one of them gets less than half of its points, the result is Fail, whatever the sum is.'))}
        ${card('Rubrics', `<p>A rubric is the list of rules for one kind of document. ${RUBRICS.quality.length} are for quality and ${RUBRICS.gap.length} for gaps.</p><details style="margin-top:8px"><summary>Read the list</summary>${table('Rubrics', ['Rubric', 'Kind', 'Stage'], [...RUBRICS.quality.map(([n, s]) => [n, 'Quality', ['num', s]]), ...RUBRICS.gap.map(([n, s]) => [n, 'Gap', ['num', s]])])}</details>${small('Still to be written: test plan, and stories to tests.')}`)}</div>`
    };
    const s = SCORES.find(x => x.id === sub);
    if (!s) return null;
    const lost = [...s.rules].sort((a, b) => (b[1] - b[2]) - (a[1] - a[2]));
    return {
      label: 'Quality', title: `${s.id}: ${s.name}`, crumb: s.id, sia: art(s.doc).sia, intro: `${scoreBadge(s.score, s.gap)}${flags(s)} pass mark ${goal(s.gap)}`,
      html: `
        ${s.old ? `<div class="note warn"><div><b>This score is out of date.</b> It was given for ${s.rev}. The document is now ${art(s.doc).rev} and has to be scored again.</div></div>` : ''}
        ${card(`Where ${100 - s.score} points were lost`, table('Rules', ['Rule', 'Points', 'Lost', 'Evidence'], lost.map(([rule, max, got, why, critical]) => [`${rule}${critical ? ' <span class="tag">critical</span>' : ''}`, ['num oneline', `${got} of ${max}`], ['num', max - got], ['what', why]])))}
        <div class="two">${card('What was scored', `<ul class="list">${[...s.gap ? [s.from] : [], s.doc].map(c => `<li><a href="#/artifacts/${c}">${art(c).name}</a></li>`).join('')}</ul>${small(`${s.rev}, on ${s.on}. RAM added up the points again and got the same result.`)}`)}
        ${card('Confirmed by a person', s.by ? `<p>${badge('Passed', 'Confirmed')} ${esc(s.by)}</p>` : '<p class="muted" style="margin-bottom:12px">Nobody has confirmed it yet. Until then it only informs.</p><button class="primary" id="yes">Confirm this score</button>')}</div>
        ${card('History', `${picture(s)}${table('History', ['Score', 'Revision', 'Date', 'Result'], history(s).reverse().map(([on, n, rev, code]) => [id(code), rev, line(on), scoreBadge(n, s.gap)]))}`)}
        <a class="btn" href="#/quality">All scores</a>`,
      after: v => { const b = v.querySelector('#yes'); if (b) b.onclick = () => { s.by = `${app.user().name}, ${app.user().role.toLowerCase()}`; app.activity.add(`Score ${s.id} was confirmed`, { who: app.user().name, role: app.user().role.toLowerCase(), kind: 'Review', ref: s.id, href: `#/quality/${s.id}`, own: 1 }); app.render(); toast('Score confirmed.'); }; }
    };
  });

  /* ---- Delivery metrics: today, or a look ahead to 10 Mar 2027 ---- */
  const LATER = '10 Mar 2027';
  let later = false;
  const last = m => m.results.at(-1)?.[1], reaches = (m, v, limit) => m.sign === '≥' ? v >= limit : v <= limit;
  const verdict = m => { const v = last(m); return v === undefined ? '' : reaches(m, v, m.target) ? 'Pass' : reaches(m, v, m.near) ? 'Conditional' : 'Fail'; };
  const WORDS = { Pass: 'On target', Conditional: 'Near target', Fail: 'Off target' };
  const starts = m => m.stage > 6;
  const status = m => !later ? badge('Not measured yet') : verdict(m) ? badge(verdict(m), WORDS[verdict(m)]) : starts(m) ? badge('Not applicable', `From stage ${m.stage}`) : badge('Not measured yet');
  const trend = m => { const [a, b] = m.results.slice(-2); return !b ? 'First result' : a[1] === b[1] ? 'Same' : (b[1] > a[1]) === (m.sign === '≥') ? 'Better' : 'Worse'; };
  const target = m => m.target ? `${m.sign} ${m.target}${m.unit}` : '0';
  const name = mid => METRICS.find(m => m.id === mid).name;
  const must = METRICS.filter(m => m.must);
  const view = () => `<div class="row" style="margin-bottom:16px"><span class="seg" role="group" aria-label="Day"><button data-later="" aria-pressed="${!later}">24 Dec 2026</button><button data-later="1" aria-pressed="${later}">Look ahead to ${LATER}</button></span></div>`;
  const switched = v => v.querySelectorAll('[data-later]').forEach(b => { b.onclick = () => { later = Boolean(b.dataset.later); if (!later && location.hash === '#/metrics/later') window.history.replaceState(null, '', '#/metrics'); app.render(); document.querySelector(`[data-later="${later ? 1 : ''}"]`).focus(); }; });
  const day = () => later ? { day: LATER, before: 'nothing was measured' } : {};
  const actions = () => later ? `${table('Corrective actions', ['Id', 'Metric', 'What went wrong', 'What is done', 'Owner', 'Due', 'Status'], ACTIONS.map(a => [id(a[0]), `<a href="#/metrics/${a[1]}">${name(a[1])}</a>`, esc(a[2]), esc(a[3]), line(esc(a[4])), line(esc(a[5])), badge('In progress', 'Open')]))}<button id="act" style="margin-top:12px">Add a corrective action</button>` : '<p class="muted">None yet. They start with the first result that is off target.</p>';
  function addAction() {
    dialog({
      title: 'Add a corrective action', confirm: 'Add corrective action',
      body: `<div class="field"><label for="am">Metric</label><select id="am" name="am">${METRICS.filter(m => ['Fail', 'Conditional'].includes(verdict(m))).map(m => `<option value="${m.id}">${m.name}</option>`).join('')}</select></div><div class="field"><label for="aw">What went wrong?</label><input id="aw" name="aw" aria-describedby="awh"><span class="hint" id="awh">The reason, not the number.</span></div><div class="field"><label for="ad">What is done?</label><input id="ad" name="ad" aria-describedby="adh"><span class="hint" id="adh">One step that can be checked.</span></div><div class="two"><div class="field"><label for="ao">Owner</label><input id="ao" name="ao" value="Tom Berg"></div><div class="field"><label for="at">Due</label><input id="at" name="at" value="17 Mar 2027"></div></div>`,
      onConfirm: (f, d) => {
        const g = k => f.get(k).trim();
        if (!g('aw')) return wrong(d, 'aw', 'Write what went wrong.');
        if (!g('ad')) return wrong(d, 'ad', 'Write what is done.');
        const a = [`CA-${String(ACTIONS.length + 1).padStart(3, '0')}`, f.get('am'), g('aw'), g('ad'), g('ao') || 'No owner yet', g('at') || 'No day yet'];
        ACTIONS.push(a); app.activity.add(`Corrective action ${a[0]}: "${a[3]}"`, { at: `${LATER}, 10:30`, who: app.user().name, role: app.user().role.toLowerCase(), kind: 'Decision', ref: a[0], href: '#/metrics', own: 1 }); app.render(); toast(`${a[0]} added.`);
      }
    });
  }
  addRam('/metrics', sub => {
    /* A link from a stage page opens the later day at once */
    if (sub === 'later') later = true;
    if (!sub || sub === 'later') {
      const n = w => METRICS.filter(m => verdict(m) === w).length, without = must.filter(m => !later || (!m.results.length && !starts(m)));
      return {
        label: 'Delivery metrics', crumb: `Look ahead to ${LATER}`, ...day(), intro: `${METRICS.length} metrics in 7 groups. ${must.length} are proposed as mandatory`,
        html: `${view()}
          ${later ? tiles([['On target', n('Pass'), `Of ${n('Pass') + n('Conditional') + n('Fail')} with a result`], ['Near target', n('Conditional'), 'To be watched'], ['Off target', n('Fail'), 'With a corrective action'], ['Mandatory without a result', without.length, without.map(m => m.id).join(', ')], ['Not applicable yet', METRICS.filter(starts).length, 'They start in stages 7 and 8']])
            : '<div class="note"><div><b>Nothing is measured yet.</b> The targets are proposals. The project confirms them before the first result.</div></div>'}
          ${[...new Set(METRICS.map(m => m.group))].map(g => { const all = METRICS.filter(m => m.group === g); return card(`${g} <span class="tag">${all.length}</span>`, table(g, ['Id', 'Metric', 'Kind', 'Target', ...later ? ['Result', 'Status', 'Trend'] : ['Status']], all.map(m => [id(m.id, `#/metrics/${m.id}`), m.name, m.must ? 'Mandatory' : 'Good to have', line(target(m)), ...later ? [['num oneline', m.results.length ? `${last(m)}${m.unit}` : none('None')], status(m), m.results.length ? line(trend(m)) : none('None')] : [status(m)]]))); }).join('')}
          ${card('Corrective actions', actions())}
          ${card(`Mandatory, but without a result <span class="tag">${without.length}</span>`, later ? table('Mandatory without a result', ['Metric', 'Why'], without.map(m => [`<a href="#/metrics/${m.id}">${m.name}</a>`, m.why])) : `<p class="muted">All ${without.length} mandatory metrics are waiting for their first result.</p>`)}
          ${small('SIA measures what it can by itself. Nobody has to prepare a file. Metrics never change the health of the project or a gate.')}`,
        after: v => { switched(v); const b = v.querySelector('#act'); if (b) b.onclick = addAction; }
      };
    }
    const m = METRICS.find(x => x.id === sub);
    if (!m) return null;
    const own = ACTIONS.filter(a => a[1] === m.id), top = Math.max(m.target, ...m.results.map(r => r[1]));
    return {
      label: 'Delivery metrics', title: m.name, crumb: m.id, ...day(), intro: `${status(m)} ${m.id} · ${m.group} · ${m.must ? 'mandatory' : 'good to have'}`,
      html: `${view()}
        <div class="two">${card('What it says', `<p>${m.how}.</p><dl class="kv" style="margin-top:12px"><dt>Target</dt><dd>${target(m)}</dd><dt>Near target</dt><dd>${m.near === m.target ? 'No room: the target has to be reached' : `${m.sign} ${m.near}${m.unit}`}</dd><dt>Result</dt><dd>${later && m.results.length ? `${last(m)}${m.unit}` : later ? m.why : 'Not measured yet'}</dd></dl>`)}
        ${card('History', later && m.results.length ? chart({ title: m.name, points: m.results, max: m.unit === '%' || top > 10 ? 100 : Math.max(2, Math.ceil(top / 2) * 2), target: m.target, unit: m.unit, from: m.results[0][0], to: LATER }) : `<p class="muted">${later ? `${m.why}.` : 'No result yet.'}</p>`)}</div>
        ${later && own.length ? card('Corrective actions', table('Corrective actions', ['Id', 'What went wrong', 'What is done', 'Owner', 'Due'], own.map(a => [id(a[0]), esc(a[2]), esc(a[3]), line(esc(a[4])), line(esc(a[5]))]))) : ''}
        <a class="btn" href="#/metrics">All metrics</a>`,
      after: switched
    };
  });
})();
