/* Early idea for SIA: section review. All data is invented. See story.js */
(function () {
  'use strict';
  const { esc, badge, toast } = Shell;
  const { NEEDS, due, table, card, tiles, id, checks, small, wrong, add, app, statusOf, setStatus, waiting } = Early;
  const PEOPLE = { 'Product owner': 'Ravi Menon', 'Business analyst': 'Rajesh V' };
  const done = [];
  let first = 'Business analyst';

  add('/review', sub => {
    if (sub) return null;
    const open = NEEDS.filter(n => n.open), reviewing = statusOf('A') === 'In review';
    const history = done.length ? `<h3 style="margin-top:16px">Reviews so far</h3><ul class="list small">${done.map(d => `<li>${d}</li>`).join('')}</ul>` : '';
    const chosen = due.includes(first) ? first : due[0];
    const form = !reviewing ? '' : `<form id="rev" novalidate style="margin-top:16px">
        <div class="two"><div class="field"><label for="role">Review as</label><select id="role">${due.map(r => `<option ${r === chosen ? 'selected' : ''}>${r}</option>`).join('')}</select><span class="hint" id="for"></span></div>
        <div class="field"><label for="person">Person who decided</label><input id="person" value="${PEOPLE[chosen]}"></div></div>
        <div class="field"><label for="comment">Comment</label><textarea id="comment" aria-describedby="commenth" style="min-height:70px"></textarea><span class="hint" id="commenth">Needed when you send it back.</span></div>
        <label class="pick"><input type="checkbox" id="read" aria-describedby="readh"><span>I have read this chunk</span></label><p class="field" style="margin:0"><span class="hint" id="readh"></span></p>
        <div class="row"><button type="button" class="primary" id="ok">Validate</button><button type="button" class="danger" id="back">Send back</button></div></form>`;
    return {
      intro: 'Every chunk is read by people before it counts. Validate it, or send it back with a comment.',
      html: `
        ${tiles([['Waiting', waiting(), 'For all roles together'], ['Chunks to review', reviewing ? 1 : 0, reviewing ? `${due.length} ${due.length === 1 ? 'role has' : 'roles have'} not decided yet` : 'Nothing is waiting'], ['Requirements to confirm', open.length, 'From the expectations'], ['Validated in this run', `${7 + (statusOf('A') === 'Validated' ? 1 : 0)} of 11`, 'Chunks of RUN-003']])}
        ${card(`BRD, chunk A: Goals, people and scope ${badge(statusOf('A'))}`, `<p class="muted"><span class="mono">SIARAM-BRD-PROJECT</span> r0.3 · §1–§6 · written by Rajesh V on 22 Dec 2026, sent for review on 23 Dec 2026</p>
          <details open style="margin-top:12px"><summary>Read the chunk</summary><p style="margin-top:8px"><b>Goals.</b> Every application is described once, and work starts only after an approval.</p><p style="margin-top:8px"><b>Scope.</b> Setting up, approving and archiving projects.</p><p style="margin-top:8px"><b>People.</b> Project admins describe a project. Platform admins approve it.</p></details>${form}${history}`)}
        ${open.length ? card('Requirements to confirm', table('Requirements to confirm', ['Id', 'Requirement', 'Who confirms', 'Open'], open.map(n => [id(n.id), n.text, n.fresh ? 'Ravi Menon, product owner' : 'Rajesh V, who asked for it', `<a href="#/expectations">Open<span class="sr"> ${n.id}</span></a>`]))) : ''}
        ${card('Not ready for a review', checks([[statusOf('B') === 'Draft' ? 'Draft' : 'Needs regeneration', `<a href="#/brd/B">BRD chunk B</a>. It cannot be validated while <a href="#/brd">confirmed requirements are not covered</a>.`], ['Needs regeneration', '<a href="#/brd/C">BRD chunk C</a>. Tom Berg, dev lead, sent it back on 25 Dec 2026.'], ['Not started', '<a href="#/brd/D">BRD chunk D</a>']]))}`,
      after: v => {
        const role = v.querySelector('#role');
        if (!role) return;
        const say = () => { first = role.value; v.querySelector('#person').value = PEOPLE[first]; v.querySelector('#for').textContent = first === 'Business analyst' ? 'This is your own role. You also wrote this chunk, and SIA records that.' : 'This is not your role. SIA records that you entered it on behalf of this person.'; };
        role.onchange = say; say();
        const decide = ok => {
          const comment = v.querySelector('#comment').value.trim(), person = v.querySelector('#person').value.trim() || PEOPLE[first];
          if (!v.querySelector('#read').checked) return wrong(v, 'read', 'Read the chunk, then tick this box.');
          if (!ok && !comment) return wrong(v, 'comment', 'Say what has to change.');
          const own = person === 'Rajesh V';
          done.push(`${badge(ok ? 'Validated' : 'Rework', ok ? 'Validated' : 'Sent back')} ${esc(person)}, ${first.toLowerCase()}, 26 Dec 2026${own ? '' : ', entered by Rajesh V'}${comment ? `: "${esc(comment)}"` : ''}`);
          due.splice(due.indexOf(first), 1);
          if (!ok) setStatus('A', 'Rework'); else if (!due.length) setStatus('A', 'Validated');
          app.runs.touch();
          app.activity.add(ok ? 'validated BRD chunk A' : `sent BRD chunk A back: "${comment}"`, { who: person, role: first.toLowerCase(), kind: '2 Business Requirements', run: 'RUN-003', doc: 'SIARAM-BRD-PROJECT' });
          app.render(); toast(!ok ? 'Sent back. The comment is on the chunk.' : due.length ? `Validated. ${due[0]} still has to decide.` : 'Chunk A is validated.');
        };
        v.querySelector('#ok').onclick = () => decide(true); v.querySelector('#back').onclick = () => decide(false);
      }
    };
  });
})();
