'use strict';
const test = require('node:test');
const assert = require('node:assert/strict');
const Theme = require('../app/js/theme.js');

const ratio = (a, b) => Theme.contrast(a, b);

test('contrast maths', () => {
  assert.ok(Math.abs(ratio('#000', '#fff') - 21) < 0.01);
  assert.ok(Math.abs(ratio('#FFFFFF', '#ffffff') - 1) < 1e-9);
  assert.ok(Number.isNaN(ratio('nope', '#fff')));
});

test('on-primary picks a readable text colour (>= 4.5:1) for typical CI colours', () => {
  for (const p of ['#D6401A', '#E4002B', '#0B3D91', '#00843D', '#FFD100', '#FFFFFF', '#000000', '#7A00FF', '#00E5FF']) {
    const v = Theme.build({ primary: p }).vars;
    assert.ok(ratio(v['--on-primary'], v['--primary']) >= 4.5, `${p}: ${ratio(v['--on-primary'], v['--primary'])}`);
  }
  assert.equal(Theme.build({ primary: '#0B3D91' }).vars['--on-primary'], '#FFFFFF');
  assert.equal(Theme.build({ primary: '#FFD100' }).vars['--on-primary'], '#15171A');
});

test('defaults when theme is missing: no warnings', () => {
  const r = Theme.build(undefined);
  assert.deepEqual(r.warn, []);
  assert.equal(r.vars['--primary'], '#D6401A');
  assert.equal(r.vars['--paper'], '#F4F1EA');
  assert.equal(r.vars['--ink'], '#15171A');
  assert.equal(r.mode, 'text');
});

test('accent guardrails: strong CI stays, mid CI darkened to 3:1, light CI uses fill mode', () => {
  const red = Theme.build({ primary: '#E4002B' });
  assert.equal(red.mode, 'text'); assert.equal(red.vars['--accent-text'], '#E4002B');
  const mid = Theme.build({ primary: '#FF8A00' });
  assert.equal(mid.mode, 'text'); assert.notEqual(mid.vars['--accent-text'], '#FF8A00');
  assert.ok(ratio(mid.vars['--accent-text'], mid.vars['--paper']) >= 3);
  const yellow = Theme.build({ primary: '#FFD100' });
  assert.equal(yellow.mode, 'fill');
  assert.equal(yellow.vars['--accent-text'], yellow.vars['--ink']);
  assert.equal(yellow.vars['--primary'], '#FFD100');
});

test('paper guard: dark background is lightened to a pale tint of itself, no warning', () => {
  const r = Theme.build({ primary: '#E4002B', background: '#222222' });
  assert.deepEqual(r.warn, []); assert.deepEqual(r.adjusted, ['background']);
  assert.ok(Theme.luminance(Theme.parseHex(r.vars['--paper'])) >= 0.8);
  const navy = Theme.build({ primary: '#E4002B', background: '#0B3D91' });
  assert.ok(Theme.luminance(Theme.parseHex(navy.vars['--paper'])) >= 0.8);
  const bad = Theme.build({ primary: '#E4002B', background: 'navy' });
  assert.deepEqual(bad.warn, ['background']); assert.equal(bad.vars['--paper'], '#F4F1EA');
  const ok = Theme.build({ primary: '#E4002B', background: '#FAF7F2' });
  assert.deepEqual(ok.warn, []); assert.equal(ok.vars['--paper'], '#FAF7F2');
});

test('ink guard: CI secondary keeps its hue and is deepened until readable; invalid falls back', () => {
  const purple = Theme.build({ primary: '#FEAC00', secondary: '#4F2A81' });
  assert.deepEqual(purple.warn, []); assert.deepEqual(purple.adjusted, ['secondary']);
  assert.ok(Theme.contrast(purple.vars['--ink'], purple.vars['--paper']) >= 10);
  const hue = (h) => { const [r, g, b] = Theme.parseHex(h); return b > r && b > g; };
  assert.ok(hue(purple.vars['--ink']), 'still purple: ' + purple.vars['--ink']);
  const grey = Theme.build({ primary: '#E4002B', secondary: '#999999' });
  assert.deepEqual(grey.warn, []); assert.ok(Theme.contrast(grey.vars['--ink'], grey.vars['--paper']) >= 10);
  const light = Theme.build({ primary: '#E4002B', secondary: '#eeeeee' });
  assert.ok(Theme.contrast(light.vars['--ink'], light.vars['--paper']) >= 10);
  const bad = Theme.build({ primary: '#E4002B', secondary: 'purple' });
  assert.deepEqual(bad.warn, ['secondary']); assert.equal(bad.vars['--ink'], '#15171A');
  const good = Theme.build({ primary: '#E4002B', secondary: '#1A1A1A' });
  assert.deepEqual(good.warn, []); assert.equal(good.vars['--ink'], '#1A1A1A');
});

test('invalid primary falls back to default with a warning; #RGB accepted', () => {
  const r = Theme.build({ primary: 'blue' });
  assert.deepEqual(r.warn, ['primary']); assert.equal(r.vars['--primary'], '#D6401A');
  assert.equal(Theme.build({ primary: '#f00' }).vars['--primary'], '#FF0000');
  assert.deepEqual(Theme.build({}).warn, ['primary']);
});

test('muted text stays >= 4.5:1 on paper', () => {
  for (const t of [{ primary: '#E4002B' }, { primary: '#E4002B', secondary: '#000', background: '#FFFFFF' }, { primary: '#00843D', background: '#F5F5EF' }]) {
    const v = Theme.build(t).vars;
    assert.ok(ratio(v['--muted'], v['--paper']) >= 4.5, JSON.stringify(t));
  }
});

test('team colours: 8 of them, distinct, readable on paper, away from the CI hue', () => {
  for (const p of ['#D6401A', '#E4002B', '#0B3D91', '#00843D', '#FFD100', '#111111']) {
    const v = Theme.build({ primary: p }).vars;
    const cols = [1, 2, 3, 4, 5, 6, 7, 8].map(i => v['--team-' + i]);
    assert.ok(cols.every(Boolean), p);
    assert.equal(new Set(cols).size, 8, p);
    for (const c of cols) assert.ok(ratio(c, v['--paper']) >= 3, `${p} ${c}`);
    assert.ok(!cols.includes(v['--primary']));
  }
});

test('teamColor override: hex only, darkened to >= 3:1', () => {
  assert.equal(Theme.teamColor('nope', '#F4F1EA'), null);
  assert.equal(Theme.teamColor(5, '#F4F1EA'), null);
  assert.equal(Theme.teamColor('#0B3D91', '#F4F1EA'), '#0B3D91');
  const light = Theme.teamColor('#FFD100', '#F4F1EA');
  assert.ok(ratio(light, '#F4F1EA') >= 3);
});

test('theme.js has no DOM requirement at load', () => {
  assert.equal(typeof Theme.build, 'function');
  assert.equal(typeof Theme.apply, 'function');
});
