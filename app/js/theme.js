/* Random Me — theme engine (UX.md §4). Pure logic, no DOM access at load time.
   Input: { primary, secondary?, background? }  →  CSS custom properties.
   Exposed as window.Theme (+ window.RandomMeTheme) and module.exports (node tests). */
(function (root) {
  'use strict';
  var DEF = { primary: '#D6401A', secondary: '#15171A', background: '#F4F1EA' };

  function hex(h) {
    if (typeof h !== 'string') return null;
    h = h.trim();
    if (!/^#([0-9a-f]{3}|[0-9a-f]{6})$/i.test(h)) return null;
    h = h.slice(1);
    if (h.length === 3) h = h.split('').map(function (c) { return c + c; }).join('');
    return [0, 2, 4].map(function (i) { return parseInt(h.slice(i, i + 2), 16) / 255; });
  }
  function toHex(rgb) {
    return '#' + rgb.map(function (v) { return Math.round(Math.min(1, Math.max(0, v)) * 255).toString(16).padStart(2, '0'); }).join('').toUpperCase();
  }
  function lin(v) { return v <= 0.04045 ? v / 12.92 : Math.pow((v + 0.055) / 1.055, 2.4); }
  function gam(v) { return v <= 0.0031308 ? 12.92 * v : 1.055 * Math.pow(v, 1 / 2.4) - 0.055; }
  function lum(rgb) { var c = rgb.map(lin); return 0.2126 * c[0] + 0.7152 * c[1] + 0.0722 * c[2]; }
  function contrastRgb(a, b) { var x = lum(a), y = lum(b); return (Math.max(x, y) + 0.05) / (Math.min(x, y) + 0.05); }
  function mix(a, b, t) { return a.map(function (v, i) { return v * (1 - t) + b[i] * t; }); }

  function toOk(rgb) {
    var c = rgb.map(lin), r = c[0], g = c[1], b = c[2];
    var l = Math.cbrt(0.4122214708 * r + 0.5363325363 * g + 0.0514459929 * b),
        m = Math.cbrt(0.2119034982 * r + 0.6806995451 * g + 0.1073969566 * b),
        s = Math.cbrt(0.0883024619 * r + 0.2817188376 * g + 0.6299787005 * b);
    var L = 0.2104542553 * l + 0.793617785 * m - 0.0040720468 * s,
        A = 1.9779984951 * l - 2.428592205 * m + 0.4505937099 * s,
        B = 0.0259040371 * l + 0.7827717662 * m - 0.808675766 * s;
    return [L, Math.hypot(A, B), (Math.atan2(B, A) * 180 / Math.PI + 360) % 360];
  }
  function fromOk(x) {
    var L = x[0], C = x[1], H = x[2];
    var a = C * Math.cos(H * Math.PI / 180), b = C * Math.sin(H * Math.PI / 180);
    var l = Math.pow(L + 0.3963377774 * a + 0.2158037573 * b, 3),
        m = Math.pow(L - 0.1055613458 * a - 0.0638541728 * b, 3),
        s = Math.pow(L - 0.0894841775 * a - 1.291485548 * b, 3);
    return [4.0767416621 * l - 3.3077115913 * m + 0.2309699292 * s,
            -1.2684380046 * l + 2.6097574011 * m - 0.3413193965 * s,
            -0.0041960863 * l - 0.7034186147 * m + 1.707614701 * s].map(gam);
  }
  function inGamut(rgb) { return rgb.every(function (v) { return v >= -1e-4 && v <= 1 + 1e-4; }); }
  function okColor(L, C, H) {
    while (C > 0 && !inGamut(fromOk([L, C, H]))) C -= 0.005;
    return fromOk([L, Math.max(C, 0), H]);
  }
  function hdist(a, b) { var d = Math.abs(a - b) % 360; return Math.min(d, 360 - d); }

  /* Darken a colour in OKLCH (same hue/chroma) until it reaches `min`:1 on `paper`. */
  function darkenTo(rgb, paper, min, floor) {
    if (contrastRgb(rgb, paper) >= min) return rgb;
    var o = toOk(rgb), l = o[0], acc = rgb, f = floor === undefined ? 0.2 : floor;
    do { l -= 0.01; acc = okColor(l, o[1], o[2]); } while (contrastRgb(acc, paper) < min && l > f);
    return acc;
  }
  /* Lighten a colour in OKLCH (same hue; chroma shrinks to stay in gamut) until its luminance reaches `minLum`:
     a dark CI background becomes a pale tint of itself, keeping the light theme. */
  function lightenTo(rgb, minLum) {
    if (lum(rgb) >= minLum) return rgb;
    var o = toOk(rgb), l = o[0], c = Math.min(o[1], 0.03), out = rgb;
    do { l += 0.005; out = okColor(l, c, o[2]); } while (lum(out) < minLum && l < 1);
    return out;
  }

  function build(input) {
    var warn = [];
    var inp = (input && typeof input === 'object') ? input : {};
    var hasTheme = input && typeof input === 'object';

    var primary = hex(inp.primary);
    if (!primary) { if (hasTheme) warn.push('primary'); primary = hex(DEF.primary); }

    /* A valid CI colour is never thrown away: it is adapted (same hue) until it works.
       Only an unreadable value (not #RGB / #RRGGBB) falls back to the default with a notice. */
    var paper = hex(DEF.background), adjusted = [];
    if (inp.background !== undefined) {
      var p = hex(inp.background);
      if (!p) warn.push('background');
      else { paper = lightenTo(p, 0.80); if (toHex(paper) !== toHex(p)) adjusted.push('background'); }
    }
    var ink = hex(DEF.secondary);
    if (inp.secondary !== undefined) {
      var k0 = hex(inp.secondary);
      if (!k0) warn.push('secondary');
      else { ink = darkenTo(k0, paper, 10, 0); if (toHex(ink) !== toHex(k0)) adjusted.push('secondary'); }
    }

    /* accent-text: only for >=64px numerals + focus ring → 3:1 is enough. */
    var acc = primary, mode = 'text', c0 = contrastRgb(primary, paper);
    if (c0 < 2) { mode = 'fill'; acc = ink; }
    else if (c0 < 3) acc = darkenTo(primary, paper, 3);

    var onPrimary = contrastRgb([1, 1, 1], primary) >= contrastRgb(ink, primary) ? [1, 1, 1] : ink;

    var muted = mix(ink, paper, 0.42), k = 0.42;
    while (contrastRgb(muted, paper) < 4.6 && k > 0) { k -= 0.02; muted = mix(ink, paper, k); }

    var teams = teamColors(primary, paper);

    var vars = {
      '--primary': toHex(primary), '--ink': toHex(ink), '--paper': toHex(paper), '--accent-text': toHex(acc),
      '--on-primary': toHex(onPrimary), '--muted': toHex(muted)
    };
    teams.forEach(function (c, i) { vars['--team-' + (i + 1)] = c; });
    return { mode: mode, vars: vars, warn: warn, adjusted: adjusted };
  }

  function teamColors(primary, paper) {
    var pk = toOk(primary), pc = pk[1], ph = pk[2];
    var ciH = pc < 0.04 ? null : ph;
    var cands = [], h;
    for (h = 0; h < 360; h += 15) {
      if (h >= 55 && h <= 135) continue;
      if (ciH !== null && hdist(h, ciH) < 40) continue;
      var L = 0.52, c;
      do { c = okColor(L, 0.15, h); L -= 0.02; } while (contrastRgb(c, paper) < 4.5 && L > 0.3);
      if (toOk(c)[1] >= 0.11) cands.push({ h: h, c: c });
    }
    var picked = [], target = ciH === null ? 250 : (ciH + 180) % 360;
    while (picked.length < 8 && cands.length) {
      var best = 0, bestD = -1;
      for (var i = 0; i < cands.length; i++) {
        var x = cands[i], d;
        if (picked.length) { d = 360; for (var j = 0; j < picked.length; j++) d = Math.min(d, hdist(picked[j].h, x.h)); }
        else d = 360 - hdist(x.h, target);
        if (d > bestD) { bestD = d; best = i; }
      }
      picked.push(cands.splice(best, 1)[0]);
    }
    var sorted = picked.slice().sort(function (a, b) { return a.h - b.h; });
    return picked.map(function (x) {
      var light = sorted.indexOf(x) % 2 === 1;
      if (!light) return toHex(x.c);
      var L = 0.58, c;
      do { c = okColor(L, 0.15, x.h); L -= 0.02; } while (contrastRgb(c, paper) < 3.2 && L > 0.3);
      return toHex(c);
    });
  }

  /* Per-team colour override from config. Returns "#RRGGBB" (darkened to >=3:1 on paper) or null if invalid. */
  function teamColor(value, paperHex) {
    var c = hex(value);
    if (!c) return null;
    var paper = hex(paperHex) || hex(DEF.background);
    return toHex(darkenTo(c, paper, 3));
  }

  function apply(input, el) {
    el = el || (root.document && root.document.documentElement);
    var r = build(input);
    Object.keys(r.vars).forEach(function (k) { el.style.setProperty(k, r.vars[k]); });
    el.setAttribute('data-accent', r.mode);
    return r;
  }

  var api = {
    DEFAULTS: DEF, build: build, apply: apply, teamColor: teamColor,
    parseHex: hex, toHex: toHex, luminance: lum,
    contrast: function (a, b) { var x = hex(a), y = hex(b); return x && y ? contrastRgb(x, y) : NaN; }
  };
  root.Theme = api;
  root.RandomMeTheme = api;
  if (typeof module !== 'undefined' && module.exports) module.exports = api;
})(typeof window !== 'undefined' ? window : globalThis);
