'use strict';
const test = require('node:test');
const assert = require('node:assert/strict');
const { shuffle, drawOrder, validateConfig, absentKey } = require('../app/js/shuffle.js');

function seeded(seed) { // mulberry32
  let a = seed >>> 0;
  return () => { a = (a + 0x6D2B79F5) >>> 0; let t = a; t = Math.imul(t ^ (t >>> 15), t | 1); t ^= t + Math.imul(t ^ (t >>> 7), t | 61); return ((t ^ (t >>> 14)) >>> 0) / 4294967296; };
}
const teams = () => [
  { name: 'A', members: ['a1', 'a2', 'a3', 'a4'] },
  { name: 'B', members: ['b1', 'b2'] },
  { name: 'C', members: ['c1', 'c2', 'c3'] },
];

test('shuffle returns a permutation and does not mutate input', () => {
  const input = [1, 2, 3, 4, 5, 6, 7, 8, 9, 10];
  const copy = input.slice();
  const out = shuffle(input, seeded(1));
  assert.deepEqual(input, copy);
  assert.notEqual(out, input);
  assert.deepEqual(out.slice().sort((a, b) => a - b), copy);
});

test('shuffle handles empty and single-element arrays', () => {
  assert.deepEqual(shuffle([]), []);
  assert.deepEqual(shuffle(['x']), ['x']);
});

test('shuffle is deterministic with a seeded rng', () => {
  const a = shuffle([1, 2, 3, 4, 5, 6, 7, 8], seeded(42));
  const b = shuffle([1, 2, 3, 4, 5, 6, 7, 8], seeded(42));
  const c = shuffle([1, 2, 3, 4, 5, 6, 7, 8], seeded(43));
  assert.deepEqual(a, b);
  assert.notDeepEqual(a, c);
});

test('shuffle survives rng returning exactly 1 and 0', () => {
  assert.equal(shuffle([1, 2, 3], () => 1).length, 3);
  assert.deepEqual(shuffle([1, 2, 3], () => 0).slice().sort(), [1, 2, 3]);
});

test('shuffle is roughly uniform', () => {
  const rng = seeded(7), N = 12000, counts = {};
  for (let i = 0; i < N; i++) { const k = shuffle([0, 1, 2], rng).join(''); counts[k] = (counts[k] || 0) + 1; }
  const keys = Object.keys(counts);
  assert.equal(keys.length, 6);
  for (const k of keys) assert.ok(Math.abs(counts[k] - N / 6) < N / 6 * 0.15, `${k}: ${counts[k]}`);
  // first-position frequency for 5 items
  const first = [0, 0, 0, 0, 0];
  for (let i = 0; i < 10000; i++) first[shuffle([0, 1, 2, 3, 4], rng)[0]]++;
  for (const c of first) assert.ok(Math.abs(c - 2000) < 300, String(c));
});

test('drawOrder keeps every present member exactly once and never mutates config', () => {
  const t = teams(), snap = JSON.stringify(t);
  const out = drawOrder(t, new Set(), seeded(5));
  assert.equal(JSON.stringify(t), snap);
  assert.equal(out.length, 3);
  for (const o of out) {
    const src = t.find(x => x.name === o.name);
    assert.deepEqual(o.members.slice().sort(), src.members.slice().sort());
    assert.equal(t[o.index].name, o.name);
  }
  assert.deepEqual(out.map(o => o.name).sort(), ['A', 'B', 'C']);
});

test('drawOrder drops absent members', () => {
  const absent = new Set([absentKey(0, 'a2'), absentKey(2, 'c3')]);
  const out = drawOrder(teams(), absent, seeded(9));
  const all = out.flatMap(o => o.members);
  assert.equal(all.length, 7);
  assert.ok(!all.includes('a2') && !all.includes('c3'));
  assert.equal(new Set(all).size, all.length);
});

