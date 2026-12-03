/* QA for: 1-team fit, "who is speaking" highlight, empty team name -> date. Run: node tests/e2e/qa-v2.e2e.js */
const { chromium } = require('playwright');
const fs = require('fs'), path = require('path');
const APP = path.resolve(__dirname, '../../app');
const QA = process.env.QA_DIR || path.join(require('os').tmpdir(), 'random-me-qa-v2');
fs.mkdirSync(QA, { recursive: true });
let fails = 0, total = 0;
const check = (n, ok, d) => { total++; if (!ok) fails++; console.log((ok ? 'PASS ' : 'FAIL ') + n + (ok ? '' : '  -> ' + d)); };
let seq = 0;
function variant(name, cfg) {
  const d = path.join(QA, 'v-' + name + '-' + Date.now() + '-' + (seq++));
  fs.cpSync(APP, d, { recursive: true });
  fs.writeFileSync(path.join(d, 'config.js'), 'window.APP_CONFIG = ' + JSON.stringify(cfg) + ';');
  return 'file://' + d + '/index.html';
}
const NAMES = ['ธีรเดช', 'ศิริพร', 'ภาณุพงศ์', 'Lucas Moreau', 'อนันต์', 'กมลวรรณ', 'Hana Sato', 'ณัฐวุฒิ ศรีสุวรรณวงศ์', 'Tom Nguyen', 'Emily Carter', 'อรอุมา', 'วีระยุทธ', 'Priya Raman', 'มาลี', 'Arjun Mehta', 'สุดารัตน์', 'Marta Kowalska', 'Sofia Lindqvist', 'Daniel Okafor', 'ปรีชา'];
async function open(b, url, vp) {
  const ctx = await b.newContext({ viewport: vp, reducedMotion: 'reduce' }); const p = await ctx.newPage(); p.errs = [];
  await p.route('**/*', (r) => (/^(file|data|blob):/.test(r.request().url()) ? r.continue() : (p.errs.push('net ' + r.request().url()), r.abort())));
  p.on('pageerror', (e) => p.errs.push(e.message)); p.on('console', (m) => m.type() === 'error' && p.errs.push(m.text()));
  await p.goto(url); await p.waitForTimeout(200); return p;
}
const rgb = (t) => t.match(/[\d.]+/g).slice(0, 3).map(Number);
const L = (c) => { const v = c.map((x) => { x /= 255; return x <= 0.04045 ? x / 12.92 : ((x + 0.055) / 1.055) ** 2.4; }); return 0.2126 * v[0] + 0.7152 * v[1] + 0.0722 * v[2]; };
const cr = (a, b) => { const x = L(rgb(a)), y = L(rgb(b)); return (Math.max(x, y) + 0.05) / (Math.min(x, y) + 0.05); };

