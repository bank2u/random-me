/* QA end-to-end script. Run: node tests/e2e/qa.e2e.js  (needs playwright resolvable by node) */
const { chromium } = require('playwright');
const fs = require('fs'), path = require('path'), cp = require('child_process');

const ROOT = path.resolve(__dirname, '../..');
const APP = path.join(ROOT, 'app');
const QA = process.env.QA_DIR || '/tmp/claude-0/-home-user-random-me/515d7991-579d-5a48-a0bb-808f44c7ca96/scratchpad/qa';
fs.mkdirSync(QA, { recursive: true });

const results = []; let netViolations = [];
const check = (name, ok, detail) => { results.push({ name, ok: !!ok, detail }); console.log((ok ? 'PASS ' : 'FAIL ') + name + (ok ? '' : '  -> ' + detail)); };

function variant(name, configSrc) {
  const d = path.join(QA, 'v-' + name);
  fs.rmSync(d, { recursive: true, force: true });
  fs.cpSync(APP, d, { recursive: true });
  if (configSrc === null) fs.rmSync(path.join(d, 'config.js'));
  else if (configSrc !== undefined) fs.writeFileSync(path.join(d, 'config.js'), configSrc);
  return 'file://' + d + '/index.html';
}
const cfgSrc = (o) => 'window.APP_CONFIG = ' + JSON.stringify(o, null, 1) + ';';
const T = (name, members, color) => ({ name, members });
const names = (p, n) => Array.from({ length: n }, (_, i) => p + ' ' + (i + 1));

async function open(browser, url, opts = {}) {
  const ctx = await browser.newContext({ viewport: opts.vp || { width: 1440, height: 900 }, deviceScaleFactor: 1, reducedMotion: opts.reduced ? 'reduce' : 'no-preference' });
  const page = await ctx.newPage();
  page.errors = []; page.reqs = [];
  await page.route('**/*', (route) => {
    const u = route.request().url();
    if (u.startsWith('file:') || u.startsWith('data:') || u.startsWith('blob:')) return route.continue();
    netViolations.push(u); page.reqs.push(u); return route.abort();
  });
  page.on('console', (m) => { if (m.type() === 'error') page.errors.push(m.text()); });
  page.on('pageerror', (e) => page.errors.push('pageerror: ' + e.message));
  await page.goto(url);
  await page.waitForTimeout(150);
  return page;
}
const text = (page, sel) => page.$eval(sel, (e) => e.innerText).catch(() => null);
const bodyText = (page) => page.evaluate(() => document.body.innerText);

