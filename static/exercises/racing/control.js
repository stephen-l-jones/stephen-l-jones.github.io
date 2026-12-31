/* Your control page. Everything secret comes from the game file, not from this page. */
{
let G = null, all = {}, shown = '', tried = false;
const step = () => (all.game && all.game.step) || 0;
const teams = () => Object.entries(all.team || {}).sort((a, b) => a[1].no - b[1].no);
const seats = t => Object.entries(all.codes || {}).filter(([, c]) => c.team === t).sort((a, b) => Object.keys(NAME).indexOf(a[1].role) - Object.keys(NAME).indexOf(b[1].role));
const priv = c => (all.private || {})[c] || {};
const taken = c => PRACTICE || !!(all.claims || {})[c];
const on = (t, r) => !!(t.review && t.review.on && t.review.on[r]);

/* The race */
function rng(s) { return () => { s = s + 0x6D2B79F5 | 0; let t = Math.imul(s ^ s >>> 15, 1 | s); t = t + Math.imul(t ^ t >>> 7, 61 | t) ^ t; return ((t ^ t >>> 14) >>> 0) / 4294967296; }; }
// b: levels by role. fixed: problems repaired (race 2). none: a team with no electronics engineer.
function runCar(b, race, fixed, five, rnd) {
  const N = G.n, T = N.tracks[race], laps = [];
  let lost = 0, out = 0, cause = '';
  if (race) for (const r in N.loss) if (!fixed[r] && !(five && r === 'electronics')) lost += N.loss[r];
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
  for (const [id, t] of teams()) cars.push({ id, name: teamName(t), no: t.no, build: { ...build(t, key), ...(t.size === 5 ? { electronics: 1 } : {}) }, ...runCar({ electronics: 1, ...build(t, key) }, race, (race && t.review && t.review.on) || {}, t.size === 5, rnd) });
  const fixed = Object.fromEntries(ROLES.map(r => [r, true]));
  for (const c of G.n.cpu) { const b = Object.fromEntries(ROLES.map((r, i) => [r, c[race + 1][i]])); cars.push({ id: 'cpu-' + c[0], name: c[0], cpu: true, build: b, ...runCar(b, race, fixed, false, rnd) }); }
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
const five = (s, t) => t.size === 5 ? s.replace(/\$14\.0M limit per car(.*?)\. \[Teams of five: \$12\.8M\]/, (m, a) => '$12.8M limit per car' + a + '.').replace('the five lab budgets', 'the four lab budgets') : s.replace(/ \[Teams of five:.*?\]/g, '');
function fileFor(kind, role, id, t) {
  const X = G.text[role], car = ((all.screen || {}).race1 || []).find(c => c.id === id) || {}, r1 = t.r1 || {};
  let s = X[kind];
  if (role === 'principal') {
    if (kind === 'after') { s = s.replace('{{SPONSOR}}', r1.place === 1 ? G.text.sponsorWin : G.text.sponsorLose).replace(' {{GAUGE}}', t.size === 5 ? ' ' + G.text.gauge : ''); if (r1.out) s = s.replace('over the last ten laps', 'in the laps before it stopped'); }
    return five(s, t);
  }
  if (kind === 'after') {
    const crash = ['tires', 'aero', 'brakes'].includes(car.cause);
    s = s.replace(/([^.>*]*\.) \[After a crash: (.*?)\]/, (m, a, b) => crash ? ' ' + b : a);
    if (car.cause === role) s = s.replace('\n> ', '\n> **' + fill(G.text.crash[role], car.out) + '**\n> ');
  }
  if (kind === 'sing') { const l = (r1.build || {})[role] || 1; s = s.replace('[ask for Level X]', l === 5 ? 'keep Level 5' : 'ask for Level ' + Math.min(5, l + 2)); }
  return s;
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
    if (s === 2 && !t.b1) o.push(teamName(t) + ' has not entered its car. It will race with Level 2 for every part.');
    if (s === 4 && !t.review) o.push(teamName(t) + ' has not sent its Madrid review form. It can still send it in the next step.');
    if (s === 5 && !t.review) o.push(teamName(t) + ' never sent its review form. No problems will be fixed.');
    if (s === 5 && !t.b2) { const b = build(t, 'b2'); o.push(teamName(t) + ' has not entered its car. It will race with ' + (b === t.b1 ? 'its Madrid parts.' : 'Level 2 for every part.')); }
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
      { rows: [2, 3, 4, 5].map(l => { const [f, o, x, y] = G.n.runs[role][l]; return { l, fast: x, avg: (f * x + o * y) / 20 }; }), p1: (t.p1 || {})[role] || 0, p2: (t.p2 || {})[role] || 0, tunnel: role === 'aero', reported: on(t, role), resp: (priv(c).report || {}).resp || '', budget: lastBudget(t, role, c) };
  }
  await db.update(ch);
}
function ask(title, list, yes, act) {
  $('dt').textContent = title; $('dl').innerHTML = list.map(x => '<li>' + esc(x) + '</li>').join(''); $('dy').textContent = yes;
  $('dy').onclick = () => { $('dlg').close(); run(act); }; $('dlg').showModal();
}
const run = f => Promise.resolve().then(f).catch(e => { $('err').textContent = 'That did not work: ' + e.message; });

/* Setup */
const newCode = used => { const A = 'ABCDEFGHJKMNPQRTUVWXY346789', r = crypto.getRandomValues(new Uint32Array(6)); const c = [...r].map(x => A[x % A.length]).join(''); return used[c] ? newCode(used) : c; };
function create(sizes) {
  const ch = { shared: G.text.shared, game: { step: 0 }, codes: {}, team: {}, private: null, claims: null, seats: null, screen: null };
  sizes.forEach((size, i) => { const id = 't' + (i + 1); ch.team[id] = { no: i + 1, size }; for (const role of ['principal', ...ROLES.slice(0, size - 1)]) ch.codes[newCode(ch.codes)] = { team: id, role }; });
  return db.update(ch);
}
const clearAll = () => db.update({ shared: null, game: null, codes: null, team: null, private: null, claims: null, seats: null, screen: null });

/* Drawing */
const yes = v => v ? '<b class="yes">In</b>' : '<span class="wait">Waiting</span>';
function progress() {
  const s = step(), T = teams();
  const eng = t => seats('t' + t.no).filter(([, x]) => x.role !== 'principal');
  const rows = (heads, f) => '<div class="scroll"><table><tr><th>Team</th>' + heads.map(h => '<th>' + h + '</th>').join('') + '</tr>' + T.map(([id, t]) => '<tr><td><b>' + esc(teamName(t)) + '</b></td>' + f(t, id).map(x => '<td>' + x + '</td>').join('') + '</tr>').join('') + '</table></div>';
  if (s === 0) return rows(['Seats filled'], (t, id) => [seats(id).filter(([c]) => taken(c)).length + ' of ' + seats(id).length]);
  if (s === 1 || s === 4) { const p = s === 1 ? 'p1' : 'p2', b = s === 1 ? 'b1' : 'b2'; return rows([...(s === 4 ? ['Review form'] : []), 'Levels engineers want', 'Car'], t => [...(s === 4 ? [yes(t.review)] : []), eng(t).map(([, x]) => NAME[x.role].split(' ')[0] + ' ' + ((t[p] || {})[x.role] || '–')).join(', '), t[b] ? labs(t).map(r => t[b][r]).join(', ') + ' (' + money(carCost(t, t[b], s === 4 && on(t, 'power'))) + ')' : yes(0)]); }
  if (s === 2 || s === 5) { const c = (all.screen || {})['race' + (s === 2 ? 1 : 2)]; if (!c) return ''; return '<p>Run the race from the class screen. When it ends, come back here and press Next.</p><details><summary>See the result before the class does</summary>' + board(c) + '</details><p><button id="rerun">Draw a new race</button></p>'; }
  if (s === 3) return rows(['Madrid', 'Review form'], t => [t.r1 ? (t.r1.out ? 'Out, lap ' + t.r1.out : ord(t.r1.place)) + ', beat ' + t.r1.beaten : '', t.review ? labs(t).filter(r => on(t, r)).map(r => NAME[r]).join(', ') || 'Indeterminate' : yes(0)]);
  if (s === 6) return rows(['Season reports filed'], (t, id) => [eng(t).filter(([c]) => priv(c).report).length + ' of ' + eng(t).length]);
  if (s === 7) return rows(['Reflections in'], (t, id) => [seats(id).filter(([c]) => priv(c).reflect).length + ' of ' + seats(id).length]);
  return '';
}
const WHY = { housing: 'Cracked housing' };
function board(cars) {
  const R = results(cars), order = [...cars].sort((a, b) => (total(a) - total(b)) || b.out - a.out || 0);
  return '<div class="scroll"><table><tr><th>Place</th><th>Car</th><th>Levels: power, tires, aero, brakes, electronics</th><th>Computer cars beaten</th><th>What stopped it</th></tr>' + order.map((c, i) => '<tr><td>' + (c.out ? 'Out' : i + 1) + '</td><td>' + (c.cpu ? '' : '<b>') + esc(c.name) + (c.cpu ? '' : '</b>') + '</td><td>' + ROLES.map(r => c.build[r]).join(', ') + '</td><td>' + (c.cpu ? '' : R[c.id].beaten) + '</td><td>' + (c.out ? (WHY[c.cause] || NAME[c.cause]) + ', lap ' + c.out : '') + '</td></tr>').join('') + '</table></div>';
}
function records() {
  const w = r => ({ yes: 'Yes', partly: 'Partly', no: 'No' }[r] || '–');
  return teams().map(([id, t]) => {
    const sc = t.r2 ? score(id, t) : {}, x = (r, i) => (t['r' + i] ? t['r' + i].build[r] : '–');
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
function slips() {
  $('slips').innerHTML = teams().map(([id, t]) => '<div class="sheet"><h2>Team ' + t.no + '</h2><p>Go to <b>' + esc(SITE) + '</b></p>' + seats(id).map(([c, { role }]) => '<div class="slip"><b>' + NAME[role] + '</b><span class="code">' + c + '</span><span>Name: ____________________</span></div>').join('') + '</div>').join('');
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
  $('seats').innerHTML = teams().map(([id, t]) => '<h3>' + esc(teamName(t)) + '</h3><table>' + seats(id).map(([c, { role }]) => '<tr><td>' + NAME[role] + '</td><td class="code">' + c + '</td><td>' + (taken(c) ? 'Joined' : 'Open') + '</td><td class="n">' + (taken(c) && !PRACTICE ? '<button data-c="' + c + '">Free this seat</button>' : '') + '</td></tr>').join('') + '</table>').join('');
  $('seats').querySelectorAll('button').forEach(b => b.onclick = () => run(() => db.update({ ['seats/' + all.claims[b.dataset.c]]: null, ['claims/' + b.dataset.c]: null })));
  const open = [...$('recs').querySelectorAll('details')].map(d => d.open); $('recs').innerHTML = records(); [...$('recs').querySelectorAll('details')].forEach((d, i) => d.open = !!open[i]);
  $('pointbox').hidden = s < 6; const p0 = pts(); for (const k in P0) if (document.activeElement !== $('pt-' + k)) $('pt-' + k).value = p0[k];
  slips();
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
  $('make').onclick = () => { const sizes = []; for (let i = 1; i <= +$('count').value; i++) sizes.push(+$('size' + i).value); run(() => create(sizes)); };
  const sizes = () => { $('sizes').innerHTML = Array.from({ length: +$('count').value }, (_, i) => '<label>Team ' + (i + 1) + ' <select id="size' + (i + 1) + '"><option value="6">6 students</option><option value="5">5 students</option></select></label>').join(''); };
  $('count').onchange = sizes; sizes();
  $('clear').onclick = () => ask('Clear everything?', ['This erases every code, answer, report, and reflection. It cannot be undone.', 'Copy the points and any writing you need first.'], 'Clear everything', clearAll);
  $('print').onclick = () => window.print();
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
window.TEST = { runCar, set: g => G = g };
(async () => {
  if (PRACTICE) return start();
  try {
    $('lform').onsubmit = async e => { e.preventDefault(); try { await db.signIn($('email').value.trim(), $('pass').value); $('pass').value = ''; $('lmsg').textContent = ''; start(); } catch { $('lmsg').textContent = 'That email or password did not work.'; } };
    if (await db.signedIn()) return start();
    $('login').hidden = false;
  } catch (e) { $('login').hidden = false; $('lform').hidden = true; $('lmsg').textContent = e.message; }
})();
}
