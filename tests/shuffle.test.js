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

test('validateConfig: empty and duplicate team names', () => {
  let c = good(); c.teams[1].name = '  ';
  let r = validateConfig(c);
  assert.equal(r.ok, false); assert.match(r.errors.join('\n'), /Team 2 has no name/);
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
