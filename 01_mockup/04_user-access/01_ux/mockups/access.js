/* SIA and RAM mockup, capability 04_user-access: sign-in, own account, people and roles. All data is invented.
   Each application has its own accounts and passes its own settings. */
(function () {
  'use strict';
  const { esc, badge, state, toast, dialog, setDirty } = Shell;
  const OWN = 'SOFTSMITH', today = '26 Dec 2026';
  const ROLES = { member: 'Team member', admin: 'Project admin' };
  const REVIEW = { sponsor: 'Sponsor', po: 'Product owner', ba: 'Business analyst', stakeholder: 'Stakeholder', sme: 'Module SME', architect: 'Architect', devlead: 'Dev lead', dba: 'DBA', designer: 'Experience designer', qa: 'QA' };
  const COMMON = ['password1234', '123456789012', 'qwertyuiop12'];
  const RIGHTS = {
    SIA: [
      ['Read documents and runs, compare runs', 1, 1, 1, 1], ['Write and save drafts in the active run', 1, 1, 1, 1],
      ['Validate a chunk or send it back', 0, 'For their reviewer role', 'With a reviewer role', 'With a reviewer role'],
      ['Start, activate, publish and delete runs', 0, 0, 1, 1], ['Continue with a caveat after a no-go', 0, 0, 1, 1],
      ['Set up the project', 0, 0, 1, 1], ['Invite people and give roles in the project', 0, 0, 1, 1],
      ['Approve projects', 0, 0, 0, 1], ['Change platform templates, packs and models', 0, 0, 0, 1], ['Block accounts, name platform admins', 0, 0, 0, 1],
      ['See tokens and cost', 'Own company', 'Own company', 'Own company', 1]],
    RAM: [
      ['Read everything that SIA published', 1, 1, 1, 1], ['Record go or no-go', 0, 'Sponsor or product owner', 'As sponsor or product owner', 'As sponsor or product owner'],
      ['Enter corrective actions', 0, 1, 1, 1], ['Invite people and give roles in the project', 0, 0, 1, 1], ['Block accounts, name platform admins', 0, 0, 0, 1],
      ['See tokens and cost', 'Own company', 'Own company', 'Own company', 1]]
  };

  window.AccessScreens = function ({ app, other, home, common, retry, level, current, projects, render, activity }) {
    const sia = app === 'SIA';
    const people = [
      { id: 'rajesh-v', name: 'Rajesh V', email: 'rajesh.v@softsmith.example', company: OWN, status: 'Active', last: '26 Dec 2026, 09:12', roles: { SIARAM: ['admin', ['ba']], SDC: ['admin', []], OCP: ['admin', []] } },
      { id: 'meera-shah', name: 'Meera Shah', email: 'meera.shah@softsmith.example', company: OWN, status: 'Active', last: '26 Dec 2026, 08:40', platform: true, roles: {} },
      { id: 'ravi-menon', name: 'Ravi Menon', email: 'ravi.menon@softsmith.example', company: OWN, status: 'Active', last: '25 Dec 2026, 17:05', roles: { SIARAM: ['member', ['po']] } },
      { id: 'tom-berg', name: 'Tom Berg', email: 'tom.berg@softsmith.example', company: OWN, status: 'Active', last: '24 Dec 2026, 14:31', roles: { SIARAM: ['member', ['devlead', 'architect']] } },
      { id: 'nina-park', name: 'Nina Park', email: 'nina.park@softsmith.example', company: OWN, status: 'Invited', sent: '25 Dec 2026', until: '28 Dec 2026, 10:00', roles: { SIARAM: ['member', ['designer']] } },
      { id: 'omar-haddad', name: 'Omar Haddad', email: 'omar.haddad@softsmith.example', company: OWN, status: 'Blocked', last: '2 Dec 2026, 11:20', roles: { SIARAM: ['member', ['qa']] } },
      ...sia ? [{ id: 'elena-rossi', name: 'Elena Rossi', email: 'elena.rossi@aismith.example', company: 'AISMITH', status: 'Active', last: '24 Dec 2026, 16:10', roles: { SDC: ['member', ['sponsor']] } }] : []
    ];
    const companies = sia ? { AISMITH: { initiator: 'elena-rossi' }, 'RV Tech': { initiator: '' } } : {};
    const find = id => people.find(p => p.id === id);
    const own = st => ({ platform: 'meera-shah', project: 'rajesh-v', initiator: 'elena-rossi' })[level(st)] || (sia ? 'tom-berg' : 'ravi-menon');
    /* The projects in which this person may give roles */
    // Projects whose only active project admin is this person
    const alone = p => Object.keys(p.roles).filter(c => p.roles[c][0] === 'admin' && !people.some(x => x !== p && x.status === 'Active' && x.roles[c]?.[0] === 'admin'));
    const mine = st => level(st) === 'platform' ? projects() : level(st) === 'initiator' ? projects().filter(p => p.customer === find(own(st)).company) : projects().filter(p => p.code === current());
    const may = st => ['platform', 'project', 'initiator'].includes(level(st));
    const denied = () => state({ title: 'This area is for admins', text: 'Your role does not include people and roles. Ask a project admin to invite someone or to change a role.', action: `<a class="btn" href="${home}">Back to the first page</a>` });
    const guard = (st, what) => (level(st) === 'initiator' ? '' : common(st, what)) || (may(st) ? '' : denied());
    const reviewNames = r => r[1].map(x => REVIEW[x]).join(', ');
    /* Every change of access is an entry in the activity log. No project: a change to the account itself */
    const note = (st, p, text, project, diff) => { const me = find(own(st)); activity.add(text, { who: me.name, role: { platform: 'platform admin', project: 'project admin', initiator: 'initiator' }[level(st)], kind: 'People and roles', about: p.id, project, diff }); };
    const inOrder = r => Object.keys(REVIEW).filter(k => r?.[1].includes(k)).map(k => REVIEW[k]).join(', ') || 'Nothing';
    const roleDiff = (a, b) => [['Role', a ? ROLES[a[0]] : 'No access', b ? ROLES[b[0]] : 'No access'], ['Reviews as', inOrder(a), inOrder(b)]].filter(d => d[1] !== d[2]);
    let scope = 'project', wasIn = false;
    const all = st => level(st) === 'platform' && scope === 'all';

    /* ---- Before sign-in ---- */
    const bare = page => ({ crumbs: [], bare: true, ...page });
    const passField = (id, label, hint, auto) => `<div class="field"><label for="${id}">${label}</label><input id="${id}" name="${id}" type="password" autocomplete="${auto}" aria-describedby="${id}h"><span class="hint" id="${id}h">${hint}</span></div>`;
    const show = '<label class="pick"><input type="checkbox" id="show"><span>Show password</span></label>';
    const showEvent = v => { const c = v.querySelector('#show'); if (c) c.onchange = () => v.querySelectorAll('[id^=pw]').forEach(i => { i.type = c.checked ? 'text' : 'password'; }); };
    const wrong = (v, id, text) => { const i = v.querySelector('#' + id), h = v.querySelector(`#${id}h`); h.dataset.hint = h.dataset.hint ?? h.textContent; i.setAttribute('aria-invalid', 'true'); h.className = 'fail'; h.textContent = text; i.focus(); return false; };
    const clear = v => v.addEventListener('input', e => { if (e.target.getAttribute('aria-invalid')) { e.target.removeAttribute('aria-invalid'); const h = v.querySelector(`#${e.target.id}h`); h.className = 'hint'; h.textContent = h.dataset.hint; } });
    const reset = () => { document.getElementById('mock').value = 'Populated'; };

    function signInPage({ state: st }) {
      const full = st === 'Too many attempts', out = wasIn; wasIn = false;
      return bare({ title: `Sign in to ${app}`, intro: `${other} has its own account and password.`, after: signInEvents,
        html: `${out ? '<div class="note info" role="status"><div><b>You are signed out.</b></div></div>' : ''}
          ${full ? '<div class="note bad" role="alert"><div><b>Too many attempts.</b> Try again in 15 minutes, or set a new password.</div></div>' : st === 'Wrong password' ? '<div class="note bad" role="alert"><div><b>Email or password is wrong.</b> After 5 wrong attempts you have to wait 15 minutes.</div></div>' : ''}
          <form class="card" novalidate><div class="field"><label for="email">Email</label><input id="email" name="email" type="email" autocomplete="username" aria-describedby="emailh"><span class="hint" id="emailh"></span></div>
          ${passField('pw', 'Password', '', 'current-password')}${show}<button class="primary" ${full ? 'disabled' : ''}>Sign in</button>
          <p style="margin-top:12px"><a href="#/forgot">I forgot my password</a></p></form>
          <p class="small muted">No account yet? A project admin invites you by email.</p>` });
    }
    function signInEvents(v) {
      showEvent(v); clear(v);
      v.querySelector('form').onsubmit = e => {
        e.preventDefault(); const f = new FormData(e.target);
        if (!f.get('email').trim()) return wrong(v, 'email', 'Enter your email.');
        if (!f.get('pw')) return wrong(v, 'pw', 'Enter your password.');
        if (document.getElementById('mock').value === 'Wrong password') { v.querySelector('#pw').value = ''; v.querySelector('#pw').focus(); return; }
        location.hash = home;
      };
    }
    function forgotPage() {
      return bare({ title: 'Set a new password', intro: 'We send you a link to choose a new one.', after: v => {
        clear(v);
        v.querySelector('form').onsubmit = e => {
          e.preventDefault(); const m = new FormData(e.target).get('email').trim();
          if (!m) return wrong(v, 'email', 'Enter your email.');
          v.querySelector('form').outerHTML = `<div class="note info" role="status"><div><b>Look in your mailbox.</b> If ${esc(m)} has an account in ${app}, a link is on its way. It works once, for 72 hours.</div></div>`;
        };
      }, html: `<form class="card" novalidate><div class="field"><label for="email">Email</label><input id="email" name="email" type="email" autocomplete="username" aria-describedby="emailh"><span class="hint" id="emailh"></span></div><button class="primary">Send the link</button></form><a href="#/sign-in">Back to sign-in</a>` });
    }
    const passwordFields = `${passField('pw', 'New password', 'At least 12 characters. Several words are easy to remember.', 'new-password')}${passField('pw2', 'Repeat the new password', '', 'new-password')}`;
    function goodPassword(v, a, b) {
      if (a.length < 12) return wrong(v, 'pw', `At least 12 characters. You entered ${a.length}.`);
      if (COMMON.includes(a.toLowerCase())) return wrong(v, 'pw', 'This password is used by many people and easy to guess. Choose another.');
      return a === b || wrong(v, 'pw2', 'The two passwords are not the same.');
    }
    const linkPage = invited => ({ state: st }) => {
      if (st === 'Link expired') return bare({ title: 'This link does not work any more', html: `<div class="card"><p style="margin-bottom:12px">A link works once, for 72 hours. ${invited ? 'Ask Rajesh V, who invited you, to send a new one.' : 'Ask for a new one.'}</p><a class="btn primary" href="${invited ? '#/sign-in' : '#/forgot'}">${invited ? 'Go to sign-in' : 'Send me a new link'}</a></div>` });
      return bare({ title: invited ? `Welcome to ${app}` : 'Choose a new password', intro: invited ? `Rajesh V invited you to AI SDLC Pipe Platform as team member and experience designer.` : 'You stay signed out on other devices until you use the new password.', after: v => {
        showEvent(v); clear(v);
        v.querySelector('form').onsubmit = e => { e.preventDefault(); const f = new FormData(e.target); if (invited && !f.get('name').trim()) return wrong(v, 'name', 'Enter your name.'); if (goodPassword(v, f.get('pw'), f.get('pw2'))) { location.hash = home; toast(invited ? 'Your account is ready.' : 'Your new password is saved.'); } };
      }, html: `<form class="card" novalidate><p style="margin-bottom:12px"><span class="muted">Email</span><br><b>nina.park@softsmith.example</b></p>${invited ? '<div class="field"><label for="name">Your name</label><input id="name" name="name" autocomplete="name" maxlength="80" value="Nina Park" aria-describedby="nameh"><span class="hint" id="nameh">Others see it on everything you save and decide.</span></div>' : ''}${passwordFields}${show}<button class="primary">${invited ? 'Create my account' : 'Save the new password'}</button></form>` });
    };

    /* ---- Own account ---- */
    function accountPage({ state: st }) {
      const me = find(own(st));
      return { crumbs: ['Your account'], title: 'Your account', after: accountEvents, html: `<div class="two"><section class="card"><h2>You</h2><dl class="kv"><dt>Name</dt><dd>${esc(me.name)}</dd><dt>Email</dt><dd>${esc(me.email)}</dd><dt>Company</dt><dd>${esc(me.company)}</dd></dl><h3 style="margin-top:16px">Your roles</h3><ul class="list">${me.platform ? '<li>Platform admin, in every project</li>' : ''}${companies[me.company]?.initiator === me.id ? `<li>Initiator of ${esc(me.company)}</li>` : ''}${Object.entries(me.roles).map(([c, r]) => `<li><b>${c}</b> ${ROLES[r[0]]}${r[1].length ? `, ${reviewNames(r)}` : ''}</li>`).join('')}</ul><p class="small muted" style="margin-top:8px">An admin changes your name, email or roles. <a href="#/access/roles">What each role may do</a></p></section>
        <form class="card" novalidate><h2>Change your password</h2>${passField('pw0', 'Current password', '', 'current-password')}${passwordFields}${show}<button class="primary">Save the new password</button></form></div>
        <section class="card"><h2>Where you are signed in</h2><p style="margin-bottom:12px">This browser, since today, 09:12. One other browser, since yesterday, 16:40.</p><button id="others">Sign out everywhere else</button></section>` };
    }
    function accountEvents(v) {
      showEvent(v); clear(v);
      v.querySelector('#others').onclick = e => { e.target.disabled = true; e.target.previousElementSibling.textContent = 'Only this browser, since today, 09:12.'; toast('Signed out everywhere else.'); };
      v.querySelector('form').onsubmit = e => { e.preventDefault(); const f = new FormData(e.target); if (!f.get('pw0')) return wrong(v, 'pw0', 'Enter your current password.'); if (goodPassword(v, f.get('pw'), f.get('pw2'))) { render(); toast('Your new password is saved. Other browsers are signed out.'); } };
    }

    /* ---- People ---- */
    const seen = st => all(st) ? people : level(st) === 'initiator' ? people.filter(p => p.company === find(own(st)).company) : people.filter(p => p.roles[current()]);
    function listPage({ state: st }) {
      const page = { crumbs: [sia ? 'Configuration' : 'About', 'People and roles'], title: 'People and roles', after: listEvents };
      page.html = guard(st, 'People'); if (page.html) return page;
      const init = level(st) === 'initiator', wide = all(st) || init, code = current();
      page.intro = init ? 'You are the initiator of AISMITH. Invite the people of your company and give them their roles.' : all(st) ? `Everyone with an account in ${app}.` : `Who can open this project in ${app}, and what they may do.`;
      page.actions = '<a class="btn" href="#/access/roles">What each role may do</a><a class="btn primary" href="#/access/invite">Invite a person</a>';
      const rows = st === 'Empty' ? [] : seen(st);
      page.html = `${level(st) === 'platform' ? `<div class="row" style="margin-bottom:12px"><span class="seg" role="group" aria-label="Which people"><button data-scope="project" aria-pressed="${!all(st)}">This project</button><button data-scope="all" aria-pressed="${all(st)}">Everyone</button></span></div>` : ''}
        ${rows.length ? `<div class="card"><div class="scroll"><table><thead><tr><th>Person</th><th>Company</th><th>${wide ? 'Roles' : 'Role'}</th>${wide ? '' : '<th>Reviews as</th>'}<th>Status</th><th>Last sign-in</th></tr></thead><tbody>${rows.map(p => `<tr><td><a href="#/access/${p.id}"><b>${esc(p.name)}</b></a><br><span class="muted">${esc(p.email)}</span></td><td>${esc(p.company)}</td>${wide ? `<td>${[...p.platform ? ['Platform admin'] : [], ...companies[p.company]?.initiator === p.id ? ['Initiator'] : [], ...Object.entries(p.roles).map(([c, r]) => `${c}: ${ROLES[r[0]]}`)].join('<br>') || '<span class="muted">No role</span>'}</td>` : `<td>${ROLES[p.roles[code][0]]}</td><td>${reviewNames(p.roles[code]) || '<span class="muted">–</span>'}</td>`}<td>${badge(p.status)}</td><td>${p.last || '<span class="muted">Not yet</span>'}</td></tr>`).join('')}</tbody></table></div></div>` : state({ title: 'Nobody else yet', text: 'Invite the people who work on this project or read its results.', action: '<a class="btn primary" href="#/access/invite">Invite a person</a>' })}
        ${wide || !rows.length ? '' : '<p class="small muted">Platform admins can open every project and are not listed here.</p>'}
        ${sia && (all(st) || init) ? `<section class="card"><h2>${init ? 'Your company' : 'New companies'}</h2><p class="muted small" style="margin-bottom:12px">Until a company is onboarded, its initiator can invite people with any role except platform admin. After that, the project admins do it.</p><div class="scroll"><table><thead><tr><th>Company</th><th>Initiator</th><th>Status</th><th><span class="sr">Actions</span></th></tr></thead><tbody>${Object.entries(companies).filter(([c]) => !init || c === 'AISMITH').map(([c, x]) => `<tr><td><b>${esc(c)}</b></td><td>${x.initiator ? esc(find(x.initiator).name) : '<span class="muted">Not named yet</span>'}</td><td>${x.done ? `Onboarded on ${x.done}` : 'Being onboarded'}</td><td class="act">${x.done || !x.initiator ? '' : `<button class="quiet" data-done="${esc(c)}">Finish onboarding</button>`}</td></tr>`).join('')}</tbody></table></div>${init ? '' : '<p class="small muted" style="margin-top:8px">Name or change an initiator on the page of the person.</p>'}</section>` : ''}`;
      return page;
    }
    function listEvents(v) {
      retry(v);
      v.querySelectorAll('[data-scope]').forEach(b => { b.onclick = () => { scope = b.dataset.scope; render(); document.querySelector(`[data-scope=${scope}]`).focus(); }; });
      v.querySelectorAll('[data-done]').forEach(b => { b.onclick = () => dialog({ title: `Finish onboarding ${b.dataset.done}?`, confirm: 'Finish onboarding', body: '<p>The initiator role ends. From then on, the project admins invite people. Nobody loses another role.</p>', onConfirm: () => { note(document.getElementById('mock').value, find(companies[b.dataset.done].initiator), `finished onboarding ${b.dataset.done}`, undefined, [['Initiator', 'Yes', 'No']]); Object.assign(companies[b.dataset.done], { done: today, initiator: '' }); render(); toast(`${b.dataset.done} is onboarded.`); } }); });
    }

    const roleForm = (code, r, off) => `<div class="field"><label for="role-${code}">Role in ${code}</label><select id="role-${code}" name="role-${code}" ${off}><option value="">No access</option>${Object.entries(ROLES).map(([k, n]) => `<option value="${k}" ${r?.[0] === k ? 'selected' : ''}>${n}</option>`).join('')}</select></div>
      <fieldset class="plain" ${off}><legend>Reviews as (optional)</legend><div class="ticks">${Object.entries(REVIEW).map(([k, n]) => `<label><input type="checkbox" name="rev-${code}" value="${k}" ${r?.[1].includes(k) ? 'checked' : ''}><span>${n}</span></label>`).join('')}</div></fieldset>`;
    const readRoles = (form, list) => { const f = new FormData(form); return list.map(p => [p.code, f.get(`role-${p.code}`) ? [f.get(`role-${p.code}`), f.getAll(`rev-${p.code}`)] : null]); };

    /* ---- Invite ---- */
    function invitePage({ state: st }) {
      const page = { crumbs: [sia ? 'Configuration' : 'About', ['People and roles', '#/access'], 'Invite a person'], title: 'Invite a person', intro: 'They get an email with a link to choose their password.', after: v => inviteEvents(v, st) };
      page.html = guard(st, 'The form'); if (page.html) return page;
      const list = mine(st), firms = level(st) === 'initiator' ? ['AISMITH'] : level(st) === 'platform' ? [OWN, ...new Set(projects().map(p => p.customer).filter(c => c !== OWN))] : [...new Set([OWN, list[0]?.customer].filter(Boolean))];
      page.html = `<form id="inv" novalidate><section class="card"><h2>1. Person</h2><div class="two"><div class="field"><label for="email">Email</label><input id="email" name="email" type="email" maxlength="120" aria-describedby="emailh"><span class="hint" id="emailh">It is also their name for signing in.</span></div>
        <div class="field"><label for="name">Name</label><input id="name" name="name" maxlength="80" aria-describedby="nameh"><span class="hint" id="nameh">They can correct it when they accept.</span></div>
        <div class="field"><label for="company">Company</label><select id="company" name="company" aria-describedby="companyh">${firms.map(c => `<option value="${esc(c)}">${esc(c)}${c === OWN ? ' (own company)' : ''}</option>`).join('')}</select><span class="hint" id="companyh">Only people of your own company can see tokens and cost.</span></div></div></section>
        <section class="card"><h2>2. Roles</h2>${list.map((p, i) => `${i ? '<hr>' : ''}<h3 style="margin-bottom:8px">${esc(p.name)}</h3>${roleForm(p.code, list.length === 1 ? ['member', []] : null, '')}`).join('')}<p class="fail small" id="rolesh" role="alert"></p><p class="small"><a href="#/access/roles">What each role may do</a></p></section>
        <div class="row"><button class="primary">Send invitation</button><a class="btn" href="#/access">Cancel</a></div></form>`;
      return page;
    }
    function inviteEvents(v, st) {
      retry(v); const form = v.querySelector('#inv'); if (!form) return;
      clear(v); form.addEventListener('input', () => setDirty(true));
      form.onsubmit = e => {
        e.preventDefault(); const f = new FormData(form), mail = f.get('email').trim().toLowerCase(), name = f.get('name').trim();
        if (!/^\S+@\S+\.\S+$/.test(mail)) return wrong(v, 'email', 'Enter a complete email address.');
        if (!name) return wrong(v, 'name', 'Enter the name.');
        const roles = Object.fromEntries(readRoles(form, mine(st)).filter(r => r[1]));
        if (!Object.keys(roles).length) { v.querySelector('#rolesh').textContent = 'Give at least one role.'; form.querySelector('select[id^=role]').focus(); return; }
        const known = people.find(p => p.email === mail);
        if (known && Object.keys(roles).some(c => known.roles[c])) return wrong(v, 'email', 'This person already has a role here. Change it on their page.');
        const p = known || { id: name.toLowerCase().replace(/[^a-z0-9]+/g, '-'), name, email: mail, company: f.get('company'), status: 'Invited', sent: today, until: '29 Dec 2026, 10:30', roles: {}, unsent: st === 'Email not sent' };
        if (!known) { while (find(p.id)) p.id += '-2'; people.push(p); }
        for (const [c, r] of Object.entries(roles)) note(st, p, `${known ? 'gave access to' : 'invited'} ${p.name}`, c, roleDiff(null, r));
        Object.assign(p.roles, roles); setDirty(false); location.hash = `#/access/${p.id}`; toast(known ? `${p.name} has access now.` : p.unsent ? `${p.name} is invited, but the email was not sent.` : `Invitation sent to ${mail}.`);
      };
    }

    /* ---- One person ---- */
    function personPage({ params: [id], state: st }) {
      const p = find(id), page = { crumbs: [sia ? 'Configuration' : 'About', ['People and roles', '#/access'], p?.name], title: p?.name, after: v => personEvents(v, p, st) };
      const stop = guard(st, 'The person'); if (stop) return { ...page, title: 'People and roles', crumbs: page.crumbs.slice(0, 1).concat('People and roles'), html: stop };
      if (!p || !(level(st) === 'platform' || seen(st).includes(p))) return null;
      const me = own(st) === id, top = level(st) === 'platform', list = mine(st), firm = companies[p.company];
      const off = me || p.status === 'Blocked' ? 'disabled' : '';
      page.intro = `<span class="row">${badge(p.status)}<span>${esc(p.email)}</span></span>`;
      page.html = `${p.status === 'Invited' ? `<div class="note ${p.unsent ? 'bad' : 'info'}"><div>${p.unsent ? '<b>The email could not be sent.</b> The mail server did not answer. Try again, or give the link to the person yourself.' : `<b>Invited on ${p.sent}.</b> The link works until ${p.until}.`}</div>${p.unsent ? '<button id="copy">Copy link</button>' : ''}<button id="again">Send again</button></div>` : ''}
        ${p.status === 'Blocked' ? `<div class="note bad"><div><b>This account is blocked.</b> The person cannot sign in to ${app}. Their roles are kept.</div>${top ? '<button id="unblock">Unblock</button>' : ''}</div>` : ''}
        ${me ? '<div class="note info"><div><b>This is you.</b> Another admin changes your roles.</div></div>' : ''}
        ${p.platform && !me ? '<div class="note info"><div><b>Platform admin.</b> Can open and change every project.</div></div>' : ''}
        ${p.platform ? '' : `<form id="pr" novalidate>${list.map(x => `<section class="card"><h2>${esc(x.name)}</h2>${roleForm(x.code, p.roles[x.code], off)}</section>`).join('')}${off ? '' : `<p class="fail small" id="rolesh" role="alert"></p><button class="primary" style="margin-bottom:16px">Save roles</button>`}</form>`}
        <section class="card"><h2>Account</h2><dl class="kv"><dt>Company</dt><dd>${esc(p.company)}${p.company === OWN ? ' (own company)' : ''}</dd><dt>Last sign-in</dt><dd>${p.last || 'Not yet'}</dd>${firm && !firm.done ? `<dt>Initiator</dt><dd>${firm.initiator === p.id ? `Yes, of ${esc(p.company)}` : firm.initiator ? `No. It is ${esc(find(firm.initiator).name)}` : 'Nobody yet'}</dd>` : ''}</dl>
        ${me ? '' : `<div class="row" style="margin-top:16px">${firm && !firm.done && firm.initiator !== p.id && p.status === 'Active' && level(st) !== 'initiator' ? '<button id="init">Make initiator</button>' : ''}${p.status === 'Active' ? '<button id="link">Send password link</button>' : ''}${top && p.company === OWN && p.status === 'Active' ? `<button id="plat">${p.platform ? 'Remove platform admin' : 'Make platform admin'}</button>` : ''}${top && p.status !== 'Blocked' ? '<button class="danger" id="block">Block account</button>' : ''}</div>`}</section>${history(p, st)}`;
      return page;
    }
    /* Who changed the access of this person. For admins only: an initiator does not see it */
    function history(p, st) {
      if (level(st) === 'initiator') return '';
      const top = level(st) === 'platform', list = st === 'Empty' ? [] : activity.ofPerson(p.id, top ? null : [current()]);
      return `<section class="card" id="history"><h2>History of access</h2><p class="muted small" style="margin-bottom:12px">${top ? 'All projects and the account, newest first.' : `Only changes in ${current()}, newest first. A platform admin also sees changes to the account, such as a block.`} ${sia ? 'These entries are also in <a href="#/activity">Activity</a>, for admins only.' : 'Only admins see this. It is not on the Activity page.'}</p>
        ${list.length ? `<div class="scroll" tabindex="0" role="region" aria-label="History of access"><table><thead><tr><th>Time</th><th>Who</th><th>What</th><th>Before → after</th>${top ? '<th>Project</th>' : ''}</tr></thead><tbody>${list.map(e => `<tr><td>${e.at}</td><td>${esc(e.who)}<br><span class="muted">${esc(e.role)}</span></td><td>${esc(e.text)}</td><td>${(e.diff || []).map(([f, a, b]) => `<span class="muted">${esc(f)}:</span> ${esc(a)} → ${esc(b)}`).join('<br>') || '<span class="muted">–</span>'}</td>${top ? `<td>${e.project ? esc(e.project) : '<span class="muted">Account</span>'}</td>` : ''}</tr>`).join('')}</tbody></table></div>` : '<p>Nothing recorded yet.</p>'}</section>`;
    }
    // A link is sent for the account. The entry names the project of the admin who sent it
    const sentFrom = (p, st) => level(st) === 'platform' ? undefined : mine(st).map(x => x.code).find(c => p.roles[c]);
    function personEvents(v, p, st) {
      retry(v); if (!p) return;
      const on = (id, fn) => { const b = v.querySelector('#' + id); if (b) b.onclick = fn; };
      const ask = (title, body, confirm, fn, text, danger) => dialog({ title, body: `<p>${body}</p>`, confirm, danger, onConfirm: () => { fn(); setDirty(false); render(); toast(text); } });
      on('again', () => { p.unsent = st === 'Email not sent'; Object.assign(p, { sent: today, until: '29 Dec 2026, 10:30' }); note(st, p, `sent the invitation of ${p.name} again`, sentFrom(p, st)); render(); toast(p.unsent ? 'The email was not sent.' : 'Invitation sent again. The earlier link does not work any more.'); });
      on('copy', () => toast('Link copied. It works once, for 72 hours.'));
      on('link', () => { note(st, p, `sent ${p.name} a link for a new password`, sentFrom(p, st)); render(); toast(`A link to choose a new password was sent to ${p.email}.`); });
      on('block', () => ask(`Block ${p.name}?`, `They are signed out at once and cannot sign in to ${app}. Everything they did stays, with their name.${alone(p).length ? ` ${alone(p).join(', ')} then has no active project admin. Give someone else the role.` : ''}`, 'Block account', () => { note(st, p, `blocked the account of ${p.name}`, undefined, [['Status', p.status, 'Blocked']]); p.status = 'Blocked'; }, `${p.name} is blocked.`, true));
      on('unblock', () => { p.status = p.last ? 'Active' : 'Invited'; note(st, p, `unblocked the account of ${p.name}`, undefined, [['Status', 'Blocked', p.status]]); render(); toast(`${p.name} can sign in again.`); });
      on('plat', () => ask(p.platform ? `Remove platform admin from ${p.name}?` : `Make ${p.name} a platform admin?`, p.platform ? 'They then have only their roles in projects.' : 'They can open and change every project, approve projects and block accounts.', p.platform ? 'Remove platform admin' : 'Make platform admin', () => { p.platform = !p.platform; note(st, p, p.platform ? `made ${p.name} a platform admin` : `removed platform admin from ${p.name}`, undefined, [['Platform admin', p.platform ? 'No' : 'Yes', p.platform ? 'Yes' : 'No']]); }, `The role of ${p.name} is changed.`));
      on('init', () => { const c = companies[p.company], old = find(c.initiator); ask(`Make ${p.name} the initiator of ${p.company}?`, `${old ? `${esc(old.name)} is then no longer the initiator. ` : ''}The initiator can invite people of ${esc(p.company)} with any role except platform admin.`, 'Make initiator', () => { if (old) note(st, old, `ended the initiator role of ${old.name}`, undefined, [['Initiator', 'Yes', 'No']]); c.initiator = p.id; note(st, p, `made ${p.name} the initiator of ${p.company}`, undefined, [['Initiator', 'No', 'Yes']]); }, `${p.name} is the initiator of ${p.company}.`); });
      const form = v.querySelector('#pr'); if (!form) return;
      form.addEventListener('input', () => { setDirty(true); v.querySelector('#rolesh').textContent = ''; });
      form.onsubmit = e => {
        e.preventDefault(); const list = readRoles(form, mine(st));
        for (const [c, r] of list) if (p.roles[c]?.[0] === 'admin' && r?.[0] !== 'admin' && !people.some(x => x !== p && x.status === 'Active' && x.roles[c]?.[0] === 'admin')) { v.querySelector('#rolesh').textContent = `${p.name} is the only project admin of ${c}. Name another one first.`; return; }
        const left = !p.platform && list.every(([c, r]) => !r) && Object.keys(p.roles).every(c => list.some(x => x[0] === c));
        list.forEach(([c, r]) => { const diff = roleDiff(p.roles[c], r); if (diff.length) note(st, p, r ? `changed the roles of ${p.name}` : `took away the access of ${p.name}`, c, diff); });
        list.forEach(([c, r]) => { if (r) p.roles[c] = r; else delete p.roles[c]; });
        setDirty(false); if (level(st) === 'project' && !p.roles[current()]) location.hash = '#/access'; else render();
        toast(left ? `${p.name} has no access to a project any more.` : `Roles of ${p.name} saved.`);
      };
    }

    /* ---- What each role may do ---- */
    function rolesPage({ state: st }) {
      const cell = x => x === 1 ? '<span aria-hidden="true">✓</span><span class="sr">Yes</span>' : x === 0 ? '<span class="muted">–<span class="sr">No</span></span>' : x;
      return { crumbs: [...may(st) ? [sia ? 'Configuration' : 'About', ['People and roles', '#/access']] : [['Your account', '#/account']], 'What each role may do'], title: 'What each role may do', intro: `In ${app}. The server checks every request, not only the menu.`,
        html: `<div class="card"><div class="scroll"><table><thead><tr><th>Action</th><th>Team member</th><th>Team member who reviews</th><th>Project admin</th><th>Platform admin</th></tr></thead><tbody>${RIGHTS[app].map(([n, ...c]) => `<tr><th scope="row" style="white-space:normal">${n}</th>${c.map(x => `<td>${cell(x)}</td>`).join('')}</tr>`).join('')}</tbody></table></div></div>
          <p class="small muted">Team member and project admin are given for each project. A person can review as several roles: ${Object.values(REVIEW).join(', ')}.${sia ? ' The initiator invites people of a new company until it is onboarded.' : ''}</p>` };
    }

    /* The session ended: sign in again on top of the page, so nothing typed is lost */
    function onRender(st, before) {
      const d = document.getElementById('dlg'), open = d.open && d.dataset.session;
      if (!before) wasIn = true;
      if (st !== 'Session ended' || before) { if (open) d.close(); return; }
      if (open) return;
      dialog({ title: 'Sign in again', confirm: 'Sign in', body: `<p style="margin-bottom:12px">You were signed out after a time without use. What you typed is still on this page.</p>${passField('pw', 'Password', '', 'current-password')}`, onConfirm: (f, box) => { if (!f.get('pw')) return wrong(box, 'pw', 'Enter your password.'); reset(); toast('You are signed in again.'); } });
      d.dataset.session = '1'; d.addEventListener('close', () => { delete d.dataset.session; }, { once: true });
    }

    return { people, onRender, may, account: [{ href: '#/account', label: 'Your account' }, { href: '#/sign-in', label: 'Sign out' }],
      routes: [[/^\/sign-in$/, signInPage], [/^\/forgot$/, forgotPage], [/^\/welcome$/, linkPage(true)], [/^\/reset$/, linkPage(false)], [/^\/account$/, accountPage], [/^\/access$/, listPage], [/^\/access\/roles$/, rolesPage], [/^\/access\/invite$/, invitePage], [/^\/access\/([a-z0-9-]+)$/, personPage]] };
  };
})();
