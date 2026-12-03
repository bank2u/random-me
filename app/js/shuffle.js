/* Random Me — pure logic (no DOM at load time). Works in the browser (window.RandomMe)
   and in node tests (module.exports). */
(function (root) {
  'use strict';

  var HEX = /^#([0-9a-f]{3}|[0-9a-f]{6})$/i;

  /* Fisher–Yates. Returns a NEW array; the input is never modified.
     rng must return a number in [0, 1). */
  function shuffle(array, rng) {
    rng = rng || Math.random;
    var a = Array.prototype.slice.call(array);
    for (var i = a.length - 1; i > 0; i--) {
      var j = Math.floor(rng() * (i + 1));
      if (j > i) j = i; // guard against rng() returning exactly 1
      var t = a[i]; a[i] = a[j]; a[j] = t;
    }
    return a;
  }

  /* Key used in the "absent" set for member `name` of team number `teamIndex` (0-based, config order). */
  function absentKey(teamIndex, name) { return teamIndex + ':' + name; }

  function isAbsent(absent, teamIndex, name) {
    if (!absent) return false;
    var key = absentKey(teamIndex, name);
    if (typeof absent.has === 'function') return absent.has(key);
    if (Array.isArray(absent)) return absent.indexOf(key) !== -1;
    return false;
  }

  function leadOf(team) {
    return team && typeof team.lead === 'string' && team.lead.trim() ? team.lead.trim() : '';
  }

  /* Everyone on a team as one list: members, plus the lead if the lead is not already listed.
     (The lead is one person whether or not they appear in `members`.) */
  function roster(team) {
    var list = ((team && team.members) || []).slice(), lead = leadOf(team);
    if (lead && list.indexOf(lead) === -1) list.push(lead);
    return list;
  }

  /* Two-level draw. Drops absent members and teams left with nobody, shuffles team order,
     then member order inside each team. A team lead (team.lead) always goes LAST in their
     team; if the lead is absent the team simply has no lead this round.
     Returns [{ name, members: [...], index, lead }] where index = position of the team in the config
     (used to keep a team's line colour stable) and lead = the lead's name when they are in the draw, else ''. */
  function drawOrder(teams, absent, rng) {
    rng = rng || Math.random;
    var live = [];
    (teams || []).forEach(function (t, i) {
      var lead = leadOf(t);
      var present = roster(t).filter(function (m) { return !isAbsent(absent, i, m); });
      var leadHere = lead && present.indexOf(lead) !== -1;
      if (present.length) live.push({ name: t.name, members: present, index: i, lead: leadHere ? lead : '' });
    });
    return shuffle(live, rng).map(function (t) {
      var others = t.lead ? t.members.filter(function (m) { return m !== t.lead; }) : t.members;
      var ordered = shuffle(others, rng);
      if (t.lead) ordered.push(t.lead);
      return { name: t.name, members: ordered, index: t.index, lead: t.lead };
    });
  }

  function str(v) { return typeof v === 'string' ? v.trim() : ''; }

  /* Validates window.APP_CONFIG.
     errors:   blocking problems — messages follow UX.md §9.4 (`code` spans are wrapped in backticks).
     warnings: non-blocking colour problems [{ code, message }]; the app falls back to defaults. */
  function validateConfig(cfg) {
    var errors = [], warnings = [];
    if (!cfg || typeof cfg !== 'object') {
      return { ok: false, warnings: warnings, errors: ['Couldn’t read the settings. Check that config.js is in the same folder as index.html and has no typos — a missing comma or quote is the usual cause.'] };
    }
    if (!Array.isArray(cfg.teams)) {
      errors.push('No team list found. config.js needs `teams: [ ... ]`.');
    } else if (cfg.teams.length === 0) {
      errors.push('No teams yet. Add at least one team to `teams`.');
    } else {
      var seen = {};
      cfg.teams.forEach(function (t, i) {
        var n = i + 1, name = t && str(t.name);
        if (t && t.name !== undefined && t.name !== null && typeof t.name !== 'string') {
          errors.push('Team ' + n + ': `name` must be text in quotes, e.g. `"Frontend"` (or leave it empty to show today\'s date).');
        } else if (!name) {
          /* empty name is allowed: the page shows today's date (dd-MMM-yyyy) in its place */
        } else if (Object.prototype.hasOwnProperty.call(seen, name)) {
          errors.push('Two teams are called “' + name + '” (teams ' + seen[name] + ' and ' + n + ').');
        } else {
          seen[name] = n;
        }
        var label = name ? '“' + name + '”' : String(n);
        var hasLead = false;
        if (t && t.lead !== undefined && t.lead !== null) {
          if (!str(t.lead)) errors.push('Team ' + label + ': `lead` is empty. Use a name, or delete the line.');
          else hasLead = true;
        }
        if (!t || !Array.isArray(t.members)) {
          errors.push('Team ' + label + ': `members` must be a list, e.g. `["Somchai", "Emily"]`.');
        } else if (t.members.length === 0 && !hasLead) {
          errors.push('Team ' + label + ' has no members.');
        } else {
          var ms = {};
          t.members.forEach(function (m, j) {
            var mn = str(m);
            if (!mn) errors.push('Team ' + label + ': name ' + (j + 1) + ' is empty.');
            else if (Object.prototype.hasOwnProperty.call(ms, mn)) errors.push('Team ' + label + ' lists “' + mn + '” twice.');
            else ms[mn] = true;
          });
        }
        if (t && t.color !== undefined && !(typeof t.color === 'string' && HEX.test(t.color.trim()))) {
          warnings.push({ code: 'team:' + i, message: 'Team ' + label + ' has an invalid colour — using an automatic one.' });
        }
      });
    }
    var th = cfg.theme;
    if (th !== undefined && th !== null) {
      if (typeof th !== 'object' || !(typeof th.primary === 'string' && HEX.test(th.primary.trim()))) {
        warnings.push({ code: 'primary', message: 'theme.primary “' + (th && th.primary !== undefined ? th.primary : '') + '” isn’t a colour — using the default. Use #RRGGBB or #RGB.' });
      }
      if (th && typeof th === 'object') {
        if (th.background !== undefined && !(typeof th.background === 'string' && HEX.test(th.background.trim()))) {
          warnings.push({ code: 'background', message: 'theme.background is missing, invalid or too dark for a light theme — using the default.' });
        }
        if (th.secondary !== undefined && !(typeof th.secondary === 'string' && HEX.test(th.secondary.trim()))) {
          warnings.push({ code: 'secondary', message: 'theme.secondary is missing, invalid or too light to read — using the default.' });
        }
      }
    }
    return { ok: errors.length === 0, errors: errors, warnings: warnings };
  }

  var api = { shuffle: shuffle, drawOrder: drawOrder, validateConfig: validateConfig, absentKey: absentKey, roster: roster };
  root.RandomMe = api;
  if (typeof module !== 'undefined' && module.exports) module.exports = api;
})(typeof window !== 'undefined' ? window : globalThis);