test('drawOrder drops teams with nobody left', () => {
  const absent = new Set([absentKey(1, 'b1'), absentKey(1, 'b2')]);
  const out = drawOrder(teams(), absent, seeded(3));
  assert.deepEqual(out.map(o => o.name).sort(), ['A', 'C']);
});

test('drawOrder with everyone absent returns []', () => {
  const absent = new Set(teams().flatMap((t, i) => t.members.map(m => absentKey(i, m))));
  assert.deepEqual(drawOrder(teams(), absent), []);
});

test('drawOrder is deterministic with a seeded rng and shuffles both levels', () => {
  const a = drawOrder(teams(), new Set(), seeded(11));
  const b = drawOrder(teams(), new Set(), seeded(11));
  assert.deepEqual(a, b);
  const orders = new Set(), memberOrders = new Set();
  const rng = seeded(2);
  for (let i = 0; i < 200; i++) { const o = drawOrder(teams(), null, rng); orders.add(o.map(x => x.name).join()); memberOrders.add(o.find(x => x.name === 'A').members.join()); }
  assert.equal(orders.size, 6);
  assert.equal(memberOrders.size, 24);
});

const good = () => ({ title: 'T', teams: [{ name: 'A', members: ['x', 'y'] }, { name: 'B', members: ['z'] }], theme: { primary: '#E4002B' } });

test('validateConfig accepts a good config', () => {
  const r = validateConfig(good());
  assert.equal(r.ok, true); assert.deepEqual(r.errors, []); assert.deepEqual(r.warnings, []);
});

test('validateConfig: missing config / missing or empty teams', () => {
  assert.equal(validateConfig(undefined).ok, false);
  assert.match(validateConfig(undefined).errors[0], /Couldn’t read the settings/);
  assert.match(validateConfig({}).errors[0], /No team list found/);
  assert.match(validateConfig({ teams: 'x' }).errors[0], /No team list found/);
  const r = validateConfig({ teams: [] });
  assert.equal(r.ok, false); assert.match(r.errors[0], /No teams yet/);
});

test('validateConfig: empty team name allowed (shown as date), non-text name and duplicates rejected', () => {
  let c = good(); c.teams[1].name = '  ';
  let r = validateConfig(c);
  assert.equal(r.ok, true, r.errors.join('\n'));
  c = good(); delete c.teams[1].name;
  assert.equal(validateConfig(c).ok, true);
  c = good(); c.teams[0].name = ''; c.teams[1].name = '';
  assert.equal(validateConfig(c).ok, true, 'two unnamed teams are not duplicates');
  c = good(); c.teams[1].name = 42;
  r = validateConfig(c);
  assert.equal(r.ok, false); assert.match(r.errors.join('\n'), /Team 2: `name` must be text/);
  c = good(); c.teams[1].name = 'A';
  r = validateConfig(c);
  assert.match(r.errors.join('\n'), /Two teams are called “A” \(teams 1 and 2\)/);
});

test('validateConfig: members missing, empty, empty name, duplicate', () => {
  let c = good(); delete c.teams[0].members;
  assert.match(validateConfig(c).errors.join('\n'), /Team “A”: `members` must be a list/);
  c = good(); c.teams[0].members = [];
  assert.match(validateConfig(c).errors.join('\n'), /Team “A” has no members/);
  c = good(); c.teams[0].members = ['x', ' ', 5];
  const r = validateConfig(c);
  assert.equal(r.errors.length, 2);
  assert.match(r.errors[0], /name 2 is empty/);
  assert.match(r.errors[1], /name 3 is empty/);
  c = good(); c.teams[0].members = ['x', 'x'];
  assert.match(validateConfig(c).errors.join('\n'), /Team “A” lists “x” twice/);
});

test('validateConfig: same member name in different teams is fine', () => {
  const c = good(); c.teams[1].members = ['x'];
  assert.equal(validateConfig(c).ok, true);
});