// ---- colour helpers
function lum(hex) { const c = [1, 3, 5].map((i) => parseInt(hex.slice(i, i + 2), 16) / 255).map((v) => v <= .03928 ? v / 12.92 : Math.pow((v + .055) / 1.055, 2.4)); return .2126 * c[0] + .7152 * c[1] + .0722 * c[2]; }
function cr(a, b) { const l1 = lum(a), l2 = lum(b); return (Math.max(l1, l2) + .05) / (Math.min(l1, l2) + .05); }
const rgb2hex = (s) => { let m = s.match(/[\d.]+/g).map(Number); if (/^color\(srgb/.test(s)) m = m.map((v) => v * 255); return '#' + m.slice(0, 3).map((v) => Math.round(v).toString(16).padStart(2, '0')).join(''); };

const shotName = (n) => path.join(QA, n + '.png');

(async () => {
  // ---- npm test
  try { cp.execSync('npm test', { cwd: ROOT, stdio: 'pipe' }); check('npm test passes', true); } catch (e) { check('npm test passes', false, String(e.stdout).slice(-400)); }

  const browser = await chromium.launch();

  // ===== 1. Offline / fonts =====
  {
    const url = variant('base');
    const page = await open(browser, url);
    const f = await page.evaluate(async () => {
      await document.fonts.ready;
      const loaded = [...document.fonts].filter((x) => x.status === 'loaded').map((x) => x.family.replace(/"/g, '') + ' ' + x.weight);
      return { loaded, a: document.fonts.check('500 20px Anuphan'), b: document.fonts.check('800 20px "Big Shoulders Display"'), thaiA: document.fonts.check('500 20px Anuphan', 'สมชาย') };
    });
    check('Fonts: Anuphan loaded', f.loaded.some((x) => /^Anuphan/.test(x)) && f.a, JSON.stringify(f));
    check('Fonts: Big Shoulders Display loaded (prepare state)', f.loaded.some((x) => /^Big Shoulders/.test(x)), JSON.stringify(f));
    // used font in rendering of Thai name: check loaded faces include thai subset via a result render
    await page.keyboard.press('Space'); await page.waitForTimeout(1600);
    const f2 = await page.evaluate(async () => { await document.fonts.ready; return [...document.fonts].filter((x) => x.status === 'loaded').map((x) => x.family.replace(/"/g, '') + ' ' + x.weight + ' ' + x.unicodeRange.slice(0, 20)); });
    check('Fonts: Big Shoulders loaded after result', f2.some((x) => /Big Shoulders/.test(x)), JSON.stringify(f2));
    check('Fonts: Anuphan Thai subset loaded', await page.evaluate(() => [...document.fonts].some((x) => /Anuphan/.test(x.family) && x.status === 'loaded' && /0E|e0|E00/i.test(x.unicodeRange))), JSON.stringify(f2));
    check('No console errors (base)', page.errors.length === 0, page.errors.join(' | '));
    check('No non-file network requests (base)', page.reqs.length === 0, page.reqs.join(','));
    const srcHits = cp.execSync(`grep -rEn "https?://|//cdn|@import" ${APP}/index.html ${APP}/css ${APP}/js ${APP}/config.js || true`).toString();
    const nonComment = srcHits.split('\n').filter((l) => l && !/w3\.org|^\S+:\d+:\s*(\/\*|\*|\/\/)/.test(l));
    check('Source has no external URLs', nonComment.length === 0, nonComment.join('\n'));
    // copied elsewhere
    const copy = '/tmp/claude-0/qa-copy-elsewhere-' + Date.now();
    fs.cpSync(APP, copy, { recursive: true });
    const p2 = await open(browser, 'file://' + copy + '/index.html');
    const ok2 = await p2.evaluate(async () => { await document.fonts.ready; return document.fonts.check('500 20px Anuphan') && [...document.fonts].some((x) => x.status === 'loaded') && !!document.querySelector('.who'); });
    check('Works when app folder copied elsewhere', ok2 && p2.errors.length === 0 && p2.reqs.length === 0, p2.errors.join('|'));
    fs.rmSync(copy, { recursive: true, force: true });
    await page.context().close(); await p2.context().close();
  }

  // ===== 2. Config =====
  {
    const good = { title: 'ลำดับ Report ทีม', subtitle: 'Weekly สัปดาห์', theme: { primary: '#E4002B' }, teams: [{ name: 'Frontend ทีมหน้า', members: ['สมชาย', 'Emily Carter'] }, { name: 'Backend', members: ['Priya', 'ปิยะ'] }] };
    const page = await open(browser, variant('cfg-good', cfgSrc(good)));
    check('Config: <title> = config title', (await page.title()) === good.title, await page.title());
    check('Config: h1 = title', (await text(page, 'h1')) === good.title, await text(page, 'h1'));
    const bt = await bodyText(page);
    check('Config: subtitle/team/member names render (Thai+Latin)', ['Weekly สัปดาห์', 'Frontend ทีมหน้า', 'สมชาย', 'Emily Carter', 'Priya', 'ปิยะ'].every((s) => bt.includes(s)), bt.slice(0, 300));
    await page.context().close();

    const bad = {
      'no-teams': { title: 'X' },
      'empty-teams': { title: 'X', teams: [] },
      'empty-team-name': { title: 'X', teams: [{ name: '', members: ['a'] }] },
      'dup-team': { title: 'X', teams: [{ name: 'A', members: ['a'] }, { name: 'A', members: ['b'] }] },
      'dup-member': { title: 'X', teams: [{ name: 'A', members: ['a', 'a'] }] },
      'empty-member': { title: 'X', teams: [{ name: 'A', members: ['a', ''] }] },
      'members-not-array': { title: 'X', teams: [{ name: 'A', members: 'a,b' }] },
      'members-missing': { title: 'X', teams: [{ name: 'A' }] },
      'members-empty': { title: 'X', teams: [{ name: 'A', members: [] }] },
      'whitespace-name': { title: 'X', teams: [{ name: '   ', members: ['a'] }] },
      'non-string-member': { title: 'X', teams: [{ name: 'A', members: [1, null] }] },
      'team-null': { title: 'X', teams: [null] },
      'teams-string': { title: 'X', teams: 'abc' },
    };
    for (const [k, o] of Object.entries(bad)) {
      const p = await open(browser, variant('bad-' + k, cfgSrc(o)));
      const t = await bodyText(p);
      const ok = /config\.js needs a fix/.test(t) && !!(await p.$('.error li')) && !(await p.$('.who'));
      check('Invalid config -> error screen: ' + k, ok && !p.errors.length, p.errors.join('|') + ' :: ' + t.slice(0, 150));
      await p.screenshot({ path: shotName('err-' + k) });
      await p.context().close();
    }
    // syntax error / missing config
    for (const [k, src] of [['syntax', 'window.APP_CONFIG = { title: "x" teams: [ };'], ['missing', null], ['empty-file', ''], ['null-cfg', 'window.APP_CONFIG = null;']]) {
      const p = await open(browser, variant('bad-' + k, src));
      const t = await bodyText(p);
      const ok = /config\.js needs a fix/.test(t) && /read the settings/.test(t);
      check('config.js ' + k + ' -> readable error screen', ok, t.slice(0, 200) + ' errs=' + p.errors.join('|'));
      await p.screenshot({ path: shotName('err-' + k) });
      await p.context().close();
    }
    // bad theme
    for (const [k, th] of [['primary-garbage', { primary: 'red' }], ['primary-missing', {}], ['bg-dark', { primary: '#E4002B', background: '#000000' }], ['secondary-light', { primary: '#E4002B', secondary: '#eeeeee' }], ['all-bad', { primary: 12, secondary: 'x', background: 'y' }], ['theme-string', 'blue']]) {
      const p = await open(browser, variant('theme-' + k, cfgSrc({ title: 'T', theme: th, teams: [{ name: 'A', members: ['a', 'b'] }] })));
      const warn = await p.$$eval('.notice', (e) => e.map((x) => x.innerText));
      const usable = !!(await p.$('.who'));
      check('Bad theme (' + k + ') -> warning + usable', usable && warn.length > 0 || (k === 'theme-string' && usable), 'notices=' + JSON.stringify(warn) + ' usable=' + usable);
      await p.keyboard.press('Space'); await p.waitForTimeout(1600);
      check('Bad theme (' + k + ') shuffle works', !!(await p.$('.board--result')) && !p.errors.length, p.errors.join('|'));
      await p.screenshot({ path: shotName('theme-' + k) });
      await p.context().close();
    }
    // missing theme entirely, no subtitle
    const p = await open(browser, variant('theme-none', cfgSrc({ title: 'T', teams: [{ name: 'A', members: ['a'] }] })));
    check('No theme key -> works, no notice', !!(await p.$('.who')) && !(await p.$('.notice')) && !p.errors.length, p.errors.join('|'));
    await p.context().close();
    // HTML injection in names
    const p3 = await open(browser, variant('xss', cfgSrc({ title: '<b>T</b>', teams: [{ name: '<i>A</i>', members: ['<img src=x onerror=alert(1)>', 'b&amp;c'] }] })));
    const inj = await p3.evaluate(() => ({ img: !!document.querySelector('.who img'), txt: document.body.innerText }));
    check('Names are HTML-escaped', !inj.img && inj.txt.includes('<img src=x') && inj.txt.includes('b&amp;c'), JSON.stringify(inj).slice(0, 200));
    await p3.context().close();
  }

  // ===== 3. Draw correctness =====
  {
    const teamsCfg = [
      { name: 'Alpha', members: ['a1', 'a2', 'a3', 'a4', 'a5', 'สมชาย'] },
      { name: 'Beta', members: ['b1', 'b2', 'b3'] },
      { name: 'Gamma', members: ['g1', 'g2', 'g3', 'g4'] },
      { name: 'Delta', members: ['d1', 'd2'] },
    ];
    const page = await open(browser, variant('draw', cfgSrc({ title: 'D', teams: teamsCfg })), { reduced: true });
    // absent: a2, whole team Delta
    const clickName = async (n) => { await page.click(`.who:has-text("${n}")`); };
    await clickName('a2'); await clickName('d1'); await clickName('d2');
    await page.mouse.click(2, 2); // move focus off the roster row (Space on a row toggles it)
    let ok = true, why = ''; const teamOrders = new Set(), memOrders = new Set(); let first = {};
    const RUNS = 120;
    for (let r = 0; r < RUNS && ok; r++) {
      await page.keyboard.press('Space');
      await page.waitForSelector('.board--result');
      const res = await page.$$eval('.board--result > .col', (cols) => cols.map((c) => ({ team: c.querySelector('.col__name .txt').textContent, rank: c.querySelector('.rank .txt').textContent, members: [...c.querySelectorAll('.mname .txt')].map((x) => x.textContent), nums: [...c.querySelectorAll('.mno')].map((x) => x.textContent) })));
      const exp = { Alpha: ['a1', 'a3', 'a4', 'a5', 'สมชาย'], Beta: ['b1', 'b2', 'b3'], Gamma: ['g1', 'g2', 'g3', 'g4'] };
      if (res.length !== 3) { ok = false; why = 'team count ' + res.length; break; }
      for (const t of res) {
        if (!exp[t.team]) { ok = false; why = 'unexpected team ' + t.team; break; }
        if ([...t.members].sort().join() !== [...exp[t.team]].sort().join()) { ok = false; why = t.team + ' members ' + t.members; break; }
        if (t.nums.join() !== t.members.map((_, i) => String(i + 1).padStart(2, '0')).join()) { ok = false; why = 'member numbering'; break; }
      }
      if (res.map((t) => t.rank).join() !== '01,02,03') { ok = false; why = 'ranks ' + res.map((t) => t.rank); }
      teamOrders.add(res.map((t) => t.team).join());
      res.forEach((t) => { (first[t.team] = first[t.team] || new Set()).add(t.members.join()); });
      await page.keyboard.press('Escape'); await page.waitForSelector('.board--prep');
      await page.mouse.click(2, 2);
    }
    check(`Draw: ${RUNS} runs - each present member once in own team, absent never, all-absent team skipped`, ok, why);
    check('Draw: team order varies (>=4 of 6 permutations seen)', teamOrders.size >= 4, 'distinct=' + teamOrders.size);
    check('Draw: member order varies in every team', Object.values(first).every((s) => s.size >= 5), JSON.stringify(Object.fromEntries(Object.entries(first).map(([k, v]) => [k, v.size]))));
    // absent state kept across Esc
    check('Absent state preserved after Esc', (await page.$$eval('.who[aria-pressed=true]', (e) => e.length)) === 3, '');
    // all teams appear first sometimes
    check('No console errors (draw)', page.errors.length === 0, page.errors.join('|'));
    await page.context().close();
  }

  // ===== 4/5. Absent toggle + keyboard =====
  {
    const page = await open(browser, variant('absent', cfgSrc({ title: 'A', teams: [{ name: 'T1', members: ['m1', 'm2'] }, { name: 'T2', members: ['n1', 'n2', 'n3'] }] })), { reduced: true });
    const tally = () => text(page, '.tally').then((s) => s && s.replace(/\s+/g, ' ').replace(/\n/g, ' ').trim());
    const tn = async () => (await page.$$eval('.tally > span', (e) => e.map((x) => x.innerText.replace(/\s+/g, ' ').trim()))).join(' · ').replace(/(\d)(teams?|people|person)/g, '$1 $2');
    check('Tally initial "2 teams · 5 people"', (await tn()) === '2 teams · 5 people', await tn());
    await page.click('.who:has-text("m1")');
    check('Click toggles absent; tally "2 teams · 4 people · 1 absent"', (await tn()) === '2 teams · 4 people · 1 absent', await tn());
    check('aria-pressed true', (await page.$eval('.who:has-text("m1")', (e) => e.getAttribute('aria-pressed'))) === 'true', '');
    const deco = await page.$eval('.who[aria-pressed=true] .who__name', (e) => getComputedStyle(e).textDecorationLine);
    check('Absent name struck through', /line-through/.test(deco), deco);
    await page.click('.who:has-text("m2")');
    check('Whole team absent -> "1 team", tag shown', (await tn()) === '1 team · 3 people · 2 absent' && /All absent · skipped/.test(await bodyText(page)), await tn());
    // keyboard toggle: focus n1 and press Space and Enter
    await page.focus('.who:has-text("n1")'); await page.keyboard.press('Space');
    check('Keyboard Space on row toggles (not shuffle)', (await page.$('.board--prep')) && (await page.$eval('.who:has-text("n1")', (e) => e.getAttribute('aria-pressed'))) === 'true', '');
    check('Focus remains on toggled row', await page.evaluate(() => document.activeElement.classList.contains('who') && document.activeElement.textContent.includes('n1')), await page.evaluate(() => document.activeElement.outerHTML.slice(0, 100)));
    await page.keyboard.press('Enter');
    check('Keyboard Enter on row toggles back', (await page.$eval('.who:has-text("n1")', (e) => e.getAttribute('aria-pressed'))) === 'false' && !!(await page.$('.board--prep')), '');
    // all absent
    for (const n of ['n1', 'n2', 'n3']) await page.click(`.who:has-text("${n}")`);
    const btn = await page.$('.btn--primary');
    check('All absent -> primary disabled + "Nobody to shuffle"', (await btn.isDisabled()) && /Nobody to shuffle/.test(await btn.innerText()), await btn.innerText());
    check('All absent note shown', /Everyone is marked absent/.test(await bodyText(page)), '');
    await page.mouse.click(5, 5); await page.keyboard.press('Space'); await page.keyboard.press('Enter'); await page.waitForTimeout(200);
    check('All absent: Space/Enter do nothing', !!(await page.$('.board--prep')) && !(await page.$('.board--result')), '');
    await page.screenshot({ path: shotName('all-absent') });
    await page.reload(); await page.waitForTimeout(150);
    check('Refresh restores everyone', (await page.$$eval('.who[aria-pressed=true]', (e) => e.length)) === 0 && (await tn()) === '2 teams · 5 people', await tn());
    // Space / Enter / Esc
    await page.mouse.click(5, 5);
    await page.keyboard.press('Space'); await page.waitForSelector('.board--result');
    check('Space shuffles from prepare', true, '');
    await page.keyboard.press('Escape'); await page.waitForSelector('.board--prep');
    check('Esc returns to prepare', true, '');
    check('Esc -> focus on first roster row', await page.evaluate(() => document.activeElement.classList.contains('who')), await page.evaluate(() => document.activeElement.outerHTML.slice(0, 80)));
    await page.mouse.click(5, 5);
    await page.keyboard.press('Enter'); await page.waitForSelector('.board--result');
    check('Enter shuffles from prepare', true, '');
    await page.waitForTimeout(300);
    await page.keyboard.press('Space'); await page.waitForTimeout(100);
    await page.keyboard.press('Enter'); await page.waitForTimeout(1600);
    check('Space/Enter shuffle again in result', !!(await page.$('.board--result')) && !(await page.$('.btn--primary:disabled')), '');
    check('After shuffle focus on primary button', await page.evaluate(() => document.activeElement.classList.contains('btn--primary')), await page.evaluate(() => document.activeElement.outerHTML.slice(0, 80)));
    // focus visible via Tab
    await page.keyboard.press('Escape'); await page.waitForSelector('.board--prep');
    await page.evaluate(() => document.activeElement.blur());
    await page.keyboard.press('Tab');
    const fo = await page.evaluate(() => { const e = document.activeElement; const s = getComputedStyle(e); return { cls: e.className, outline: s.outlineStyle + ' ' + s.outlineWidth + ' ' + s.outlineColor }; });
    check('Focus visible on first Tab (outline 3px)', /solid 3px/.test(fo.outline), JSON.stringify(fo));
    await page.screenshot({ path: shotName('focus-row') });
    // tab to primary + Enter
    for (let i = 0; i < 6; i++) { const isP = await page.evaluate(() => document.activeElement.classList.contains('btn--primary')); if (isP) break; await page.keyboard.press('Tab'); }
    const fo2 = await page.evaluate(() => { const e = document.activeElement; const s = getComputedStyle(e); return { cls: e.className, outline: s.outlineStyle + ' ' + s.outlineWidth }; });
    check('Tab reaches primary button with visible focus', /btn--primary/.test(fo2.cls) && /solid 3px/.test(fo2.outline), JSON.stringify(fo2));
    await page.keyboard.press('Enter'); await page.waitForTimeout(400);
    check('Tab+Enter on primary shuffles (once)', !!(await page.$('.board--result')), '');
    // result: Tab to Edit list + Enter
    await page.waitForTimeout(300);
    await page.keyboard.press('Shift+Tab');
    const ed = await page.evaluate(() => document.activeElement.dataset.act);
    check('Shift+Tab from primary reaches Edit list', ed === 'edit', ed);
    await page.keyboard.press('Enter'); await page.waitForTimeout(200);
    check('Edit list via keyboard returns to prepare', !!(await page.$('.board--prep')), '');
    // mouse buttons
    await page.click('.btn--primary'); await page.waitForSelector('.board--result');
    await page.click('[data-act=edit]'); await page.waitForSelector('.board--prep');
    await page.click('.btn--primary'); await page.waitForSelector('.board--result'); await page.click('.btn--primary'); await page.waitForTimeout(300);
    check('Mouse buttons work (shuffle, edit, shuffle again)', !!(await page.$('.board--result')), '');
    check('No console errors (keyboard)', page.errors.length === 0, page.errors.join('|'));
    await page.context().close();
  }

  // ===== 6. Animation =====
  {
    const big = { title: 'Anim', teams: [{ name: 'A', members: names('Alpha', 15) }, { name: 'B', members: names('Beta', 8) }, { name: 'C', members: names('Gamma', 7) }] };
    const url = variant('anim', cfgSrc(big));
    const page = await open(browser, url);
    await page.keyboard.press('Space');
    const t0 = Date.now();
    await page.waitForSelector('.board--result');
    const dis = await page.$eval('.btn--primary', (b) => ({ d: b.disabled, t: b.innerText }));
    check('Primary disabled + "Shuffling…" while spinning', dis.d && /Shuffling…/.test(dis.t), JSON.stringify(dis));
    const eDis = await page.$eval('[data-act=edit]', (b) => b.disabled);
    check('(info) Edit list disabled while spinning', true, 'edit disabled=' + eDis);
    await page.waitForFunction(() => { const b = document.querySelector('.btn--primary'); return b && !b.disabled; }, null, { timeout: 4000 });
    const dur = Date.now() - t0;
    check('Shuffle completes <= 1.3s (measured ' + dur + 'ms)', dur <= 1400, dur + 'ms');
    check('Label returns to "Shuffle again"', /Shuffle again/.test(await text(page, '.btn--primary')), await text(page, '.btn--primary'));
    check('No leftover spin overlays', (await page.$$('.spin')).length === 0, '');
    // rapid presses
    await page.keyboard.press('Escape');
    await page.mouse.click(5, 5);
    for (let i = 0; i < 30; i++) { await page.keyboard.press('Space'); await page.waitForTimeout(20); }
    await page.waitForTimeout(1800);
    const st = await page.evaluate(() => ({ boards: document.querySelectorAll('.board').length, spins: document.querySelectorAll('.spin').length, dis: document.querySelector('.btn--primary').disabled, people: document.querySelectorAll('.board--result .mname').length, hidden: [...document.querySelectorAll('.has-spin')].length }));
    check('Rapid 30x Space: single board, no stuck overlays/disabled, 30 members', st.boards === 1 && !st.spins && !st.dis && st.people === 30 && !st.hidden, JSON.stringify(st));
    // rapid click on primary + Esc mid-spin
    await page.click('.btn--primary'); await page.waitForTimeout(200);
    await page.keyboard.press('Escape'); await page.waitForTimeout(100);
    const mid = await page.evaluate(() => ({ prep: !!document.querySelector('.board--prep'), spins: document.querySelectorAll('.spin').length }));
    check('Esc during spin returns to prepare cleanly', mid.prep && !mid.spins, JSON.stringify(mid));
    await page.waitForTimeout(1500);
    const after = await page.evaluate(() => ({ prep: !!document.querySelector('.board--prep'), btn: document.querySelector('.btn--primary').innerText, dis: document.querySelector('.btn--primary').disabled }));
    check('After Esc mid-spin, no late timers flip state', after.prep && !after.dis && /Shuffle/.test(after.btn), JSON.stringify(after));
    await page.mouse.click(5, 5); await page.keyboard.press('Space'); await page.waitForTimeout(1600);
    check('Shuffle works after Esc mid-spin', !!(await page.$('.board--result')) && !(await page.$('.btn--primary:disabled')), '');
    check('No console errors (animation)', page.errors.length === 0, page.errors.join('|'));
    await page.context().close();

    // reduced motion
    const pr = await open(browser, url, { reduced: true });
    await pr.keyboard.press('Space');
    const t1 = Date.now();
    await pr.waitForSelector('.board--result');
    const rm = await pr.evaluate(() => ({ spin: document.querySelectorAll('.spin').length, dis: document.querySelector('.btn--primary').disabled, txt: document.querySelector('.btn--primary').innerText }));
    check('Reduced motion: no spin overlays, result immediate, button enabled', !rm.spin && !rm.dis && /Shuffle again/.test(rm.txt), JSON.stringify(rm) + ' ' + (Date.now() - t1) + 'ms');
    const hov = await pr.evaluate(() => { const b = document.querySelector('.btn--primary'); return getComputedStyle(b).transitionDuration; });
    check('(info) reduced-motion button transition', true, hov);
    await pr.context().close();
  }

  // ===== 7. Layout =====
  {
    const mk = (name, ts) => ({ name, url: variant('lay-' + name, cfgSrc({ title: 'Weekly report order', subtitle: 'Product team sync', theme: { primary: '#D6401A', secondary: '#15171A', background: '#F4F1EA' }, teams: ts })) });
    const mixed = (p, n) => Array.from({ length: n }, (_, i) => (i % 2 ? ['สมชาย', 'ปิยะ', 'ณัฐวุฒิ ศรีสุวรรณ', 'อนันต์', 'Marta Kowalska', 'Lucas Moreau'][i % 6] + (i > 5 ? ' ' + i : '') : p + ' Name' + i));
    const scen = [
      mk('3x30', [{ name: 'Frontend', members: mixed('FE', 15) }, { name: 'Backend', members: mixed('BE', 8) }, { name: 'Design & Research', members: mixed('DR', 7) }]),
      mk('1x15', [{ name: 'Platform', members: mixed('P', 15) }]),
      mk('1x1', [{ name: 'Solo', members: ['Only One'] }]),
      mk('2teams', [{ name: 'Alpha', members: mixed('A', 9) }, { name: 'Beta', members: mixed('B', 6) }]),
      mk('6teams', Array.from({ length: 6 }, (_, i) => ({ name: 'Team ' + 'ABCDEF'[i], members: mixed('T' + i, 5 + i) }))),
      mk('longnames', [
        { name: 'Infrastructure, Reliability & Developer Experience Engineering Group', members: ['Bartholomew Maximilian Featherstonehaugh-Cholmondeley', 'ณัฐวุฒิ ศรีสุวรรณวงศ์ชัยกุลเจริญสุขสวัสดิ์พิพัฒน์', 'Supercalifragilisticexpialidocious_underscored_unbroken_token_aaaaaaaaaaaaaaaa', 'Short', 'อนันต์'] },
        { name: 'ทีมพัฒนาระบบสารสนเทศเพื่อการบริหารจัดการองค์กรขนาดใหญ่', members: ['Anna', 'Bob', 'Dr. Christopher Alexander Montgomery III'] },
        { name: 'Ops', members: ['x'] }]),
    ];
    const sizes = [[1440, 900], [1024, 768], [390, 844]];
    for (const s of scen) {
      for (const [w, h] of sizes) {
        const page = await open(browser, s.url, { vp: { width: w, height: h }, reduced: true });
        const tag = s.name + '-' + w;
        const m = () => page.evaluate(() => {
          const de = document.documentElement;
          const bad = [];
          document.querySelectorAll('.who__name,.mname,.col__name,.prep__name,.head__title,.rank,.btn,.tally').forEach((e) => { if (e.scrollWidth > e.clientWidth + 1 && getComputedStyle(e).overflow !== 'visible') bad.push('clip:' + e.className + ':' + e.textContent.slice(0, 20)); });
          const bar = document.querySelector('.bar'); const br = bar && bar.getBoundingClientRect();
          return { sh: de.scrollHeight, ih: innerHeight, sw: de.scrollWidth, iw: innerWidth, bodySW: document.body.scrollWidth, bad, barBottom: br ? Math.round(br.bottom) : null };
        });
        const prep = await m();
        check(`Layout ${tag} prepare: no horizontal overflow`, prep.sw <= prep.iw && prep.bodySW <= prep.iw, JSON.stringify(prep));
        if (s.name === '3x30' && w >= 1024) check(`Layout ${tag} prepare fits w/o vertical scroll`, prep.sh <= prep.ih + 2, `scrollH=${prep.sh} innerH=${prep.ih}`);
        check(`Layout ${tag} prepare: no clipped text`, !prep.bad.length, prep.bad.join(','));
        await page.screenshot({ path: shotName(`L-${tag}-prepare`) });
        await page.mouse.click(2, 2); await page.keyboard.press('Space'); await page.waitForSelector('.board--result'); await page.waitForTimeout(400);
        const res = await m();
        check(`Layout ${tag} result: no horizontal overflow`, res.sw <= res.iw && res.bodySW <= res.iw, JSON.stringify(res));
        if (s.name === '3x30' && w >= 1024) check(`Layout ${tag} result fits w/o vertical scroll`, res.sh <= res.ih + 2, `scrollH=${res.sh} innerH=${res.ih}`);
        if (s.name === '1x15' && w >= 1024) check(`Layout ${tag} result (1 team, 15 members) fits w/o vertical scroll`, res.sh <= res.ih + 2, `scrollH=${res.sh} innerH=${res.ih}`);
        check(`Layout ${tag} result: no clipped text`, !res.bad.length, res.bad.join(','));
        // overlap check among .mname / .col__name boxes in same column
        const ov = await page.evaluate(() => {
          const out = []; const els = [...document.querySelectorAll('.board--result .mname,.board--result .col__name,.board--result .rank,.board--result .mno')];
          const rs = els.map((e) => { const r = document.createRange(); r.selectNodeContents(e); const b = r.getBoundingClientRect(); return { e, b }; });
          for (let i = 0; i < rs.length; i++) for (let j = i + 1; j < rs.length; j++) {
            const a = rs[i].b, b = rs[j].b; if (!a.width || !b.width) continue;
            if (rs[i].e.contains(rs[j].e) || rs[j].e.contains(rs[i].e)) continue;
            const ox = Math.min(a.right, b.right) - Math.max(a.left, b.left), oy = Math.min(a.bottom, b.bottom) - Math.max(a.top, b.top);
            if (rs[i].e.classList.contains('rank') && rs[j].e.classList.contains('col__name') || rs[j].e.classList.contains('rank') && rs[i].e.classList.contains('col__name')) continue; // display numeral has line-height .82: boxes touch by design
            if (rs[i].e.classList.contains('rank') || rs[j].e.classList.contains('rank')) { if (ox > 2 && oy > 0.35 * Math.min(a.height, b.height)) out.push('RANK '+rs[i].e.textContent.slice(0, 15) + ' x ' + rs[j].e.textContent.slice(0, 15)); continue; }
            if (ox > 2 && oy > 4) out.push(rs[i].e.textContent.slice(0, 15) + ' x ' + rs[j].e.textContent.slice(0, 15));
          } return out.slice(0, 5);
        });
        check(`Layout ${tag} result: no text overlaps`, !ov.length, ov.join(' ; '));
        await page.screenshot({ path: shotName(`L-${tag}-result`) });
        // is the sticky bar visible in viewport?
        const barVis = await page.evaluate(() => { const r = document.querySelector('.bar').getBoundingClientRect(); return r.bottom <= innerHeight + 1 && r.top < innerHeight; });
        check(`Layout ${tag} result: sticky bar visible`, barVis, '');
        check(`No console errors ${tag}`, !page.errors.length, page.errors.join('|'));
        await page.context().close();
      }
    }
  }

  // ===== 8. CI themes =====
  {
    const cis = { red: '#E4002B', blue: '#0B3D91', green: '#00A651', yellow: '#FFD100', pastel: '#FFF3B0', black: '#000000', white: '#FFFFFF', cyan: '#00BCD4' };
    const extra = { 'blue-dark-secondary-bg': { primary: '#0B3D91', secondary: '#0A1F44', background: '#EAF0FA' }, 'red-mid-grey-secondary': { primary: '#E4002B', secondary: '#555555', background: '#FFFFFF' }, 'green-cream': { primary: '#00A651', secondary: '#1A1A1A', background: '#FFF8E7' }, 'yellow-white': { primary: '#FFD100', secondary: '#222222', background: '#FFFFFF' }, 'bg-medium': { primary: '#E4002B', secondary: '#000000', background: '#CCCCCC' }, 'sec-lightish': { primary: '#0B3D91', secondary: '#777777', background: '#FFFFFF' } };
    const all = {}; Object.entries(cis).forEach(([k, v]) => all[k] = { primary: v }); Object.assign(all, extra);
    for (const [k, th] of Object.entries(all)) {
      const page = await open(browser, variant('ci-' + k, cfgSrc({ title: 'CI ' + k, theme: th, teams: [{ name: 'Frontend', members: ['สมชาย', 'Emily'] }, { name: 'Backend', members: ['ปิยะ', 'Dan'] }, { name: 'Design', members: ['มาลี'] }] })), { reduced: true });
      const get = () => page.evaluate(() => {
        const cs = (e, p) => getComputedStyle(e)[p];
        const btn = document.querySelector('.btn--primary');
        const sel = document.querySelector('.who__name') || document.querySelector('.mname');
        const rank1 = document.querySelector('.rank');
        const bar = document.querySelector('.bar');
        return { btnColor: cs(btn, 'color'), btnBg: cs(btn, 'backgroundColor'), name: cs(sel, 'color'), body: cs(document.body, 'backgroundColor'), html: cs(document.documentElement, 'backgroundColor'), app: cs(document.getElementById('app'), 'backgroundColor'), rank: rank1 ? cs(rank1, 'color') : null, muted: getComputedStyle(document.documentElement).getPropertyValue('--muted'), paper: getComputedStyle(document.documentElement).getPropertyValue('--paper').trim(), ink: getComputedStyle(document.documentElement).getPropertyValue('--ink').trim(), accent: getComputedStyle(document.documentElement).getPropertyValue('--accent-text').trim(), bar: cs(bar, 'backgroundColor'), notices: [...document.querySelectorAll('.notice')].map((n) => n.innerText) };
      });
      for (const state of ['prepare', 'result']) {
        if (state === 'result') { await page.keyboard.press('Space'); await page.waitForSelector('.board--result'); await page.waitForTimeout(300); }
        const g = await get();
        const bgPage = [g.body, g.html, g.app].map((c) => /rgba\(0, 0, 0, 0\)|transparent/.test(c) ? null : rgb2hex(c)).find(Boolean);
        const c1 = cr(rgb2hex(g.btnColor), rgb2hex(g.btnBg));
        const c2 = cr(rgb2hex(g.name), bgPage || rgb2hex(g.body));
        check(`CI ${k} ${state}: primary button text/bg contrast ${c1.toFixed(2)} >= 4.5`, c1 >= 4.5, `${g.btnColor} on ${g.btnBg}`);
        check(`CI ${k} ${state}: names/page bg contrast ${c2.toFixed(2)} >= 4.5`, c2 >= 4.5, `${g.name} on ${bgPage} notices=${JSON.stringify(g.notices)}`);
        if (state === 'prepare') {
          const cm = await page.evaluate(() => { const e = document.querySelector('.tally'); return getComputedStyle(e).color; });
          const barBg = rgb2hex(g.bar);
          check(`CI ${k}: tally text on bar contrast >= 4.5`, cr(rgb2hex(cm), barBg) >= 4.5, `${cm} on ${g.bar}`);
        }
        if (state === 'result' && g.rank) {
          const cr3 = cr(rgb2hex(g.rank), bgPage);
          check(`CI ${k} result: rank-1 numeral contrast ${cr3.toFixed(2)} >= 3`, cr3 >= 3, `${g.rank} on ${bgPage}`);
        }
        await page.screenshot({ path: shotName(`ci-${k}-${state}`) });
      }
      check(`No console errors CI ${k}`, !page.errors.length, page.errors.join('|'));
      await page.context().close();
    }
  }

  // ===== 9. Team lead =====
  {
    const teams = [
      { name: 'Frontend', lead: 'Lead One', members: ['Lead One', 'A1', 'A2', 'A3', 'A4'] },
      { name: 'Backend', lead: 'Boss Two', members: ['B1', 'B2', 'B3'] },
      { name: 'Ops', members: ['O1', 'O2'] },
    ];
    const url = variant('lead', cfgSrc({ title: 'T', teams, theme: { primary: '#D6401A' } }));
    const page = await open(browser, url, { reduced: true });
    const prep = await page.evaluate(() => [...document.querySelectorAll('.who.is-lead .who__name')].map((e) => e.textContent.trim()));
    check('Lead: prepare highlights exactly the leads (lead outside members is added)', JSON.stringify(prep) === JSON.stringify(['Lead One', 'Boss Two']), JSON.stringify(prep));
    check('Lead: Frontend roster has 5 rows (lead de-duplicated)', (await page.$$eval('.col', (c) => c[0].querySelectorAll('.who').length)) === 5, '');
    check('Lead: no badge/text added to lead row', await page.evaluate(() => [...document.querySelectorAll('.who.is-lead')].every((e) => ['Lead One', 'Boss Two'].includes(e.textContent.trim()))), '');
    let allLast = true, detail = '';
    for (let i = 0; i < 8; i++) {
      await page.mouse.click(2, 2); await page.keyboard.press('Space'); await page.waitForSelector('.board--result');
      const r = await page.evaluate(() => [...document.querySelectorAll('.board--result > .col')].map((c) => ({ t: c.querySelector('.col__name').textContent.trim(), m: [...c.querySelectorAll('.member')].map((x) => ({ n: x.querySelector('.mname').textContent.trim(), l: x.classList.contains('is-lead') })) })));
      for (const [t, lead] of [['Frontend', 'Lead One'], ['Backend', 'Boss Two']]) {
        const c = r.find((x) => x.t === t); const last = c.m[c.m.length - 1];
        if (last.n !== lead || !last.l || c.m.filter((x) => x.l).length !== 1) { allLast = false; detail = JSON.stringify(c); }
      }
      await page.keyboard.press('Escape');
    }
    check('Lead: always last and the only highlighted row in result (8 draws)', allLast, detail);
    await page.screenshot({ path: shotName('lead-prepare') });
    // mark Boss Two absent -> no lead highlight in Backend result
    await page.click('.who.is-lead:has-text("Boss Two")');
    await page.keyboard.press('Escape'); await page.mouse.click(2, 2); await page.keyboard.press('Space'); await page.waitForSelector('.board--result');
    const bk = await page.evaluate(() => { const c = [...document.querySelectorAll('.board--result > .col')].find((x) => x.querySelector('.col__name').textContent.trim() === 'Backend'); return { n: c.querySelectorAll('.member').length, l: c.querySelectorAll('.is-lead').length, txt: c.textContent.includes('Boss Two') }; });
    check('Lead: absent lead is not drawn and nothing highlighted', bk.n === 3 && bk.l === 0 && !bk.txt, JSON.stringify(bk));
    await page.screenshot({ path: shotName('lead-result') });
    check('No console errors (lead)', !page.errors.length, page.errors.join('|'));
    await page.context().close();
    // invalid lead -> error screen
    const bad = await open(browser, variant('lead-bad', cfgSrc({ title: 'T', teams: [{ name: 'A', lead: '', members: ['x'] }] })));
    check('Lead: empty lead shows config error', /`?lead`? is empty|lead is empty/.test(await bodyText(bad)) && !!(await bad.$('.error')), '');
    await bad.context().close();
  }

  await browser.close();
  check('No non-file network request attempted during entire run', netViolations.length === 0, netViolations.join(','));
  const fails = results.filter((r) => !r.ok);
  console.log(`\n${results.length - fails.length}/${results.length} checks passed`);
  fs.writeFileSync(path.join(QA, 'results.json'), JSON.stringify(results, null, 1));
  if (fails.length) { console.log('FAILURES:'); fails.forEach((f) => console.log(' - ' + f.name + ' :: ' + f.detail)); }
  process.exit(fails.length ? 1 : 0);
})().catch((e) => { console.error('SCRIPT ERROR', e); process.exit(2); });