(async () => {
  const b = await chromium.launch();
  const MON = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'], d = new Date();
  const date = String(d.getDate()).padStart(2, '0') + '-' + MON[d.getMonth()] + '-' + d.getFullYear();

  // 1 team fit: laptop sizes -> no scroll, names large, list fills most of the space above the bar
  for (const m of [7, 12, 15, 17, 20]) for (const vp of [{ width: 1440, height: 900 }, { width: 1366, height: 768 }, { width: 1280, height: 800 }]) {
    const p = await open(b, variant('one' + m, { title: 'T', teams: [{ name: 'Platform', lead: 'สมชาย', members: NAMES.slice(0, m - 1) }] }), vp);
    await p.keyboard.press('Space'); await p.waitForTimeout(500);
    const r = await p.evaluate(() => {
      const fs = parseFloat(getComputedStyle(document.querySelector('.mname')).fontSize);
      const bar = document.querySelector('.bar').getBoundingClientRect().top, ol = document.querySelector('.members').getBoundingClientRect();
      const top = document.querySelector('.board').getBoundingClientRect().top;
      return { sh: document.documentElement.scrollHeight, ih: innerHeight, fs, fill: +((ol.bottom - top) / (bar - top)).toFixed(2) };
    });
    const tag = `1x${m} ${vp.width}x${vp.height}`;
    check(tag + ' no scroll', r.sh <= r.ih, JSON.stringify(r));
    check(tag + ' names large (>=26px)', r.fs >= 26, JSON.stringify(r));
    check(tag + ' fills the screen (>=70%, or names at the 60px cap)', r.fill >= 0.7 || r.fs >= 56, JSON.stringify(r));
    if (m === 17) await p.screenshot({ path: path.join(QA, `one17-${vp.width}.png`) });
    check(tag + ' no errors', !p.errs.length, p.errs.join('|'));
    await p.context().close();
  }

  // speaking highlight
  {
    const p = await open(b, 'file://' + APP + '/index.html', { width: 1440, height: 900 });
    await p.keyboard.press('Space'); await p.waitForTimeout(500);
    const rows = await p.$$('.member');
    await rows[2].click();
    let s = await p.$$eval('.member', (e) => e.map((x) => x.classList.contains('is-speaking')));
    check('click lights exactly that row', s.filter(Boolean).length === 1 && s[2], JSON.stringify(s));
    const c = await p.$eval('.member.is-speaking', (e) => ({ bg: getComputedStyle(e).backgroundColor, fg: getComputedStyle(e.querySelector('.mname')).color }));
    check('speaking row is team-coloured and readable (>=4.5)', cr(c.bg, c.fg) >= 4.5, JSON.stringify(c) + ' cr=' + cr(c.bg, c.fg));
    for (const i of [0, 9, 20, 27]) {
      await rows[i].click();
      const c2 = await p.$eval('.member.is-speaking', (e) => ({ bg: getComputedStyle(e).backgroundColor, fg: getComputedStyle(e.querySelector('.mname')).color }));
      check('speaking row ' + i + ' readable (>=4.5)', cr(c2.bg, c2.fg) >= 4.5, JSON.stringify(c2) + ' cr=' + cr(c2.bg, c2.fg).toFixed(2));
    }
    await rows[5].click();
    s = await p.$$eval('.member', (e) => e.map((x) => x.classList.contains('is-speaking')));
    check('click another moves the light', s.filter(Boolean).length === 1 && s[5], JSON.stringify(s));
    await rows[5].click();
    check('click again clears', !(await p.$('.member.is-speaking')), '');
    await p.keyboard.press('ArrowDown'); await p.keyboard.press('ArrowDown');
    s = await p.$$eval('.member', (e) => e.map((x) => x.classList.contains('is-speaking')));
    check('ArrowDown steps through speakers', s[1] && s.filter(Boolean).length === 1, JSON.stringify(s));
    await p.keyboard.press('ArrowUp');
    s = await p.$$eval('.member', (e) => e.map((x) => x.classList.contains('is-speaking')));
    check('ArrowUp steps back', s[0], JSON.stringify(s));
    await p.screenshot({ path: path.join(QA, 'speaking-1440.png') });
    await p.keyboard.press('Space'); await p.waitForTimeout(500);
    s = await p.$$eval('.member', (e) => e.map((x) => x.classList.contains('is-speaking')));
    check('new shuffle: light moves to the first speaker only', s[0] && s.filter(Boolean).length === 1, JSON.stringify(s));
    await p.keyboard.press('Escape'); await p.keyboard.press('ArrowDown');
    check('prepare: arrows harmless', !(await p.$('.member')) && !p.errs.length, p.errs.join('|'));
    await p.context().close();
  }

  // reveal styles (full motion): timing, skip, spotlight on the first speaker
  async function openMotion(url) {
    const ctx = await b.newContext({ viewport: { width: 1440, height: 900 }, reducedMotion: 'no-preference' }); const p = await ctx.newPage(); p.errs = [];
    p.on('pageerror', (e) => p.errs.push(e.message)); await p.goto(url); await p.waitForTimeout(200); return p;
  }
  const done = (p) => p.waitForFunction(() => !document.querySelector('.btn--primary').disabled, null, { timeout: 5000 });
  const base = { title: 'T', teams: [{ name: 'A', lead: 'LA', members: NAMES.slice(0, 13) }, { name: 'B', members: NAMES.slice(0, 7) }, { name: 'C', members: NAMES.slice(0, 6) }] };
  for (const mode of ['board', 'countdown', 'scatter']) {
    const p = await openMotion(variant('rev-' + mode, Object.assign({ reveal: mode }, base)));
    let t = Date.now(); await p.keyboard.press('Space'); await done(p); const first = Date.now() - t;
    check(mode + ': first draw 2.2–2.8 s (' + first + ')', first >= 2200 && first <= 2800, first);
    check(mode + ': board says its style', (await p.$eval('.board', (e) => e.dataset.reveal)) === mode, '');
    const st = await p.evaluate(() => ({ spin: document.querySelectorAll('.spin, .has-spin').length, lit: [...document.querySelectorAll('.member')].map((x) => x.classList.contains('is-speaking')) }));
    check(mode + ': clean end, first speaker lit', !st.spin && st.lit[0] && st.lit.filter(Boolean).length === 1, JSON.stringify(st));
    await p.waitForTimeout(1000);
    check(mode + ': spotlight dim ends', !(await p.$('.board.spot')), '');
    t = Date.now(); await p.keyboard.press('Space'); await done(p); const again = Date.now() - t;
    check(mode + ': shuffle again 1.3–1.8 s (' + again + ')', again >= 1300 && again <= 1800, again);
    t = Date.now(); await p.keyboard.press('Space'); await p.waitForTimeout(250); await p.keyboard.press('Space'); await done(p); const sk = Date.now() - t;
    check(mode + ': Space during the reveal skips to the end (' + sk + ')', sk < 600 && !(await p.$('.spin')) && !!(await p.$('.member.is-speaking')), sk);
    t = Date.now(); await p.keyboard.press('Space'); await p.waitForTimeout(250); await p.click('.board'); await done(p);
    check(mode + ': click during the reveal skips', Date.now() - t < 700 && !(await p.$('.spin')), Date.now() - t);
    check(mode + ': no errors', !p.errs.length, p.errs.join('|'));
    await p.context().close();
  }
  {
    const p = await openMotion(variant('rev-mix', base)); const seen = []; let prev = '';
    for (let i = 0; i < 6; i++) { await p.keyboard.press('Space'); await p.waitForTimeout(250); await p.keyboard.press('Space'); await done(p); seen.push(await p.$eval('.board', (e) => e.dataset.reveal)); }
    check('mix (default): styles vary, never the same twice in a row', new Set(seen).size >= 2 && seen.every((x, i) => i === 0 || x !== seen[i - 1]), seen.join(','));
    await p.context().close();
    const q = await openMotion(variant('rev-bad', Object.assign({ reveal: 'spin' }, base)));
    check('bad reveal value -> notice, still works', /isn’t a reveal style/.test(await q.innerText('body')) && !!(await q.$('.who')), '');
    await q.context().close();
  }

  // empty team name -> today's date
  {
    const p = await open(b, variant('noname', { title: 'T', teams: [{ name: '', members: ['a', 'b'] }, { members: ['c'] }, { name: 'Ops', members: ['d'] }] }), { width: 1440, height: 900 });
    const prep = await p.$$eval('.prep__name', (e) => e.map((x) => x.textContent));
    check('prepare: empty / missing name shows ' + date, prep[0] === date && prep[1] === date && prep[2] === 'Ops', JSON.stringify(prep));
    await p.keyboard.press('Space'); await p.waitForTimeout(500);
    const res = await p.$$eval('.col__name .txt', (e) => e.map((x) => x.textContent));
    check('result: date used as team name', res.filter((x) => x === date).length === 2, JSON.stringify(res));
    check('no errors', !p.errs.length, p.errs.join('|'));
    await p.context().close();
  }
  await b.close();
  console.log(`\n${total - fails}/${total} checks passed`);
  process.exit(fails ? 1 : 0);
})();