test('validateConfig: bad theme / team colours are non-blocking warnings', () => {
  const c = good(); c.theme = { primary: 'red', background: 'nope', secondary: 12 }; c.teams[0].color = '#12';
  const r = validateConfig(c);
  assert.equal(r.ok, true);
  assert.deepEqual(r.warnings.map(w => w.code).sort(), ['background', 'primary', 'secondary', 'team:0']);
  assert.match(r.warnings.find(w => w.code === 'primary').message, /theme\.primary “red”/);
  const d = good(); d.theme = { primary: '#abc', secondary: '#123456', background: '#FFF' };
  assert.deepEqual(validateConfig(d).warnings, []);
  const e = good(); e.theme = {};
  assert.equal(validateConfig(e).warnings.length, 1);
  const f = good(); delete f.theme;
  assert.deepEqual(validateConfig(f).warnings, []);
});

test('the shipped app/config.js is valid', () => {
  global.window = {}; delete require.cache[require.resolve('../app/config.js')];
  require('../app/config.js');
  const r = validateConfig(global.window.APP_CONFIG);
  delete global.window;
  assert.deepEqual(r.errors, []); assert.deepEqual(r.warnings, []);
});

// ---- team lead ----
const withLead = () => [
  { name: 'A', lead: 'a1', members: ['a1', 'a2', 'a3', 'a4'] },
  { name: 'B', lead: 'bossB', members: ['b1', 'b2'] },
  { name: 'C', members: ['c1', 'c2'] },
];

test('lead always speaks last over many runs (lead in members, lead not in members)', () => {
  const rng = seeded(21);
  for (let i = 0; i < 300; i++) {
    const out = drawOrder(withLead(), new Set(), rng);
    const A = out.find(o => o.name === 'A'), B = out.find(o => o.name === 'B');
    assert.equal(A.members[A.members.length - 1], 'a1');
    assert.equal(A.lead, 'a1');
    assert.equal(B.members[B.members.length - 1], 'bossB');
    assert.equal(B.members.length, 3);
  }
});

test('lead listed in members is not duplicated; non-lead members all kept once', () => {
  const A = drawOrder(withLead(), null, seeded(4)).find(o => o.name === 'A');
  assert.deepEqual(A.members.slice().sort(), ['a1', 'a2', 'a3', 'a4']);
});

test('no lead: everyone shuffled as before', () => {
  const C = drawOrder(withLead(), null, seeded(4)).find(o => o.name === 'C');
  assert.equal(C.lead, '');
  assert.deepEqual(C.members.slice().sort(), ['c1', 'c2']);
});

test('absent lead: team has no lead that round', () => {
  const rng = seeded(8), seenLast = new Set();
  for (let i = 0; i < 100; i++) {
    const B = drawOrder(withLead(), new Set([absentKey(1, 'bossB')]), rng).find(o => o.name === 'B');
    assert.deepEqual(B.members.slice().sort(), ['b1', 'b2']);
    assert.equal(B.lead, '');
    seenLast.add(B.members[1]);
  }
  assert.equal(seenLast.size, 2);
});

test('team with only the lead still counts; absent lead drops the team', () => {
  const t = [{ name: 'Solo', lead: 'boss', members: [] }, { name: 'X', members: ['x'] }];
  const out = drawOrder(t, null, seeded(1));
  assert.deepEqual(out.find(o => o.name === 'Solo').members, ['boss']);
  assert.deepEqual(drawOrder(t, new Set([absentKey(0, 'boss')]), seeded(1)).map(o => o.name), ['X']);
});

test('validateConfig: lead rules', () => {
  const c = () => ({ teams: [{ name: 'A', lead: 'x', members: ['x', 'y'] }, { name: 'B', lead: 'z', members: [] }] });
  assert.equal(validateConfig(c()).ok, true, 'lead in members, and lead-only team, are fine');
  let k = c(); k.teams[0].lead = '  ';
  let r = validateConfig(k);
  assert.equal(r.ok, false); assert.match(r.errors[0], /Team “A”: `lead` is empty/);
  k = c(); k.teams[0].lead = 5;
  assert.match(validateConfig(k).errors.join(), /`lead` is empty/);
  k = c(); delete k.teams[1].lead;
  assert.match(validateConfig(k).errors.join(), /Team “B” has no members/);
});

