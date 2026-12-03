/* Random Me — rendering + events. Markup/classes follow docs/mockup.html (UX.md §11). */
(function () {
  'use strict';

  var cfg = window.APP_CONFIG;
  var RM = window.RandomMe, Theme = window.Theme;
  var appEl = document.getElementById('app');
  var liveEl = document.getElementById('live');

  /* ---------- helpers ---------- */
  var icon = function (id) { return '<svg class="icon" aria-hidden="true"><use href="#i-' + id + '"/></svg>'; };
  var esc = function (s) { return String(s).replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;'); };
  var withCode = function (s) { return esc(s).replace(/`([^`]*)`/g, '<code>$1</code>'); };
  var pad = function (n) { return String(n).padStart(2, '0'); };
  var MON = ['Jan','Feb','Mar','Apr','May','Jun','Jul','Aug','Sep','Oct','Nov','Dec'];
  var today = function () { var d = new Date(); return pad(d.getDate()) + '-' + MON[d.getMonth()] + '-' + d.getFullYear(); };  /* dd-MMM-yyyy, local */
  var nKey = function (n) { return n >= 5 ? 'many' : String(n); };
  var colsFor = function (n) { return n <= 4 ? n : (n <= 6 ? 3 : 4); };
  function mcolsFor(n, m, prep) {
    if (prep) return m > 10 ? 2 : 1;
    if (n === 1) return m <= 5 ? 1 : m <= 12 ? 2 : 3;   /* 1 team (full width): sizes are then fitted to the screen (fitOne) */
    if (n === 2) return m <= 8 ? 1 : 2;
    if (n === 3) return m <= 9 ? 1 : 2;
    return m <= 8 ? 1 : 2;
  }
  function tplFor(n, mcols) {
    if (n >= 2 && n <= 4 && mcols.some(function (c) { return c > 1; }))
      return ';--tpl:' + mcols.map(function (c) { return c > 1 ? 'minmax(0,var(--wide,1.7fr))' : 'minmax(0,1fr)'; }).join(' ');
    return '';
  }

  /* ---------- config + theme ---------- */
  var validation = RM.validateConfig(cfg);
  var title = (cfg && typeof cfg.title === 'string' && cfg.title.trim()) || 'Report order';
  var subtitle = (cfg && typeof cfg.subtitle === 'string' && cfg.subtitle.trim()) || '';
  var notices = validation.warnings.slice();
  var paperHex = Theme.DEFAULTS.background;
  try {
    var tr = Theme.apply(cfg && cfg.theme);
    paperHex = tr.vars['--paper'];
    var have = {};
    notices.forEach(function (w) { have[w.code] = true; });
    tr.warn.forEach(function (c) {
      if (have[c]) return;
      notices.push({ code: c, message: c === 'background'
        ? 'theme.background “' + String(cfg.theme.background) + '” isn’t a colour — using the default. Use #RRGGBB or #RGB.'
        : c === 'secondary'
        ? 'theme.secondary “' + String(cfg.theme.secondary) + '” isn’t a colour — using the default. Use #RRGGBB or #RGB.'
        : 'theme.primary “' + (cfg && cfg.theme && cfg.theme.primary !== undefined ? cfg.theme.primary : '') + '” isn’t a colour — using the default. Use #RRGGBB or #RGB.' });
    });
    /* favicon: the shuffle mark on a split-flap tile in the CI colour (falls back to favicon.svg) */
    var fav = document.getElementById('favicon');
    if (fav) {
      var svg = document.getElementById('favicon-src');
      fav.href = 'data:image/svg+xml,' + encodeURIComponent(svg.textContent
        .replace('#D6401A', tr.vars['--primary']).replace('#FFFFFF', tr.vars['--on-primary']));
    }
  } catch (e) { /* CSS defaults remain */ }
  document.title = title;

  var teams = validation.ok ? cfg.teams.map(function (t) {
    var lead = typeof t.lead === 'string' ? t.lead.trim() : '';
    var first = typeof t.first === 'string' ? t.first.trim() : '';
    var members = (t.members || []).map(function (m) { return m.trim(); });
    return { name: (typeof t.name === 'string' && t.name.trim()) || today(), lead: lead, first: first, members: RM.roster({ members: members, lead: lead, first: first }), color: t.color };
  }) : [];
  var teamVar = function (i) {
    var c = teams[i] && typeof teams[i].color === 'string' ? Theme.teamColor(teams[i].color, paperHex) : null;
    return c ? '--team:' + c : '--team:var(--team-' + (i % 8 + 1) + ')';
  };

  /* ---------- state ---------- */
  var absent = new Set();
  var mode = 'prepare';            // 'prepare' | 'result'
  var spinning = false;
  var drawn = [];

  var timers = [], interval = null;

  /* ---------- markup ---------- */
  function shell(meta, inner, bar) {
    return '<header class="head wrap"><div class="head__titles">' +
      (subtitle ? '<p class="head__sub">' + esc(subtitle) + '</p>' : '') +
      '<h1 class="head__title">' + esc(title) + '</h1></div>' + meta + '</header>' +
      '<main class="main wrap">' + inner + '</main>' +
      (bar ? '<footer class="bar"><div class="wrap bar__in">' + bar + '</div></footer>' : '');
  }
  function noticesHtml() {
    if (!notices.length) return '';
    return '<div class="notices">' + notices.map(function (w) {
      return '<p class="notice">' + icon('triangle-alert') + '<span>' + esc(w.message) + '</span></p>';
    }).join('') + '</div>';
  }
  function tally(t, p, a, note) {
    return '<p class="tally"><span><span class="num">' + t + '</span>' + (t === 1 ? 'team' : 'teams') + '</span>' +
      '<span><span class="num">' + p + '</span>' + (p === 1 ? 'person' : 'people') + '</span>' +
      (a ? '<span class="tally__note">' + a + ' absent</span>' : '') +
      (note ? '<span class="tally__note">' + esc(note) + '</span>' : '') + '</p>';
  }
  function counts() {
    var people = 0, abs = 0, live = 0;
    teams.forEach(function (t, i) {
      var here = t.members.filter(function (m) { return !absent.has(RM.absentKey(i, m)); }).length;
      people += here; abs += t.members.length - here; if (here) live++;
    });
    return { people: people, absent: abs, live: live };
  }

  function renderError() {
    var errs = validation.errors;
    appEl.innerHTML = shell('', '<section class="error" role="alert"><h2 class="error__head">' + icon('triangle-alert') +
      'config.js needs a fix</h2><p>' + errs.length + (errs.length === 1 ? ' problem' : ' problems') +
      ' found. Fix ' + (errs.length === 1 ? 'it' : 'them') + ', save, then refresh this page (F5).</p><ol>' +
      errs.map(function (e) { return '<li><span>' + withCode(e) + '</span></li>'; }).join('') + '</ol></section>', '');
  }

  function renderPrepare(focusKey) {
    var c = counts(), n = teams.length;
    var mcs = teams.map(function (t) { return mcolsFor(n, t.members.length, true); });
    var cols = teams.map(function (t, i) {
      var here = t.members.filter(function (m) { return !absent.has(RM.absentKey(i, m)); }).length, mc = mcs[i];
      var count = here === 0 ? '<span class="out-tag">All absent · skipped</span>'
        : '<span class="prep__count num"><b>' + here + '</b>/' + t.members.length + '</span>';
      return '<section class="col' + (here ? '' : ' col--out') + '" style="' + teamVar(i) + '"><span class="line"></span>' +
        '<div class="prep__head"><h2 class="prep__name">' + esc(t.name) + '</h2>' + count + '</div>' +
        '<div class="roster" role="group" aria-label="' + esc(t.name) + ' members" style="--mcols:' + mc + ';--mrows:' + Math.ceil(t.members.length / mc) + '">' +
        t.members.map(function (m) {
          var a = absent.has(RM.absentKey(i, m));
          return '<button type="button" class="who' + (m === t.lead ? ' is-lead' : '') + '" aria-pressed="' + a + '" data-key="' + esc(RM.absentKey(i, m)) + '"><span class="who__box"></span><span class="who__name">' + esc(m) +
            (a ? '<span class="sr-only"> (absent)</span>' : '') + '</span>' + icon('user-round-x') + '</button>';
        }).join('') + '</div></section>';
    }).join('');
    var none = c.people === 0;
    appEl.innerHTML = shell('<p class="head__meta hint">' + icon('mouse-pointer-click') + 'Tap a name to mark absent</p>',
      noticesHtml() + '<div class="board board--prep" data-n="' + nKey(n) + '" style="--cols:' + colsFor(n) + tplFor(n, mcs) + '">' + cols + '</div>',
      tally(c.live, c.people, c.absent, none ? 'Everyone is marked absent — tap a name to bring them back' : '') +
      '<div class="bar__actions"><button type="button" class="btn btn--primary" data-act="shuffle"' + (none ? ' disabled' : '') + '>' + icon('shuffle') +
      (none ? 'Nobody to shuffle' : 'Shuffle<span class="kbd">Space</span>') + '</button></div>');
    if (focusKey) {
      var btns = appEl.querySelectorAll('.who');
      for (var k = 0; k < btns.length; k++) if (btns[k].getAttribute('data-key') === focusKey) { btns[k].focus(); break; }
    }
  }

  function renderResult() {
    var n = drawn.length, c = counts();
    var mcs = drawn.map(function (d) { return mcolsFor(n, d.members.length); });
    var cols = drawn.map(function (d, i) {
      var m = d.members.length, mc = mcs[i];
      return '<li class="col" style="' + teamVar(d.index) + '"><div class="col__head"><span class="rank num flap"><span class="txt">' + pad(i + 1) +
        '</span></span><h3 class="col__name flap"><span class="txt">' + esc(d.name) + '</span></h3></div>' +
        '<ol class="members" style="--mcols:' + mc + ';--mrows:' + Math.ceil(m / mc) + '">' +
        d.members.map(function (p, j) {
          return '<li class="member' + (d.lead && p === d.lead ? ' is-lead' : '') + '"><span class="mno">' + pad(j + 1) + '</span><span class="mname flap"><span class="txt">' + esc(p) + '</span></span></li>';
        }).join('') + '</ol></li>';
    }).join('');
    var people = drawn.reduce(function (a, d) { return a + d.members.length; }, 0);
    appEl.innerHTML = shell('',
      noticesHtml() + '<h2 class="sr-only">Draw result</h2><ol class="board board--result" data-n="' + nKey(n) + '"' + (n === 1 && drawn[0].members.length > 14 ? ' data-dense' : '') + ' style="--cols:' + colsFor(n) + tplFor(n, mcs) + '">' + cols + '</ol>',
      tally(n, people, c.absent, '') + '<div class="bar__actions">' +
      '<button type="button" class="btn btn--secondary" data-act="edit">' + icon('arrow-left') + 'Edit list<span class="kbd">Esc</span></button>' +
      '<button type="button" class="btn btn--primary" data-act="shuffle">' + icon('refresh-cw') + '<span class="lbl">Shuffle again</span><span class="kbd">Space</span></button></div>');
  }

  /* ---------- 1 team: fit the names to the screen ----------
     Grow the member type until the board would no longer fit above the bar, so a single team
     always uses the whole screen (laptop/projector). Phones keep their scrolling layout. */
  function fitOne() {
    var board = appEl.querySelector('.board--result[data-n="1"]');
    if (!board) return;
    var col = board.querySelector('.col'), list = board.querySelector('.members');
    var m = list.children.length, base = mcolsFor(1, m);
    col.style.removeProperty('--t-member'); col.style.removeProperty('--t-mno'); list.style.setProperty('--mcols', base);
    if (window.innerWidth <= 640) return;
    var root = document.documentElement;
    var set = function (px) {
      col.style.setProperty('--t-member', px + 'px');
      col.style.setProperty('--t-mno', Math.round(px * 0.86) + 'px');
    };
    /* fits = no page scroll, and at most one name (or 10%) breaks onto a second line */
    var fits = function (px) {
      set(px);
      if (root.scrollHeight > window.innerHeight) return false;
      var wrapped = 0;
      [].forEach.call(list.querySelectorAll('.mname'), function (n) { if (n.offsetHeight > px * 1.3 * 1.5) wrapped++; });
      return wrapped <= Math.max(1, Math.floor(m * 0.1));
    };
    var search = function () {
      var lo = 18, hi = 60;
      if (!fits(lo)) return lo;
      while (hi - lo > 1) { var mid = (lo + hi) >> 1; if (fits(mid)) lo = mid; else hi = mid; }
      return lo;
    };
    /* try one fewer / one more sub-column and keep whichever lets the names be biggest */
    var opts = [base - 1, base, base + 1].filter(function (c) { return c >= 1 && c <= 3 && Math.ceil(m / c) >= 3 || c === base; });
    var best = { c: base, px: 0 };
    opts.forEach(function (c) { list.style.setProperty('--mcols', c); var px = search(); if (px > best.px) best = { c: c, px: px }; });
    list.style.setProperty('--mcols', best.c);
    set(best.px);
  }
  var fitTimer = null;
  window.addEventListener('resize', function () { clearTimeout(fitTimer); fitTimer = setTimeout(function () { if (mode === 'result') fitOne(); }, 80); });

  /* ---------- who is speaking (moderator) ----------
     Click a name in the result to light it up in its team colour; click again to clear.
     Arrow keys move the light to the next / previous speaker in the drawn order. */
  function setSpeaking(row) {
    var cur = appEl.querySelector('.member.is-speaking');
    if (cur) { cur.classList.remove('is-speaking'); cur.removeAttribute('aria-current'); }
    if (row && row !== cur) {
      row.classList.add('is-speaking'); row.setAttribute('aria-current', 'true');
      liveEl.textContent = row.querySelector('.mname .txt').textContent + ' is speaking.';
    }
  }
  function stepSpeaking(dir) {
    var rows = [].slice.call(appEl.querySelectorAll('.member'));
    if (!rows.length) return;
    var i = rows.indexOf(appEl.querySelector('.member.is-speaking'));
    var next = i < 0 ? (dir > 0 ? 0 : rows.length - 1) : i + dir;
    if (next < 0 || next >= rows.length) return;
    setSpeaking(rows[next]);
    if (rows[next].scrollIntoView) rows[next].scrollIntoView({ block: 'nearest' });
  }

  /* ---------- split-flap ---------- */
  var FLIP = [{ transform: 'rotateX(-88deg)', opacity: 0.15 }, { transform: 'rotateX(0)', opacity: 1 }];
  var EASE = 'cubic-bezier(.22,1,.36,1)';
  function flap(el, ms) { if (el.animate) el.animate(FLIP, { duration: ms, easing: EASE }); }
  function spinOn(cell) { var o = document.createElement('span'); o.className = 'spin'; o.setAttribute('aria-hidden', 'true'); cell.classList.add('has-spin'); cell.appendChild(o); return o; }
  function spinOff(cell) { var o = cell.querySelector('.spin'); if (o) o.remove(); cell.classList.remove('has-spin'); }
  function clearTimers() { timers.forEach(clearTimeout); timers = []; if (interval) { clearInterval(interval); interval = null; } }
  var reducedMotion = function () { return window.matchMedia && window.matchMedia('(prefers-reduced-motion: reduce)').matches; };

  /* ---------- reveal ----------
     The first draw of a visit plays long (~2.4 s), later ones short (~1.5 s). Flips slow down
     as cells settle, like a real board. Space or a click during the reveal skips to the end.
     Style per draw: config `reveal` ("board" | "countdown" | "scatter" | "mix", default mix). */
  var draws = 0, lastStyle = '', live = [];
  var revealSetting = cfg && typeof cfg.reveal === 'string' ? cfg.reveal : 'mix';

  function spotlightFirst(animate) {
    var first = appEl.querySelector('.board--result .col .member');
    if (!first) return;
    setSpeaking(first);
    if (!animate) return;
    var board = appEl.querySelector('.board--result');
    first.classList.add('sweep'); board.classList.add('spot');
    timers.push(setTimeout(function () { first.classList.remove('sweep'); board.classList.remove('spot'); }, 900));
  }

  function finish(animate) {
    clearTimers(); spinning = false;
    live.forEach(function (v) { spinOff(v.cell); }); live = [];
    var btn = appEl.querySelector('.btn--primary');
    if (btn) { btn.disabled = false; var l = btn.querySelector('.lbl'); if (l) l.textContent = 'Shuffle again'; btn.focus(); }
    spotlightFirst(animate);
    if (drawn.length) liveEl.textContent = 'Shuffled. ' + drawn[0].name + ' goes first, starting with ' + drawn[0].members[0] + '.';
  }
  function skip() { if (spinning) finish(false); }

  function play(board) {
    var btn = appEl.querySelector('.btn--primary');
    draws++;
    if (reducedMotion() || !board.animate) {
      if (board.animate) board.animate([{ opacity: 0 }, { opacity: 1 }], { duration: 150 });
      finish(false); return;
    }
    spinning = true;
    btn.disabled = true; btn.querySelector('.lbl').textContent = 'Shuffling…';
    var style = lastStyle = RM.pickReveal(revealSetting, lastStyle);
    board.setAttribute('data-reveal', style);
    var T = draws === 1 ? 2400 : 1500, start = Date.now();
    var cols = [].slice.call(board.querySelectorAll('.col')), N = cols.length;
    var teamNames = cols.map(function (c) { return c.querySelector('.col__name .txt').textContent; });
    var heads = [], rows = [];
    live = [];
    cols.forEach(function (c, i) {
      var rank = c.querySelector('.rank'), name = c.querySelector('.col__name');
      var cells = [].slice.call(c.querySelectorAll('.mname'));
      var pool = cells.map(function (x) { return x.querySelector('.txt').textContent; });
      [{ cell: rank, next: function () { return pad(1 + Math.floor(Math.random() * Math.max(N, 9))); } },
       { cell: name, next: function () { return teamNames[Math.floor(Math.random() * N)]; } }]
        .concat(cells.map(function (x) { return { cell: x, next: function () { return pool[Math.floor(Math.random() * pool.length)]; } }; }))
        .forEach(function (it) { it.o = spinOn(it.cell); live.push(it); });
      heads.push([rank, name]); rows.push(cells);
    });
    /* settle times: nothing lands in the first third; then cells land in the style's order,
       heads weigh more than rows, and the gaps widen toward the end (the last one is the payoff). */
    var order = RM.revealOrder(style, rows.map(function (r) { return r.length; }));
    var w = order.map(function (x) { return x.member < 0 ? 2.5 : 1; });
    var sum = w.reduce(function (a, b) { return a + b; }, 0), acc = 0;
    var t0 = T * 0.32, span = T - 220 - t0;
    order.forEach(function (x, k) {
      acc += w[k];
      var at = t0 + span * Math.pow(acc / sum, 1.5);
      var els = x.member < 0 ? heads[x.col] : [rows[x.col][x.member]];
      timers.push(setTimeout(function () {
        els.forEach(function (el) { spinOff(el); flap(el, x.member < 0 ? 240 : 200); });
        live = live.filter(function (v) { return els.indexOf(v.cell) < 0; });
      }, at));
    });
    var tick = function () {
      live.forEach(function (v) { v.o.textContent = v.next(); flap(v.o, 70); });
      var p = Math.min(1, (Date.now() - start) / T);
      timers.push(setTimeout(tick, 60 + 140 * p * p));   /* flips slow down as the board settles */
    };
    tick();
    timers.push(setTimeout(function () { finish(true); }, T + 20));
  }

  /* ---------- actions ---------- */
  function shuffleNow() {
    if (spinning) { skip(); return; }
    if (!validation.ok) return;
    var res = RM.drawOrder(teams, absent);
    if (!res.length) return;
    drawn = res;
    mode = 'result';
    renderResult();
    fitOne();
    if (document.fonts && document.fonts.ready) document.fonts.ready.then(function () { if (mode === 'result') fitOne(); });
    play(appEl.querySelector('.board'));
  }
  function toPrepare() {
    clearTimers(); spinning = false; live = []; mode = 'prepare';
    renderPrepare();
    var first = appEl.querySelector('.who'); if (first) first.focus();
  }

  appEl.addEventListener('click', function (e) {
    var who = e.target.closest('.who');
    if (who && mode === 'prepare') {
      var key = who.getAttribute('data-key');
      if (absent.has(key)) absent.delete(key); else absent.add(key);
      renderPrepare(key); return;
    }
    if (spinning && e.target.closest('.board')) { skip(); return; }
    var row = e.target.closest('.member');
    if (row && mode === 'result' && !spinning) { setSpeaking(row); return; }
    var b = e.target.closest('[data-act]');
    if (!b || b.disabled) return;
    if (b.getAttribute('data-act') === 'shuffle') shuffleNow(); else toPrepare();
  });

  document.addEventListener('keydown', function (e) {
    if (!validation.ok || e.ctrlKey || e.metaKey || e.altKey) return;
    if (mode === 'result' && !spinning && /^Arrow(Down|Right|Up|Left)$/.test(e.key) &&
        !(e.target.closest && e.target.closest('input, select, textarea'))) {
      e.preventDefault(); stepSpeaking(/Down|Right/.test(e.key) ? 1 : -1); return;
    }
    if (e.key === 'Escape') {
      if (mode === 'result') { e.preventDefault(); toPrepare(); }
    } else if ((e.key === ' ' || e.key === 'Enter') && spinning) {
      e.preventDefault(); skip();                     /* skip the reveal, whatever has focus */
    } else if (e.key === ' ' || e.key === 'Enter') {
      // On a button, Space/Enter keeps its normal meaning (toggle a name, press Edit list, ...).
      if (e.target.closest && e.target.closest('button, a, input, select, textarea')) return;
      e.preventDefault();
      if (!e.repeat) shuffleNow();
    }
  });

  /* ---------- start ---------- */
  if (!validation.ok) renderError(); else renderPrepare();
})();
