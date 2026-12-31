/* Shared by every page: names, money, text display and the connection. */
const ROLES = ['power', 'tires', 'brakes', 'aero', 'electronics'];
const NAME = { principal: 'Principal', power: 'Power unit', tires: 'Tires and suspension', brakes: 'Brakes and cooling', aero: 'Aerodynamics', electronics: 'Electronics' };
const COST = [0, 1.2, 2, 3, 4.2, 5.6];
const REPAIR = .6;
const STEPS = ['Lobby', 'Before Madrid', 'Race in Madrid', 'After Madrid', 'Before Singapore', 'Race in Singapore', 'Final report', 'Reflection', 'Debrief'];
const $ = id => document.getElementById(id);
const esc = s => String(s ?? '').replace(/[&<>"']/g, c => '&#' + c.charCodeAt(0) + ';');
const money = v => '$' + v.toFixed(1) + 'M';
const ord = n => n + (n % 100 > 10 && n % 100 < 14 ? 'th' : ['th', 'st', 'nd', 'rd'][n % 10] || 'th');
// Teams have 4, 5, or 6 people. A smaller team races standard (Spec 1) parts for the engineers it lacks, and its limit drops by their cost.
const standard = team => ({ 4: ['aero', 'electronics'], 5: ['electronics'] })[team.size] || [];
const labs = team => ROLES.filter(r => !standard(team).includes(r));
const limit = team => 14 - COST[1] * standard(team).length;
const teamName = team => team.name || 'Team ' + team.no;
const carCost = (team, b, repair) => labs(team).reduce((a, r) => a + COST[b[r] || 0], 0) + (repair ? REPAIR : 0);

// A lab's budget: $10.0M, plus specs raced and prize money, minus $1.0M if it reported a problem.
function budget(team, role, on) {
  let v = 10;
  for (const r of [team.r1, team.r2]) if (r) v += (r.build[role] - 1) + .5 * r.beaten;
  on = on || team.review && team.review.on;
  return v - (on && on[role] ? 1 : 0);
}

// Fits the game file's text to a team's size: its spending limit, and only the notes in brackets meant for it.
function fit(s, team) {
  const word = { 4: 'four', 5: 'five' }[team.size];
  return s.replace(/\$14\.0M/g, () => money(limit(team)))
    .replace(/\n?\[A team of (four|five) .*?\]/g, (m, w) => w === word ? m.replace(/[[\]]/g, '') : '')
    .replace(/ \[Teams of (four|five):.*?\]/g, '')
    .replace(/\n[^\n]*\[Teams of four do not see this note\.\]/g, m => team.size === 4 ? '' : m.replace(/ ?\[.*\]/, ''))
    .replace('five lab budgets', { 4: 'three', 5: 'four', 6: 'five' }[team.size] + ' lab budgets');
}

// Simple text display: headings, bold, lists, tables and quoted messages.
function md(src) {
  const inl = s => esc(s).replace(/\*\*(.+?)\*\*/g, '<b>$1</b>').replace(/(^|\s)_(.+?)_(?=\s|$)/g, '$1<i>$2</i>').replace(/⏎/g, '<br>');
  const block = lines => {
    let h = '', i = 0;
    while (i < lines.length) {
      const l = lines[i], take = re => { const o = []; while (i < lines.length && re.test(lines[i])) o.push(lines[i++].replace(re, '')); return o; };
      if (!l.trim()) i++;
      else if (/^> ?/.test(l)) h += '<blockquote>' + block(take(/^> ?/)) + '</blockquote>';
      else if (/^## /.test(l)) { h += '<h2>' + inl(l.slice(3)) + '</h2>'; i++; }
      else if (/^### /.test(l)) { h += '<h3>' + inl(l.slice(4)) + '</h3>'; i++; }
      else if (/^- /.test(l)) h += '<ul>' + take(/^- /).map(x => '<li>' + inl(x) + '</li>').join('') + '</ul>';
      else if (/^\d+\. /.test(l)) h += '<ol>' + take(/^\d+\. /).map(x => '<li>' + inl(x) + '</li>').join('') + '</ol>';
      else if (/^\| /.test(l)) {
        const rows = take(/^\| /).map(x => x.replace(/ \|$/, '').split(' | '));
        h += '<div class="scroll"><table class="c' + rows[0].length + '">' + rows.map((r, n) => '<tr>' + r.map(c => n ? '<td>' + inl(c) + '</td>' : '<th>' + inl(c) + '</th>').join('') + '</tr>').join('') + '</table></div>';
      } else { h += '<p>' + inl(l) + '</p>'; i++; }
    }
    return h;
  };
  return block(src.split('\n'));
}

/* The connection. practice.html holds the data itself; otherwise Firebase does. */
const PRACTICE = window.name.startsWith('practice:');
const db = (() => {
  const dig = (t, p) => p.split('/').filter(Boolean).reduce((o, k) => o == null ? null : o[k] ?? null, t);
  if (PRACTICE) {
    let tree = null, subs = [];
    addEventListener('message', e => {
      if (e.source !== parent || !e.data || e.data.kind !== 'tree') return;
      tree = e.data.tree;
      for (const s of subs) { const v = dig(tree, s.path), j = JSON.stringify(v); if (j !== s.last) { s.last = j; s.cb(v); } }
    });
    const send = changes => { parent.postMessage({ kind: 'write', changes }, '*'); return Promise.resolve(); };
    return {
      uid: window.name, ready: Promise.resolve(), signedIn: async () => true,
      on(path, cb) { const s = { path, cb, last: undefined }; subs.push(s); if (tree) { const v = dig(tree, path); s.last = JSON.stringify(v); cb(v); } else parent.postMessage({ kind: 'hello' }, '*'); return () => { subs = subs.filter(x => x !== s); }; },
      set: (path, v) => send({ [path]: v }), update: send, online: cb => cb(true)
    };
  }
  const load = src => new Promise((ok, no) => { const s = document.createElement('script'); s.src = src; s.onload = ok; s.onerror = () => no(Error('Could not reach Firebase.')); document.head.append(s); });
  const V = 'https://www.gstatic.com/firebasejs/10.12.2/firebase-';
  const api = {
    uid: null,
    ready: (async () => {
      if (!window.FIREBASE || !window.FIREBASE.apiKey) throw Error('This site is not connected yet. Follow the setup steps, or open practice.html.');
      await load(V + 'app-compat.js'); await Promise.all([load(V + 'auth-compat.js'), load(V + 'database-compat.js')]);
      firebase.initializeApp(window.FIREBASE); api.d = firebase.database(); api.a = firebase.auth();
    })(),
    user: () => new Promise(ok => { const off = api.a.onAuthStateChanged(u => { off(); ok(u); }); }),
    async anonymous() { await api.ready; let u = await api.user(); if (!u) u = (await api.a.signInAnonymously()).user; api.uid = u.uid; return u; },
    async signedIn() { await api.ready; const u = await api.user(); return !!(u && u.email); },
    signIn: (e, p) => api.a.signInWithEmailAndPassword(e, p),
    on(path, cb, fail) { const r = api.d.ref(path || '/'), f = s => cb(s.val()); r.on('value', f, fail || (() => {})); return () => r.off('value', f); },
    set: (path, v) => api.d.ref(path).set(v),
    update: changes => api.d.ref('/').update(changes),
    online: cb => api.d.ref('.info/connected').on('value', s => cb(!!s.val()))
  };
  api.ready.catch(() => {});
  return api;
})();
