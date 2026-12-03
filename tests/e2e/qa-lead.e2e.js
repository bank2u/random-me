/* Round-2 QA: team lead (R15) edge cases, lead highlight per CI, screenshots. Run: node tests/e2e/qa-lead.e2e.js */
const { chromium } = require('playwright');
const fs = require('fs'), path = require('path');
const APP = path.resolve(__dirname, '../../app');
const QA = process.env.QA_DIR || '/tmp/claude-0/-home-user-random-me/515d7991-579d-5a48-a0bb-808f44c7ca96/scratchpad/qa';
fs.mkdirSync(QA, { recursive: true });
const res = []; const check = (n, ok, d) => { res.push(ok); console.log((ok ? 'PASS ' : 'FAIL ') + n + (ok ? '' : '  -> ' + d)); };
const variant = (name, o) => { const d = path.join(QA, 'w-' + name); fs.rmSync(d, { recursive: true, force: true }); fs.cpSync(APP, d, { recursive: true }); fs.writeFileSync(d + '/config.js', 'window.APP_CONFIG=' + JSON.stringify(o)); return 'file://' + d + '/index.html'; };
const lum = (c) => { const v = c.map((x) => x / 255).map((x) => x <= .03928 ? x / 12.92 : Math.pow((x + .055) / 1.055, 2.4)); return .2126 * v[0] + .7152 * v[1] + .0722 * v[2]; };
const cr = (a, b) => { const l1 = lum(a), l2 = lum(b); return (Math.max(l1, l2) + .05) / (Math.min(l1, l2) + .05); };
const parse = (s) => { let m = s.match(/[\d.]+/g).map(Number); if (/^color\(/.test(s)) m = m.map((x, i) => i < 3 ? x * 255 : x); return m; };
const names = (p, n) => Array.from({ length: n }, (_, i) => p + ' ' + (i + 1));
let net = [];
async function open(b, url, vp = { width: 1440, height: 900 }) {
  const c = await b.newContext({ viewport: vp, deviceScaleFactor: 1, reducedMotion: 'reduce' }); const p = await c.newPage(); p.errors = [];
  await p.route('**/*', (r) => { const u = r.request().url(); if (/^(file|data|blob):/.test(u)) return r.continue(); net.push(u); r.abort(); });
  p.on('console', (m) => m.type() === 'error' && p.errors.push(m.text())); p.on('pageerror', (e) => p.errors.push(e.message));
  await p.goto(url); await p.waitForTimeout(120); return p;
}
const draws = (p) => p.$$eval('.board--result > .col', (cs) => cs.map((c) => ({ t: c.querySelector('.col__name').textContent.trim(), m: [...c.querySelectorAll('.member')].map((x) => ({ n: x.querySelector('.mname').textContent.trim(), l: x.classList.contains('is-lead') })) })));
const shuf = async (p) => { await p.mouse.click(2, 2); await p.keyboard.press('Space'); await p.waitForSelector('.board--result'); await p.waitForTimeout(150); };
(async () => {
  const b = await chromium.launch();
  // --- edge cases
  const cfg = { title: 'L', teams: [
    { name: 'A', lead: 'LA', members: ['LA', 'a1', 'a2', 'a3'] },        // lead listed
    { name: 'B', lead: 'LB', members: ['b1', 'b2'] },                    // lead not listed
    { name: 'C', lead: '  LC  ', members: ['c1', ' LC '] },              // whitespace
    { name: 'D', lead: 'LD', members: ['LD'] },                          // only the lead
    { name: 'E', members: ['e1', 'e2'] } ] };
  let p = await open(b, variant('edge', cfg));
  const tl = await p.$$eval('.tally > span', (e) => e.map((x) => x.innerText.replace(/\s+/g, '')).join(','));
  check('Lead: tally counts lead-not-in-members once (5 teams, 4+3+2+1+2 = 12 people)', /5teams.*12people/.test(tl), tl);
  check('Lead: prepare counts n/total include added lead (B shows 3/3)', await p.$$eval('.prep__count', (e) => e.map((x) => x.textContent.replace(/\s/g, '')).join(',')) === '4/4,3/3,2/2,1/1,2/2', await p.$$eval('.prep__count', (e) => e.map((x) => x.textContent).join(',')));
  const keys = []; let ok = true, why = '';
  for (let i = 0; i < 40 && ok; i++) {
    await shuf(p); const d = await draws(p);
    const byT = Object.fromEntries(d.map((x) => [x.t, x.m]));
    for (const [t, lead, all] of [['A', 'LA', ['LA', 'a1', 'a2', 'a3']], ['B', 'LB', ['LB', 'b1', 'b2']], ['C', 'LC', ['LC', 'c1']], ['D', 'LD', ['LD']]]) {
      const m = byT[t]; if (!m || m.length !== all.length || [...m.map((x) => x.n)].sort().join() !== [...all].sort().join() || m[m.length - 1].n !== lead || !m[m.length - 1].l || m.filter((x) => x.l).length !== 1) { ok = false; why = t + JSON.stringify(m); }
    }
    if (byT.E.some((x) => x.l)) { ok = false; why = 'E highlighted'; }
    keys.push(byT.A.slice(0, -1).map((x) => x.n).join());
    await p.keyboard.press('Escape');
  }
  check('Lead: 40 draws - lead last+highlighted once per team, no duplicates, whitespace trimmed, no-lead team untouched', ok, why);
  check('Lead: non-lead order still varies', new Set(keys).size >= 4, new Set(keys).size);
  // absent lead only
  await p.click('.who.is-lead:has-text("LA")'); const abs = await p.$eval('.who.is-lead:has-text("LA")', (e) => ({ p: e.getAttribute('aria-pressed'), bg: getComputedStyle(e).backgroundColor }));
  check('Lead: absent lead row is aria-pressed and toggleable', abs.p === 'true', JSON.stringify(abs));
  await shuf(p); let d = await draws(p); let A = d.find((x) => x.t === 'A');
  check('Lead: absent lead -> not drawn, no highlight, 3 others', A.m.length === 3 && !A.m.some((x) => x.n === 'LA' || x.l), JSON.stringify(A));
  await p.keyboard.press('Escape');
  // all others absent but lead present: team still drawn
  for (const n of ['a1', 'a2', 'a3']) await p.click(`.who:has-text("${n}")`);
  await p.click('.who.is-lead:has-text("LA")'); // restore lead
  await shuf(p); d = await draws(p); A = d.find((x) => x.t === 'A');
  check('Lead: team with only lead present still drawn', A && A.m.length === 1 && A.m[0].n === 'LA' && A.m[0].l, JSON.stringify(A));
  await p.keyboard.press('Escape');
  // lead absent, all others absent -> team skipped
  await p.click('.who.is-lead:has-text("LA")'); await p.mouse.click(2, 2);
  await shuf(p); d = await draws(p);
  check('Lead: whole team absent (incl. lead) skipped', !d.find((x) => x.t === 'A'), JSON.stringify(d.map((x) => x.t)));
  check('No console errors (lead edge)', !p.errors.length, p.errors.join('|')); await p.context().close();
  // invalid leads
  for (const [k, lead] of [['empty', ''], ['spaces', '   '], ['number', 5], ['obj', {}]]) {
    p = await open(b, variant('lead-' + k, { title: 'T', teams: [{ name: 'A', lead, members: ['x'] }] }));
    const t = await p.evaluate(() => document.body.innerText);
    const e = /needs a fix/.test(t); const usable = !!(await p.$('.who'));
    check('Lead invalid (' + k + ') -> error screen or tolerated, never blank', (e && /lead/.test(t)) || usable, t.slice(0, 120) + ' errs=' + p.errors.join('|'));
    console.log('   info: ' + k + ' => ' + (e ? 'error screen' : 'tolerated'));
    await p.context().close();
  }
  // --- CI highlight
  for (const [k, th] of Object.entries({ red: { primary: '#E4002B' }, blue: { primary: '#0B3D91' }, green: { primary: '#00A651' }, yellow: { primary: '#FFD100' }, 'red-white-bg': { primary: '#E4002B', background: '#FFFFFF' }, 'blue-dark-ink': { primary: '#0B3D91', secondary: '#000000', background: '#EAF0FA' } })) {
    p = await open(b, variant('ci-' + k, { title: 'CI ' + k, theme: th, teams: [{ name: 'Frontend', lead: 'Lead A', members: ['Lead A', 'x1', 'x2', 'x3'] }, { name: 'Backend', lead: 'Lead B', members: ['y1', 'y2', 'Lead B'] }, { name: 'Design', lead: 'Lead C', members: ['z1', 'Lead C'] }] }));
    for (const st of ['prepare', 'result']) {
      if (st === 'result') await shuf(p);
      const g = await p.evaluate((st) => { const L = document.querySelector(st === 'prepare' ? '.who.is-lead' : '.member.is-lead'); const N = document.querySelector(st === 'prepare' ? '.who:not(.is-lead)' : '.member:not(.is-lead)'); const cs = getComputedStyle(L); const nm = L.querySelector(st === 'prepare' ? '.who__name' : '.mname'); return { bg: cs.backgroundColor, img: cs.backgroundImage, shadow: cs.boxShadow, bl: cs.borderLeftWidth, nbg: getComputedStyle(N).backgroundColor, nshadow: getComputedStyle(N).boxShadow, ink: getComputedStyle(nm).color, page: getComputedStyle(document.body).backgroundColor, html: getComputedStyle(document.documentElement).backgroundColor }; }, st);
      const page = parse(/^rgba\(0, 0, 0, 0\)/.test(g.page) ? g.html : g.page);
      const bgc = parse(g.bg); const a = bgc[3] === undefined ? 1 : bgc[3];
      const eff = bgc.slice(0, 3).map((v, i) => v * a + page[i] * (1 - a));
      const ratioTint = cr(eff, page); // tint vs page (visibility)
      const dist = Math.max(...eff.map((v, i) => Math.abs(v - page[i])));
      const nameC = cr(parse(g.ink), eff);
      const visible = dist >= 6 || /inset/.test(g.shadow) || /gradient/.test(g.img);
      check(`CI ${k} ${st}: lead tint visible (max channel delta ${dist.toFixed(0)}, tick=${/inset/.test(g.shadow) || /gradient/.test(g.img)})`, visible && g.nbg !== g.bg, JSON.stringify(g));
      check(`CI ${k} ${st}: lead tint subtle (delta <= 60) and name contrast on tint ${nameC.toFixed(1)} >= 4.5`, dist <= 60 && nameC >= 4.5, dist + ' ' + nameC);
      await p.screenshot({ path: path.join(QA, `lead-ci-${k}-${st}.png`) });
    }
    check('No console errors CI lead ' + k, !p.errors.length, p.errors.join('|')); await p.context().close();
  }
  // --- layouts with leads
  const mixed = (pfx, n) => Array.from({ length: n }, (_, i) => i % 3 === 1 ? ['สมชาย', 'ปิยะ', 'ณัฐวุฒิ ศรีสุวรรณ', 'อนันต์', 'Marta Kowalska', 'Emily Carter'][i % 6] + ' ' + i : pfx + ' Name' + i);
  const sc = { '3x30-lead': [{ name: 'Frontend', lead: 'FE Name0', members: mixed('FE', 15) }, { name: 'Backend', lead: 'Lead Outside Members', members: mixed('BE', 8) }, { name: 'Design & Research', lead: 'DR Name3', members: mixed('DR', 7) }],
    '1x15-lead': [{ name: 'Platform', lead: 'Emily Carter', members: ['Emily Carter', 'Priya Raman', 'Marta Kowalska', 'ณัฐวุฒิ ศรีสุวรรณวงศ์', 'ธีรเดช', 'กมลวรรณ', 'Lucas Moreau', 'อรอุมา', 'วีระยุทธ', 'Hana Sato', 'ภาณุพงศ์', 'ศิริพร', 'Tom Nguyen', 'สมชาย', 'อนันต์'] }],
    '1x15-plain': [{ name: 'Platform', members: ['Emily Carter', 'Priya Raman', 'Marta Kowalska', 'ณัฐวุฒิ ศรีสุวรรณวงศ์', 'ธีรเดช', 'กมลวรรณ', 'Lucas Moreau', 'อรอุมา', 'วีระยุทธ', 'Hana Sato', 'ภาณุพงศ์', 'ศิริพร', 'Tom Nguyen', 'สมชาย', 'อนันต์'] }],
    '1x15-ascii': [{ name: 'Platform', members: names('P Name', 15) }] };
  for (const [k, teams] of Object.entries(sc)) for (const [w, h] of [[1440, 900], [1024, 768], [390, 844]]) {
    p = await open(b, variant('lay-' + k, { title: 'Weekly report order', subtitle: 'Product team sync', theme: { primary: '#D6401A' }, teams }), { width: w, height: h });
    const m = () => p.evaluate(() => { const de = document.documentElement; const mid = []; document.querySelectorAll('.mname .txt,.who__name').forEach((e) => { const r = document.createRange(); r.selectNodeContents(e); const rs = [...r.getClientRects()]; /* mid-word break heuristic: single token split over >1 line */ const t = e.textContent.trim(); if (rs.length > 1 && !/\s/.test(t.replace(/\(absent\)/, '').trim())) mid.push(t); }); return { sh: de.scrollHeight, ih: innerHeight, sw: de.scrollWidth, iw: innerWidth, mid }; });
    for (const st of ['prepare', 'result']) {
      if (st === 'result') await shuf(p); await p.waitForTimeout(300);
      const r = await m(); const tag = `${k}-${w}-${st}`;
      check(`Layout ${tag}: no horizontal overflow`, r.sw <= r.iw, JSON.stringify(r));
      if (w >= 1024 && !k.startsWith('1x15-ascii')) check(`Layout ${tag}: fits without vertical scroll`, r.sh <= r.ih + 2, `scrollH=${r.sh} innerH=${r.ih}`);
      check(`Layout ${tag}: no single-word mid-word breaks`, !r.mid.length, r.mid.join(','));
      await p.screenshot({ path: path.join(QA, `R2-${tag}.png`) });
    }
    check(`No console errors ${k}-${w}`, !p.errors.length, p.errors.join('|')); await p.context().close();
  }
  await b.close();
  check('No network attempts', !net.length, net.join(','));
  console.log(res.filter(Boolean).length + '/' + res.length); process.exit(res.every(Boolean) ? 0 : 1);
})().catch((e) => { console.error('SCRIPT ERROR', e); process.exit(2); });
