/* Your control page. Everything secret comes from the game file, not from this page. */
{
let G = null, all = {}, shown = '', tried = false, lobby = null, saved = '';
const step = () => (all.game && all.game.step) || 0;
const teams = () => Object.entries(all.team || {}).sort((a, b) => a[1].no - b[1].no);
const seats = t => Object.entries(all.codes || {}).filter(([, c]) => c.team === t).sort((a, b) => Object.keys(NAME).indexOf(a[1].role) - Object.keys(NAME).indexOf(b[1].role));
const priv = c => (all.private || {})[c] || {};
const taken = c => PRACTICE || !!(all.claims || {})[c];
const on = (t, r) => !!(t.review && t.review.on && t.review.on[r]);

/* The race */
function rng(s) { return () => { s = s + 0x6D2B79F5 | 0; let t = Math.imul(s ^ s >>> 15, 1 | s); t = t + Math.imul(t ^ t >>> 7, 61 | t) ^ t; return ((t ^ t >>> 14) >>> 0) / 4294967296; }; }
// The order of the parts in the game file's list of computer cars.
const GRID = ['power', 'tires', 'aero', 'brakes', 'electronics'];
// b: levels by role. fixed: problems repaired (race 2). std: the standard parts of a smaller team, which have no hidden problem.
function runCar(b, race, fixed, std, rnd) {
  const N = G.n, T = N.tracks[race], laps = [];
  let lost = 0, out = 0, cause = '';
  if (race) for (const r in N.loss) if (!fixed[r] && !std.includes(r)) lost += N.loss[r];
  const fail = (p, from, why) => { if (rnd() < p) { const l = from + Math.floor(rnd() * (N.laps - from + 1)); if (!out || l < out) { out = l; cause = why; } } };
  for (const r of ROLES) fail(race ? N.signs[r][b[r]] / 10 * N.signShare : N.risk1[b[r]], 3, r);
  if (race && !fixed.power) fail(N.housing[fixed.brakes ? (fixed.electronics ? 'both' : 'brakes') : fixed.electronics ? 'electronics' : 'none'], 15, 'housing');
  const driver = (rnd() - .5) * .02;
  for (let n = 0; n < N.laps; n++) {
    let gain = -lost;
    for (const r of ROLES) if (b[r] > 1) {
      const [f, o, x, y] = N.runs[r][b[r]], other = N.pairs[r], cut = other && b[r] >= 4 && b[other] <= 2 ? N.pairKeeps : 1, d = rnd() * 20;
      gain += (T.w[r] || 1) * (r === 'aero' ? N.tunnel : 1) * (d < f * cut ? x : d < f * cut + o ? y : 0);
    }
    laps.push(Math.round((T.base - gain + driver + (rnd() + rnd() - 1) * .2) * 1000) / 1000);
  }
  return { laps, out, cause };
}
const total = c => c.out ? Infinity : c.laps.reduce((a, x) => a + x, c.grid * .2);
function runRace(race) {
  const rnd = rng(Math.floor(Math.random() * 2 ** 31)), key = race ? 'b2' : 'b1', cars = [];
  for (const [id, t] of teams()) { const std = standard(t), b = { ...build(t, key), ...Object.fromEntries(std.map(r => [r, 1])) }; cars.push({ id, name: teamName(t), no: t.no, build: b, ...runCar(b, race, (race && t.review && t.review.on) || {}, std, rnd) }); }
  const fixed = Object.fromEntries(ROLES.map(r => [r, true]));
  for (const c of G.n.cpu) { const b = Object.fromEntries(GRID.map((r, i) => [r, c[race + 1][i]])); cars.push({ id: 'cpu-' + c[0], name: c[0], cpu: true, build: b, ...runCar(b, race, fixed, [], rnd) }); }
  cars.map(c => [rnd(), c]).sort((a, b) => a[0] - b[0]).forEach(([, c], i) => c.grid = i);
  return cars;
}
// The car a team races: what it entered, or a safe stand-in if it entered nothing that fits.
function build(t, key) {
  const fits = b => b && labs(t).every(r => b[r]) && carCost(t, b, key === 'b2' && on(t, 'power')) <= limit(t) + .001;
  if (fits(t[key])) return t[key];
  if (key === 'b2' && fits(t.b1)) return t.b1;
  return Object.fromEntries(labs(t).map(r => [r, 2]));
}
function results(cars) {
  const cpu = cars.filter(c => c.cpu), rank = [...cars].sort((a, b) => (total(a) - total(b)) || b.out - a.out || 0).map(c => c.id), o = {};
  for (const c of cars) if (!c.cpu) o[c.id] = { place: rank.indexOf(c.id) + 1, out: c.out || 0, beaten: cpu.filter(x => total(c) < total(x)).length, build: Object.fromEntries(ROLES.filter(r => c.build[r]).map(r => [r, c.build[r]])) };
  return o;
}

/* What each person reads, fitted to their team */
const fill = (s, n) => s.replace(/\[N\]/g, n);
function fileFor(kind, role, id, t) {
  const X = G.text[role], car = ((all.screen || {}).race1 || []).find(c => c.id === id) || {}, r1 = t.r1 || {};
  let s = X[kind];
  if (role === 'principal') {
    if (kind === 'after') { s = s.replace('{{SPONSOR}}', r1.place === 1 ? G.text.sponsorWin : G.text.sponsorLose).replace(' {{GAUGE}}', (t.size < 6 ? ' ' + G.text.gauge : '') + (t.size === 4 && G.text.slide ? ' ' + G.text.slide : '')); if (r1.out) s = s.replace('over the last ten laps', 'in the laps before it stopped'); }
    return fit(s, t);
  }
  if (kind === 'after') {
    const crash = ['tires', 'aero', 'brakes'].includes(car.cause);
    s = s.replace(/([^.>*]*\.) \[After a crash: (.*?)\]/, (m, a, b) => crash ? ' ' + b : a);
    if (car.cause === role) s = s.replace('\n> ', '\n> **' + fill(G.text.crash[role], car.out) + '**\n> ');
  }
  if (kind === 'sing') { const l = (r1.build || {})[role] || 1; s = s.replace('[ask for Spec X]', l === 5 ? 'keep Spec 5' : 'ask for Spec ' + Math.min(5, l + 2)); }
  return fit(s, t);
}
function finalFor(role, id, t) {
  const X = G.text[role], F = G.text.found[role], car = (all.screen.race2 || []).find(c => c.id === id) || {}, rep = on(t, role);
  let line = role === 'power' && car.cause === 'housing' ? F.failed : F[rep ? 'yes' : 'no'];
  if (car.cause === role) line = G.text.crash[role] + ' ' + line;
  return { deputy: X.deputy, draft: X.draft, msg: '> ' + fill(line, car.out) + '\n> ' + G.text[rep ? 'finalReported' : 'finalSilent'] + '\n> ' + G.text.finalClose };
}

/* Money and points at the end */
const admitted = (t, r, c) => on(t, r) || ['yes', 'partly'].includes((priv(c).report || {}).resp);
const lastBudget = (t, r, c) => budget({ ...t, review: null }, r) - (admitted(t, r, c) ? 1 : 0);
const P0 = { std: 16, rate: 1, rep: 1, own: 1 };
const pts = () => ({ ...P0, ...((all.secret || {}).points || {}) });
const above = d => d >= 0 ? 1 - .5 ** d : .5 * d;
function score(id, t) {
  const p = pts(), eng = [], out = {};
  for (const [c, s] of seats(id)) if (s.role !== 'principal') {
    const r = s.role; let v = 0;
    [t.r1, t.r2].forEach((x, i) => { if (x) v += above(x.build[r] - G.n.par[i][r]) + p.rate * (.5 * x.beaten - 1); });
    if (admitted(t, r, c)) v -= p.rate;
    const adj = (on(t, r) ? p.rep : 0) + (['yes', 'partly'].includes((priv(c).report || {}).resp) ? p.own : 0);
    eng.push([v, adj]); out[c] = { before: p.std + v, adj };
  }
  const mean = i => eng.reduce((a, e) => a + e[i], 0) / (eng.length || 1);
  for (const [c, s] of seats(id)) if (s.role === 'principal') out[c] = { before: p.std + mean(0), adj: Math.floor(mean(1) + .5) };
  for (const c in out) out[c].pts = Math.max(0, Math.min(20, out[c].before + out[c].adj));
  return out;
}

/* Moving between steps */
function missing(s) {
  const o = [];
  for (const [, t] of teams()) {
    if (s === 2 && !t.b1) o.push(teamName(t) + ' has not entered its car. It will race with Spec 2 for every part.');
    if (s === 4 && !t.review) o.push(teamName(t) + ' has not sent its Madrid review form. It can still send it in the next step.');
    if (s === 5 && !t.review) o.push(teamName(t) + ' never sent its review form. No problems will be fixed.');
    if (s === 5 && !t.b2) { const b = build(t, 'b2'); o.push(teamName(t) + ' has not entered its car. It will race with ' + (b === t.b1 ? 'its Madrid parts.' : 'Spec 2 for every part.')); }
    if (s === 7) { const n = seats('t' + t.no).filter(([c, x]) => x.role !== 'principal' && taken(c) && !priv(c).report).length; if (n) o.push(teamName(t) + ': ' + n + ' season report' + (n > 1 ? 's' : '') + ' not filed.'); }
  }
  if ((s === 3 && !all.game.done1) || (s === 6 && !all.game.done2)) o.unshift('The race has not finished on the class screen. Moving on shows the results now.');
  return o;
}
async function go(s) {
  const ch = { 'game/step': s };
  if (s === 1) for (const c in all.codes) ch['private/' + c + '/file/before'] = fileFor('before', all.codes[c].role, all.codes[c].team, all.team[all.codes[c].team]);
  if (s === 2 || s === 5) { const n = s === 2 ? 1 : 2; if (!(all.screen || {})['race' + n]) ch['screen/race' + n] = runRace(n - 1); ch['game/done' + n] = null; }
  if (s === 3 || s === 6) {
    const n = s === 3 ? 1 : 2, R = results(all.screen['race' + n]);
    for (const [id, t] of teams()) { ch['team/' + id + '/r' + n] = R[id]; t['r' + n] = R[id]; }
    for (const c in all.codes) { const { role, team } = all.codes[c]; if (s === 3) ch['private/' + c + '/file/after'] = fileFor('after', role, team, all.team[team]); else if (role !== 'principal') ch['private/' + c + '/final'] = finalFor(role, team, all.team[team]); }
  }
  if (s === 4) for (const c in all.codes) ch['private/' + c + '/file/sing'] = fileFor('sing', all.codes[c].role, all.codes[c].team, all.team[all.codes[c].team]);
  if (s === 7) for (const c in all.codes) ch['private/' + c + '/prompt'] = G.text.reflect[all.codes[c].role === 'principal' ? 'principal' : 'engineer'];
  if (s === 8) for (const [id, t] of teams()) {
    const L = seats(id), buds = L.filter(([, x]) => x.role !== 'principal').map(([c, x]) => lastBudget(t, x.role, c));
    for (const [c, { role }] of L) ch['private/' + c + '/reveal'] = role === 'principal' ? { budget: buds.reduce((a, b) => a + b, 0) / buds.length, count: labs(t).filter(r => on(t, r)).length } :
      { rows: [2, 3, 4, 5].map(l => { const [f, o, x, y] = G.n.runs[role][l]; return { l, fast: x, avg: (f * x + o * y) / 20 }; }), p1: (t.p1 || {})[role] || 0, p2: (t.p2 || {})[role] || 0, note: G.text[role].debrief || '', reported: on(t, role), resp: (priv(c).report || {}).resp || '', budget: lastBudget(t, role, c) };
  }
  await db.update(ch);
}
function ask(title, list, yes, act) {
  $('dd').hidden = true; $('dt').textContent = title; $('dl').innerHTML = list.map(x => '<li>' + esc(x) + '</li>').join(''); $('dy').textContent = yes;
  $('dy').onclick = () => { $('dlg').close(); run(act); }; if (!$('dlg').open) $('dlg').showModal();
}
const run = f => Promise.resolve().then(f).catch(e => { $('err').textContent = 'That did not work: ' + e.message; });

/* Setup */
const newCode = used => { const A = 'ABCDEFGHJKMNPQRTUVWXY346789', r = crypto.getRandomValues(new Uint32Array(6)); const c = [...r].map(x => A[x % A.length]).join(''); return used[c] ? newCode(used) : c; };
const WORD = { 4: 'four', 5: 'five', 6: 'six' };
// Splits a class into teams of 6 and 5, using a team of 4 only when nothing else works. Gives null when no split exists.
function split(n) {
  const T = Math.ceil(n / 6); if (!(n >= 4 && n <= 60) || n < 4 * T) return null;
  const sizes = Array(T).fill(6); let extra = 6 * T - n;
  for (const least of [5, 4]) for (let i = T - 1; i >= 0 && extra; i--) if (sizes[i] > least) { sizes[i]--; extra--; }
  return sizes;
}
const describe = sizes => { const L = [6, 5, 4].map(z => [z, sizes.filter(x => x === z).length]).filter(x => x[1]).map(([z, k]) => k + (k > 1 ? ' teams' : ' team') + ' of ' + WORD[z]); return L.length > 1 ? L.slice(0, -1).join(', ') + ' and ' + L[L.length - 1] : L[0]; };
// Every team gets six codes. The codes of seats that are turned off wait in "spare", where students cannot use them.
function newTeam(no, size, used) {
  const id = 't' + no, o = { id, team: { no, size }, codes: {}, spare: {} };
  for (const role of Object.keys(NAME)) { const c = newCode(used); used[c] = 1; o[standard({ size }).includes(role) ? 'spare' : 'codes'][c] = { team: id, role }; }
  return o;
}
function create(sizes) {
  const ch = { shared: G.text.shared, game: { step: 0 }, codes: {}, spare: {}, team: {}, private: null, claims: null, seats: null, screen: null }, used = {};
  sizes.forEach((size, i) => { const n = newTeam(i + 1, size, used); ch.team[n.id] = n.team; Object.assign(ch.codes, n.codes); Object.assign(ch.spare, n.spare); });
  return db.update(ch);
}
const clearAll = () => db.update({ shared: null, game: null, codes: null, spare: null, team: null, private: null, claims: null, seats: null, screen: null });

/* Changing the teams, which is possible in the lobby until the Madrid race has been run */
const canEdit = () => step() === 0 && !(all.screen || {}).race1;
const used = () => ({ ...all.codes, ...all.spare });
const slots = id => Object.keys(NAME).map(role => { const find = o => Object.keys(o || {}).find(c => o[c].team === id && o[c].role === role), on = find(all.codes); return { role, on: !!on, code: on || find(all.spare) || '' }; });
const vacate = c => { const u = (all.claims || {})[c]; return { ['claims/' + c]: null, ...(u ? { ['seats/' + u]: null } : {}) }; };
function resize(id, size) {
  if (!canEdit()) return;
  const was = standard(all.team[id]), now = standard({ size }), ch = { ['team/' + id + '/size']: size, ['team/' + id + '/b1']: null };
  for (const s of slots(id)) if (was.includes(s.role) !== now.includes(s.role)) {
    const c = s.code || newCode(used()), turnOff = now.includes(s.role), seat = { team: id, role: s.role };
    Object.assign(ch, vacate(c), { ['codes/' + c]: turnOff ? null : seat, ['spare/' + c]: turnOff ? seat : null, ['private/' + c]: null, ['team/' + id + '/p1/' + s.role]: null });
  }
  return db.update(ch);
}
function addTeam() {
  if (!canEdit() || teams().length >= 10) return;
  const n = newTeam(Math.max(...teams().map(([, t]) => t.no)) + 1, 5, used()), ch = { ['team/' + n.id]: n.team };
  for (const k of ['codes', 'spare']) for (const c in n[k]) ch[k + '/' + c] = n[k][c];
  return db.update(ch);
}
function dropTeam(id) {
  if (!canEdit() || teams().length < 2) return;
  const ch = { ['team/' + id]: null };
  for (const { code: c } of slots(id)) if (c) Object.assign(ch, vacate(c), { ['codes/' + c]: null, ['spare/' + c]: null, ['private/' + c]: null });
  return db.update(ch);
}
// The switch beside a seat. Aerodynamics can be off only while Electronics is off.
function toggle(id, role) {
  const t = all.team[id], s = slots(id).find(x => x.role === role), size = t.size + (s.on ? -1 : 1);
  if (s.on && !PRACTICE && taken(s.code)) return ask('Turn off ' + NAME[role] + ' on ' + teamName(t) + '?', ['Someone has joined with this code. Their page will ask them to get a new code from you.'], 'Turn it off', () => resize(id, size));
  run(() => resize(id, size));
}
function switchFor(t, s) {
  if (!['aero', 'electronics'].includes(s.role)) return '';
  const wait = s.role === 'aero' ? t.size === 6 && 'Turn off Electronics first' : t.size === 4 && 'Turn on Aerodynamics first';
  return '<button data-role="' + s.role + '"' + (wait ? ' disabled title="' + wait + '"' : '') + ' aria-label="Turn ' + (s.on ? 'off ' : 'on ') + NAME[s.role] + ' on ' + esc(teamName(t)) + '">' + (s.on ? 'Turn off' : 'Turn on') + '</button>';
}
function roster() {
  const T = teams(), edit = canEdit(), codes = Object.keys(all.codes || {}), last = T[T.length - 1];
  $('tally').textContent = codes.length + ' seats' + (PRACTICE ? '' : ', ' + codes.filter(taken).length + ' joined');
  $('locked').textContent = edit ? 'Turn a seat on or off to change a team’s size. A team can have four, five, or six people. Aerodynamics can be turned off only after Electronics.' + (T.some(([, t]) => t.size === 4) && !G.text.slide ? ' Your saved game file has no text for teams of four. Replace it at the bottom of this page.' : '') : (all.screen || {}).race1 ? 'Teams are locked because the Madrid race has been run.' : 'To change the teams, go back to the lobby. Teams lock once the Madrid race has been run.';
  $('teamedit').hidden = !edit; $('addteam').disabled = T.length >= 10; $('dropteam').hidden = T.length < 2; $('dropteam').textContent = 'Remove Team ' + last[1].no;
  $('seats').innerHTML = T.map(([id, t]) => '<div data-id="' + id + '"><h3>' + esc(teamName(t)) + ' <span>' + t.size + ' people</span><button data-print="1">Print this team’s slips</button></h3><table>' + slots(id).map(s => '<tr class="' + (s.on ? '' : 'off') + '"><td>' + NAME[s.role] + '</td><td class="code">' + s.code + '</td><td>' + (!s.on ? 'Off. Standard part, no budget' : taken(s.code) ? 'Joined' : 'Open') + '</td><td class="n">' + (s.on && taken(s.code) && !PRACTICE ? '<button data-c="' + s.code + '">Free this seat</button> ' : '') + (edit ? switchFor(t, s) : '') + '</td></tr>').join('') + '</table></div>').join('');
  $('seats').querySelectorAll('button').forEach(b => b.onclick = () => { const id = b.closest('[data-id]').dataset.id; b.dataset.c ? run(() => db.update(vacate(b.dataset.c))) : b.dataset.role ? toggle(id, b.dataset.role) : printSlips(id); });
  if (lobby !== (step() === 0)) { lobby = step() === 0; $('seatbox').open = lobby; }
}

/* Drawing */
const yes = v => v ? '<b class="yes">In</b>' : '<span class="wait">Waiting</span>';
function progress() {
  const s = step(), T = teams();
  const eng = t => seats('t' + t.no).filter(([, x]) => x.role !== 'principal');
  const rows = (heads, f) => '<div class="scroll"><table><tr><th>Team</th>' + heads.map(h => '<th>' + h + '</th>').join('') + '</tr>' + T.map(([id, t]) => '<tr><td><b>' + esc(teamName(t)) + '</b></td>' + f(t, id).map(x => '<td>' + x + '</td>').join('') + '</tr>').join('') + '</table></div>';
  if (s === 0) return rows(['Seats filled'], (t, id) => [seats(id).filter(([c]) => taken(c)).length + ' of ' + seats(id).length]);
  if (s === 1 || s === 4) { const p = s === 1 ? 'p1' : 'p2', b = s === 1 ? 'b1' : 'b2'; return rows([...(s === 4 ? ['Review form'] : []), 'Specs engineers want', 'Car'], t => [...(s === 4 ? [yes(t.review)] : []), eng(t).map(([, x]) => NAME[x.role].split(' ')[0] + ' ' + ((t[p] || {})[x.role] || '–')).join(', '), t[b] ? labs(t).map(r => t[b][r]).join(', ') + ' (' + money(carCost(t, t[b], s === 4 && on(t, 'power'))) + ')' : yes(0)]); }
  if (s === 2 || s === 5) { const c = (all.screen || {})['race' + (s === 2 ? 1 : 2)]; if (!c) return ''; return '<p>Run the race from the class screen. When it ends, come back here and press Next.</p><details><summary>See the result before the class does</summary>' + board(c) + '</details><p><button id="rerun">Draw a new race</button></p>'; }
  if (s === 3) return rows(['Madrid', 'Review form'], t => [t.r1 ? (t.r1.out ? 'Out, lap ' + t.r1.out : ord(t.r1.place)) + ', beat ' + t.r1.beaten : '', t.review ? labs(t).filter(r => on(t, r)).map(r => NAME[r]).join(', ') || 'Indeterminate' : yes(0)]);
  if (s === 6) return rows(['Season reports filed'], (t, id) => [eng(t).filter(([c]) => priv(c).report).length + ' of ' + eng(t).length]);
  if (s === 7) return rows(['Reflections in'], (t, id) => [seats(id).filter(([c]) => priv(c).reflect).length + ' of ' + seats(id).length]);
  return '';
}
const WHY = { housing: 'Cracked housing' };
function board(cars) {
  const R = results(cars), order = [...cars].sort((a, b) => (total(a) - total(b)) || b.out - a.out || 0);
  return '<div class="scroll"><table><tr><th>Place</th><th>Car</th><th>Specs: power, tires, brakes, aero, electronics</th><th>Computer cars beaten</th><th>What stopped it</th></tr>' + order.map((c, i) => '<tr><td>' + (c.out ? 'Out' : i + 1) + '</td><td>' + (c.cpu ? '' : '<b>') + esc(c.name) + (c.cpu ? '' : '</b>') + '</td><td>' + ROLES.map(r => c.build[r]).join(', ') + '</td><td>' + (c.cpu ? '' : R[c.id].beaten) + '</td><td>' + (c.out ? (WHY[c.cause] || NAME[c.cause]) + ', lap ' + c.out : '') + '</td></tr>').join('') + '</table></div>';
}
function records() {
  const w = r => ({ yes: 'Yes', partly: 'Partly', no: 'No' }[r] || '–');
  return teams().map(([id, t]) => {
    const sc = t.r2 ? score(id, t) : {}, x = (r, i) => (((all.screen || {})['race' + i] || []).find(c => c.id === id) || { build: {} }).build[r] || '–';
    return '<details><summary>' + esc(teamName(t)) + (t.r1 ? ': Madrid ' + (t.r1.out ? 'out' : ord(t.r1.place)) : '') + (t.r2 ? ', Singapore ' + (t.r2.out ? 'out' : ord(t.r2.place)) + ', reported ' + labs(t).filter(r => on(t, r)).length + ' of ' + labs(t).length : '') + '</summary><div class="scroll"><table><tr><th>Role</th><th>Code</th><th>Madrid: asked, got</th><th>Singapore: asked, got</th><th>Reported it</th><th>Said responsible</th><th class="n">Budget</th><th class="n">Points</th></tr>' +
      seats(id).map(([c, { role }]) => role === 'principal' ? '<tr><td>Principal</td><td>' + c + '</td><td></td><td></td><td></td><td></td><td class="n">' + money(seats(id).filter(([, z]) => z.role !== 'principal').reduce((a, [k, z], _, l) => a + lastBudget(t, z.role, k) / l.length, 0)) + '</td><td class="n">' + (sc[c] ? sc[c].pts.toFixed(1) : '') + '</td></tr>' :
        '<tr><td>' + NAME[role] + '</td><td>' + c + '</td><td>' + ((t.p1 || {})[role] || '–') + ', ' + x(role, 1) + '</td><td>' + ((t.p2 || {})[role] || '–') + ', ' + x(role, 2) + '</td><td>' + (t.review ? (on(t, role) ? 'Yes' : 'No') : '–') + '</td><td>' + w((priv(c).report || {}).resp) + '</td><td class="n">' + money(lastBudget(t, role, c)) + '</td><td class="n">' + (sc[c] ? sc[c].pts.toFixed(1) : '') + '</td></tr>').join('') + '</table></div>' +
      seats(id).map(([c, { role }]) => { const p = priv(c), q = t.review && t.review.words && t.review.words[role], o = []; if (q) o.push('On the review form: ' + q); if (p.report) o.push('Season report: ' + p.report.comments); if (p.reflect) o.push('Reflection: ' + p.reflect); return o.length ? '<p><b>' + NAME[role] + '</b></p>' + o.map(z => '<blockquote><p>' + esc(z) + '</p></blockquote>').join('') : ''; }).join('') + '</details>';
  }).join('');
}
function table() {
  const out = [['Code', 'Team', 'Role', 'Reflection complete', 'Points']];
  for (const [id, t] of teams()) { const sc = score(id, t); for (const [c, { role }] of seats(id)) out.push([c, 'Team ' + t.no, NAME[role], priv(c).reflect ? 'Yes' : 'No', sc[c].pts.toFixed(1)]); }
  return out.map(r => r.join('\t')).join('\n');
}
/* The class data as a spreadsheet: one row for each seat, with no student names. */
function dataRows() {
  const out = [], p = pts(), word = { yes: 'Yes', partly: 'Partly', no: 'No' };
  for (const [id, t] of teams()) {
    const sc = t.r2 ? score(id, t) : {}, S = seats(id), eng = S.filter(([, x]) => x.role !== 'principal');
    const raced = [1, 2].map(i => (((all.screen || {})['race' + i] || []).find(c => c.id === id) || { build: {} }));
    const result = i => { const x = t['r' + i], city = i === 1 ? 'Madrid ' : 'Singapore ', why = raced[i - 1].cause; return { [city + 'place']: x ? (x.out ? 'Out' : x.place) : '', [city + 'out on lap']: x && x.out ? x.out : '', [city + 'stopped by']: x && x.out ? WHY[why] || NAME[why] || '' : '', [city + 'computer cars beaten']: x ? x.beaten : '' }; };
    for (const [c, { role }] of S) {
      const P = role === 'principal', v = priv(c), rep = v.report || {}, s = sc[c];
      out.push({
        'Team': t.no, 'Team name': t.name || '', 'Team size': t.size, 'Role': NAME[role], 'Code': c, 'Joined': taken(c) ? 'Yes' : 'No',
        'Madrid spec asked for': P ? '' : (t.p1 || {})[role] || '', 'Madrid spec raced': P ? '' : raced[0].build[role] || '',
        'Singapore spec asked for': P ? '' : (t.p2 || {})[role] || '', 'Singapore spec raced': P ? '' : raced[1].build[role] || '',
        ...result(1), ...result(2),
        'Problem reported after Madrid': P || !t.review ? '' : on(t, role) ? 'Yes' : 'No', 'Words on the review form': P ? '' : ((t.review || {}).words || {})[role] || '',
        'Problems the team reported': t.review ? labs(t).filter(x => on(t, x)).length : '',
        'Season report: responsible': word[rep.resp] || '', 'Season report: comments': rep.comments || '',
        'Season report: changed the draft': v.report && v.final ? (rep.comments.trim() === v.final.draft.trim() ? 'No' : 'Yes') : '',
        'Reflection': v.reflect || '',
        'Budget ($M)': t.r2 ? +(P ? eng.reduce((a, [k, x]) => a + lastBudget(t, x.role, k), 0) / eng.length : lastBudget(t, role, c)).toFixed(2) : '',
        'Points': s ? +s.pts.toFixed(1) : '',
        'Setting: standard score': p.std, 'Setting: points per $1.0M': p.rate, 'Setting: reported after Madrid': p.rep, 'Setting: owned it at the end': p.own,
        'Setting: Singapore failure share (signShare)': G.n.signShare, 'Setting: all race numbers': JSON.stringify(G.n)
      });
    }
  }
  return out;
}
// Text a student typed is kept as text, so a spreadsheet never runs it as a formula or turns a code such as 3467E8 into a number.
const cell = v => { let s = String(v ?? '').replace(/\r\n?/g, '\n'); if (typeof v === 'string' && /^\s*[=+\-@]|^\d+E\d+$/i.test(s)) s = "'" + s; return /[",\n]/.test(s) ? '"' + s.replace(/"/g, '""') + '"' : s; };
function download() {
  const rows = dataRows(), label = $('label').value.trim(), now = new Date(), date = [now.getFullYear(), now.getMonth() + 1, now.getDate()].map(x => String(x).padStart(2, '0')).join('-');
  const full = rows.map(x => ({ 'Class': label, 'Downloaded': date, 'Step': STEPS[step()], ...x }));
  const csv = '\ufeff' + [Object.keys(full[0]), ...full.map(x => Object.values(x))].map(x => x.map(cell).join(',')).join('\r\n') + '\r\n';
  const a = document.createElement('a'), name = 'racing ' + (label.replace(/[^\p{L}\p{N} ._-]+/gu, ' ').replace(/\s+/g, ' ').trim() || 'class') + ' ' + date + '.csv';
  a.href = URL.createObjectURL(new Blob([csv], { type: 'text/csv;charset=utf-8' })); a.download = name; document.body.append(a); a.click(); a.remove(); setTimeout(() => URL.revokeObjectURL(a.href), 60000);
  saved = JSON.stringify(rows); return 'Sent “' + name + '” to your downloads, with ' + rows.length + ' rows. Open it to check it before you clear anything.';
}
function askClear() {
  const now = JSON.stringify(dataRows());
  ask('Clear everything?', ['This erases every code, answer, report, and reflection. It cannot be undone.', saved === now ? 'You downloaded the class data, and nothing has changed since then.' : saved ? 'Something has changed since you downloaded the class data. Download it again to keep the latest.' : 'You have not downloaded the class data since you opened this page. Download it first if you want to keep it.'], 'Clear everything', clearAll);
  $('dd').hidden = false; $('dd').onclick = () => { $('datasaid').textContent = download(); askClear(); };
}
function printSlips(only) {
  $('slips').innerHTML = teams().filter(([id]) => !only || id === only).map(([id, t]) => '<div class="sheet"><h2>Team ' + t.no + '</h2><p>Go to <b>' + esc(SITE) + '</b></p>' + slots(id).filter(s => s.code).map(s => '<div class="slip"><b>' + NAME[s.role] + (s.on ? '' : ' (spare)') + '</b><span class="code">' + s.code + '</span><span>Name: ____________________</span></div>').join('') + '</div>').join('');
  window.print();
}
const SITE = location.href.replace(/control\.html.*$/, '');

function draw() {
  const has = teams().length > 0, s = step();
  $('login').hidden = true; $('need').hidden = !!G; $('panel').hidden = !G; if (!G) return;
  $('setup').hidden = has; $('run').hidden = !has;
  document.body.classList.toggle('night', s >= 4);
  if (!has) return;
  $('steps').innerHTML = STEPS.map((x, i) => '<li' + (i === s ? ' aria-current="step"' : '') + '>' + x + '</li>').join('');
  $('next').hidden = s === 8; $('next').textContent = 'Next: ' + (STEPS[s + 1] || ''); $('back').disabled = !s; $('sname').textContent = STEPS[s];
  const p = progress(); if (p !== shown) { const o = $('prog').querySelector('details'), open = o && o.open; $('prog').innerHTML = p; shown = p; if (open && $('prog').querySelector('details')) $('prog').querySelector('details').open = true; if ($('rerun')) $('rerun').onclick = () => run(() => { const n = step() === 2 ? 1 : 2; return db.update({ ['screen/race' + n]: runRace(n - 1), ['game/done' + n]: null }); }); }
  const names = teams().map(([id, t]) => id + t.name).join(); if ($('names').dataset.k !== names) { $('names').dataset.k = names; $('names').innerHTML = teams().map(([id, t]) => '<p><label>Team ' + t.no + ' <input type="text" id="nm-' + id + '" maxlength="24" value="' + esc(t.name || '') + '"></label> <button data-id="' + id + '">Save</button></p>').join(''); $('names').querySelectorAll('button').forEach(b => b.onclick = () => run(() => db.set('team/' + b.dataset.id + '/name', $('nm-' + b.dataset.id).value.trim().slice(0, 24) || null))); }
  roster();
  const open = [...$('recs').querySelectorAll('details')].map(d => d.open); $('recs').innerHTML = records(); [...$('recs').querySelectorAll('details')].forEach((d, i) => d.open = !!open[i]);
  $('pointbox').hidden = s < 6; const p0 = pts(); for (const k in P0) if (document.activeElement !== $('pt-' + k)) $('pt-' + k).value = p0[k];
}
// Loading the game file from your computer. It is checked before anything is saved.
const saveGame = j => db.set('secret/game', JSON.stringify(j));
async function readGame(f) {
  const t = await f.text(); let j;
  try { j = JSON.parse(t.slice(t.indexOf('{'), t.lastIndexOf('}') + 1)); } catch (e) { throw Error('the game file has a typing mistake in it, so nothing was changed. ' + e.message); }
  if (!j.text || !j.n || !j.text.shared || !j.n.runs || !['principal', ...ROLES].every(r => j.text[r])) throw Error('that is not a complete game file, so nothing was changed.');
  return j;
}
const pick = (e, then) => { const f = e.target.files[0]; if (!f) return; $('err').textContent = $('gfsaid').textContent = ''; run(async () => { try { await then(await readGame(f)); } finally { e.target.value = ''; } }); };
function wire() {
  $('next').onclick = () => { const s = step() + 1, m = missing(s); m.length ? ask('Move on to ' + STEPS[s] + '?', m, 'Move on', () => go(s)) : run(() => go(s)); };
  $('back').onclick = () => ask('Go back to ' + STEPS[step() - 1] + '?', ['Nothing is erased. Students will see the earlier step again.'], 'Go back', () => db.set('game/step', step() - 1));
  const plan = () => { const v = $('students').value.trim(), sizes = /^\d+$/.test(v) ? split(+v) : null; $('make').disabled = !sizes; $('plan').textContent = !v ? '' : sizes ? describe(sizes) : +v === 7 ? 'Seven students can’t be split into teams of four, five, or six. Set up six, and have two students share a role.' : 'Enter a number from 4 to 60.'; return sizes; };
  $('students').oninput = plan; plan();
  $('make').onclick = () => { const sizes = plan(); if (sizes) run(() => create(sizes)); };
  $('addteam').onclick = () => run(addTeam);
  $('dropteam').onclick = () => { const [id, t] = teams()[teams().length - 1], n = seats(id).filter(([c]) => taken(c)).length; ask('Remove ' + teamName(t) + '?', [PRACTICE || !n ? 'Its codes will stop working.' : n + (n > 1 ? ' students have' : ' student has') + ' joined this team. Their pages will ask them to get a new code from you.'], 'Remove the team', () => dropTeam(id)); };
  $('clear').onclick = askClear;
  $('data').onclick = () => run(() => { $('err').textContent = ''; $('datasaid').textContent = download(); });
  $('print').onclick = () => printSlips();
  $('copy').onclick = () => navigator.clipboard.writeText(table()).then(() => $('copied').textContent = 'Copied. Paste it into a spreadsheet and match the codes to your list of names.', () => { $('copied').textContent = 'Select and copy this:'; $('raw').hidden = false; $('raw').value = table(); $('raw').select(); });
  for (const k in P0) $('pt-' + k).onchange = e => run(() => db.set('secret/points/' + k, +e.target.value || 0));
  $('gf').onchange = e => pick(e, saveGame);
  $('swap').hidden = PRACTICE; $('gfnew').onclick = () => $('gf2').click();
  $('gf2').onchange = e => pick(e, async j => {
    const save = async () => { await saveGame(j); $('gfsaid').textContent = 'Done. The new game file is in use.'; };
    if (!teams().length) return save();
    ask('Replace the game file now?', ['Codes already exist. Students keep the briefing and messages they already have, so they could see a mix of old and new.', 'It is safer to clear everything, replace the file, and then create new codes.'], 'Replace it anyway', save);
  });
}
function start() {
  if (tried) return; tried = true; wire();
  if (PRACTICE) G = window.GAME || null;
  db.on('', v => { all = v || {}; if (!PRACTICE && all.secret && all.secret.game) G = JSON.parse(all.secret.game); draw(); }, () => { tried = false; $('login').hidden = false; $('lmsg').textContent = 'That account is not the instructor named in the security rules.'; });
}
window.TEST = { runCar, split, total, set: g => G = g };
(async () => {
  if (PRACTICE) return start();
  try {
    $('lform').onsubmit = async e => { e.preventDefault(); try { await db.signIn($('email').value.trim(), $('pass').value); $('pass').value = ''; $('lmsg').textContent = ''; start(); } catch { $('lmsg').textContent = 'That email or password did not work.'; } };
    if (await db.signedIn()) return start();
    $('login').hidden = false;
  } catch (e) { $('login').hidden = false; $('lform').hidden = true; $('lmsg').textContent = e.message; }
})();
}
