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
  var nKey = function (n) { return n >= 5 ? 'many' : String(n); };
  var colsFor = function (n) { return n <= 4 ? n : (n <= 6 ? 3 : 4); };
  function mcolsFor(n, m, prep) {
    if (prep) return m > 10 ? 2 : 1;
    if (n === 1) return m <= 6 ? 1 : m <= 16 ? 2 : 3;   /* 1 team: two big sub-columns up to 16 (8 rows) */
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
  } catch (e) { /* CSS defaults remain */ }
  document.title = title;

  var teams = validation.ok ? cfg.teams.map(function (t) {
    var lead = typeof t.lead === 'string' ? t.lead.trim() : '';
    var members = t.members.map(function (m) { return m.trim(); });
    return { name: t.name.trim(), lead: lead, members: RM.roster({ members: members, lead: lead }), color: t.color };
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
  var drawnAt = '';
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
    appEl.innerHTML = shell('<p class="head__meta">Drawn at ' + drawnAt + '</p>',
      noticesHtml() + '<h2 class="sr-only">Draw result</h2><ol class="board board--result" data-n="' + nKey(n) + '"' + (n === 1 && drawn[0].members.length > 16 ? ' data-dense' : '') + ' style="--cols:' + colsFor(n) + tplFor(n, mcs) + '">' + cols + '</ol>',
      tally(n, people, c.absent, '') + '<div class="bar__actions">' +
      '<button type="button" class="btn btn--secondary" data-act="edit">' + icon('arrow-left') + 'Edit list<span class="kbd">Esc</span></button>' +
      '<button type="button" class="btn btn--primary" data-act="shuffle">' + icon('refresh-cw') + '<span class="lbl">Shuffle again</span><span class="kbd">Space</span></button></div>');
  }

  /* ---------- split-flap ---------- */
  var FLIP = [{ transform: 'rotateX(-88deg)', opacity: 0.15 }, { transform: 'rotateX(0)', opacity: 1 }];
  var EASE = 'cubic-bezier(.22,1,.36,1)';
  function flap(el, ms) { if (el.animate) el.animate(FLIP, { duration: ms, easing: EASE }); }
  function spinOn(cell) { var o = document.createElement('span'); o.className = 'spin'; o.setAttribute('aria-hidden', 'true'); cell.classList.add('has-spin'); cell.appendChild(o); return o; }
  function spinOff(cell) { var o = cell.querySelector('.spin'); if (o) o.remove(); cell.classList.remove('has-spin'); }
  function clearTimers() { timers.forEach(clearTimeout); timers = []; if (interval) { clearInterval(interval); interval = null; } }
  var reducedMotion = function () { return window.matchMedia && window.matchMedia('(prefers-reduced-motion: reduce)').matches; };

  function finish() {
    clearTimers(); spinning = false;
    var btn = appEl.querySelector('.btn--primary');
    if (btn) { btn.disabled = false; var l = btn.querySelector('.lbl'); if (l) l.textContent = 'Shuffle again'; btn.focus(); }
    if (drawn.length) liveEl.textContent = 'Shuffled. ' + drawn[0].name + ' goes first, starting with ' + drawn[0].members[0] + '.';
  }

  function play(board) {
    var btn = appEl.querySelector('.btn--primary');
    if (reducedMotion() || !board.animate) {
      if (board.animate) board.animate([{ opacity: 0 }, { opacity: 1 }], { duration: 150 });
      finish(); return;
    }
    spinning = true;
    btn.disabled = true; btn.querySelector('.lbl').textContent = 'Shuffling…';
    var cols = [].slice.call(board.querySelectorAll('.col')), N = cols.length;
    var teamNames = cols.map(function (c) { return c.querySelector('.col__name .txt').textContent; });
    var colStep = Math.min(120, 320 / N), last = 0;
    var live = []; // [{cell, next, o, col}] active overlays
    cols.forEach(function (c, i) {
      var rank = c.querySelector('.rank'), name = c.querySelector('.col__name');
      var cells = [].slice.call(c.querySelectorAll('.mname'));
      var pool = cells.map(function (x) { return x.querySelector('.txt').textContent; });
      var items = [{ cell: rank, next: function () { return pad(1 + Math.floor(Math.random() * Math.max(N, 9))); } },
                   { cell: name, next: function () { return teamNames[Math.floor(Math.random() * N)]; } }]
        .concat(cells.map(function (x) { return { cell: x, next: function () { return pool[Math.floor(Math.random() * pool.length)]; } }; }));
      items.forEach(function (it) { it.o = spinOn(it.cell); live.push(it); });
      var settleAt = 380 + i * colStep;
      timers.push(setTimeout(function () {
        [rank, name].forEach(function (x) { spinOff(x); flap(x, 220); });
        live = live.filter(function (v) { return v.cell !== rank && v.cell !== name; });
        var st = Math.min(24, 240 / cells.length);
        cells.forEach(function (x, j) {
          timers.push(setTimeout(function () { spinOff(x); flap(x, 200); live = live.filter(function (v) { return v.cell !== x; }); }, 40 + j * st));
        });
      }, settleAt));
      last = Math.max(last, settleAt + 40 + 240 + 200);
    });
    var tick = function () { live.forEach(function (v) { v.o.textContent = v.next(); flap(v.o, 70); }); };
    tick(); interval = setInterval(tick, 80);
    timers.push(setTimeout(finish, last + 20));
  }

  /* ---------- actions ---------- */
  function shuffleNow() {
    if (spinning || !validation.ok) return;
    var res = RM.drawOrder(teams, absent);
    if (!res.length) return;
    var d = new Date();
    drawn = res; drawnAt = pad(d.getHours()) + ':' + pad(d.getMinutes());
    mode = 'result';
    renderResult();
    play(appEl.querySelector('.board'));
  }
  function toPrepare() {
    clearTimers(); spinning = false; mode = 'prepare';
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
    var b = e.target.closest('[data-act]');
    if (!b || b.disabled) return;
    if (b.getAttribute('data-act') === 'shuffle') shuffleNow(); else toPrepare();
  });

  document.addEventListener('keydown', function (e) {
    if (!validation.ok || e.ctrlKey || e.metaKey || e.altKey) return;
    if (e.key === 'Escape') {
      if (mode === 'result') { e.preventDefault(); toPrepare(); }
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