const { pickReveal, revealOrder } = require('../app/js/shuffle.js');

test('pickReveal: fixed styles kept, mix never repeats the previous style', () => {
  for (const s of ['board', 'countdown', 'scatter']) assert.equal(pickReveal(s, s), s);
  const seen = new Set(); let prev = '';
  for (let i = 0; i < 200; i++) { const s = pickReveal('mix', prev); assert.notEqual(s, prev); assert.ok(['board', 'countdown', 'scatter'].includes(s)); seen.add(s); prev = s; }
  assert.equal(seen.size, 3);
  assert.ok(['board', 'countdown', 'scatter'].includes(pickReveal(undefined, '')));
});

test('revealOrder: every cell exactly once; first speaker of team 01 lands last in countdown and scatter', () => {
  const sizes = [14, 8, 6];
  const key = (x) => x.col + ':' + x.member;
  for (const mode of ['board', 'countdown', 'scatter']) {
    const o = revealOrder(mode, sizes);
    assert.equal(o.length, 28 + 3, mode);
    assert.equal(new Set(o.map(key)).size, o.length, mode);
  }
  const b = revealOrder('board', sizes);
  assert.deepEqual(b[0], { col: 0, member: -1 }); assert.deepEqual(b[b.length - 1], { col: 2, member: 5 });
  const c = revealOrder('countdown', sizes);
  assert.deepEqual(c[0], { col: 2, member: -1 }); assert.deepEqual(c[c.length - 1], { col: 0, member: 0 });
  for (let i = 0; i < 20; i++) {
    const s = revealOrder('scatter', sizes);
    assert.deepEqual(s.slice(-2), [{ col: 0, member: -1 }, { col: 0, member: 0 }]);
  }
});

test('first: always speaks first, lead still last, rest shuffled; absent first is just skipped', () => {
  const teams = [{ name: 'A', first: 'F', lead: 'L', members: ['a', 'b', 'c', 'F'] }];
  const seenSecond = new Set();
  for (let i = 0; i < 300; i++) {
    const [t] = drawOrder(teams, new Set());
    assert.equal(t.members[0], 'F'); assert.equal(t.members[t.members.length - 1], 'L');
    assert.equal(t.members.length, 5); assert.equal(new Set(t.members).size, 5);
    seenSecond.add(t.members[1]);
  }
  assert.equal(seenSecond.size, 3, 'the middle is still shuffled');
  const notListed = drawOrder([{ name: 'A', first: 'F', members: ['a', 'b'] }], new Set())[0];
  assert.equal(notListed.members[0], 'F'); assert.equal(notListed.members.length, 3);
  const absent = drawOrder(teams, new Set([absentKey(0, 'F')]))[0];
  assert.ok(!absent.members.includes('F')); assert.equal(absent.first, ''); assert.equal(absent.members[absent.members.length - 1], 'L');
  const only = drawOrder([{ name: 'A', first: 'F', members: [] }], new Set())[0];
  assert.deepEqual(only.members, ['F']);
});

test('validateConfig: first must be a name and not the lead', () => {
  const base = () => ({ title: 'T', teams: [{ name: 'A', members: ['a', 'b'] }] });
  let c = base(); c.teams[0].first = 'a'; assert.equal(validateConfig(c).ok, true);
  c = base(); c.teams[0].first = ' '; assert.match(validateConfig(c).errors.join('\n'), /`first` is empty/);
  c = base(); c.teams[0].first = 'a'; c.teams[0].lead = 'a'; assert.match(validateConfig(c).errors.join('\n'), /can’t be both `first` and `lead`/);
  c = base(); c.teams[0].members = []; c.teams[0].first = 'x'; assert.equal(validateConfig(c).ok, true, 'a team of only its first speaker is fine');
});
