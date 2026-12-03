# Random Me — UX / UI spec (v1)

The developer follows this document and `docs/mockup.html` exactly. The mockup's CSS (everything above the
"MOCKUP-ONLY" comment) and its `Theme` engine and `play()` function are the reference implementation: copy them,
don't re-invent them. Working text is English and so is every UI string (§9). Team and member names come from config and may be
Thai, English or mixed — both scripts must look good side by side.

Screenshots of the mockup (Chromium, deviceScaleFactor 1) are in `docs/mockup-*.png`:
- 1440, 1024, 390: `mockup-<w>-prepare-3x30.png`, `mockup-<w>-result-3x30.png`, `mockup-<w>-result-1team.png`,
  `mockup-<w>-config-error.png`
- 1440, 390: `mockup-<w>-shuffle-mid.png` (frozen ~330 ms into the split-flap)
- 1440 CI variants: `mockup-1440-result-3x30-ci-{red,blue,green,yellow}.png` (default vermilion is the plain file)

Open the mockup with `?ci=red|blue|green|yellow` to switch theme; click "Shuffle again" to play the shuffle.
The mockup also renders a 6-team board (`result-6teams` frame) for reference; it is not screenshotted.

---

## 0. Concept — "The Board"

The app is a **departure board printed on paper**. A team meeting is a running order; the screen is the board
everyone in the room reads.

- **The numerals are the hero.** Team order is set in a condensed display face at poster size (`01`, `02`, `03`),
  zero-padded like a platform board. Member order uses the same face, small and grey, like timetable stops.
- **Rules, not cards.** No boxes, no shadows, no pills. Structure comes from a 3px ink rule under the heading,
  1px hairline rules between rows, and 1px vertical rules between team columns — a printed timetable.
- **Each team is a "line".** Like metro lines, every team has a line colour shown as one short 44×8 bar above its
  number. That is the only place team colour appears.
- **One accent.** The company's CI colour (config `theme.primary`) is used for exactly three things: the first
  team's numeral ("first up"), the primary button, and the focus ring. Everything else is ink on paper.
- **Asymmetric by content.** Columns are not equal by default: a team that needs two sub-columns of names gets a
  1.7× wide column. One team gets a 4/12 + 8/12 editorial split, not a lonely centred card.
- **Signature moment: split-flap.** On shuffle, every numeral and name on the board flips through values like a
  Solari board and settles left to right, top to bottom, in ≤ 1.2 s. It is the only real animation in the app.

What it deliberately is **not**: a card grid, rounded pills, soft shadows, gradient buttons, a centred hero, a
blue/purple SaaS palette, emoji, confetti.

---

## 1. Principles

1. Readable from the back of the room first; pretty second (we got both by making type do the work).
2. 3 teams / ~30 people fit on one 1440×900 screen with no scrolling — and on 1024×768.
3. Every screen has one obvious action, always on screen in the sticky bar.
4. Motion only where it means something: the shuffle. Everything else is instant or a 150 ms colour change.
5. Theme from one CI colour, guarded so no input can make text unreadable.

---

## 2. Layout

### 2.1 Shell (both states)

```
┌ head ──────────────────────────────────────────────────────────────┐
│ subtitle (small, muted)                         meta (right, muted) │
│ TITLE                                                              │
├━━━━━━━━━━━━━━━━━━━━━━━━━━━━━ 3px ink rule (top of .board) ━━━━━━━━━━┤
│ .board: one column per team, 1px vertical rules between            │
│                                                                    │
├──────────────── 2px ink rule (top of sticky .bar) ─────────────────┤
│ tally: 3 teams  28 people  2 absent        [secondary] [PRIMARY]     │
└────────────────────────────────────────────────────────────────────┘
```

- `.wrap`: max content width 1328px, side gutter `clamp(16px, 4vw, 56px)`. Left edge of title, board and tally
  are the same line; right edge of meta, board and primary button are the same line.
- `.head`: title stack on the left; on the right `head__meta` (prepare: the hint; result: "Drawn at 09:41").
  Meta is hidden under 640px.
- `.bar`: `position: sticky; bottom: 0`, sheet colour (paper lightened 55% toward white), 2px ink top rule, 76px min
  height, 56px buttons. It never scrolls away.
- Under 640px the bar wraps: tally on its own line, buttons share the full width below (secondary is first).

### 2.2 Prepare state

Same board grid as the result, so switching states doesn't re-learn the layout.

Per team column (`.col`):
1. 44×8 line bar in the team colour (hollow 2px outline when the whole team is absent).
2. Head row: team name (20–28px / 700) left; present/total count right in the display face (26–34px), e.g.
   **14**/15 (present in ink, `/15` muted). Whole team absent: replace the count with the tag "All absent · skipped".
3. Roster: one row per member, each row a `<button aria-pressed>`; **min height `clamp(44px, 7vh, 64px)`** — the
   rows grow with the screen height (fixed 48px under 640px) so 3 teams / 30 people fill a 1440×900 board instead of leaving the lower
   third empty; 1px rule above each row; a square marker of `.62em` (filled ink = here, hollow muted = absent)
   then the name (18–24px / 500, `clamp(18px, .6vw + 15px, 24px)`).
   Absent row: name muted + 2px line-through, hollow square, `user-round-x` icon at the row's right end.
   Hover (fine pointer): row background `--hover`. No movement.
4. Roster sub-columns: 2 when the team has more than 10 members, filled column-major (top-down, then right).

Bar: tally left, primary "Shuffle" + `Space` key cap right.

### 2.3 Result state

Per team column, in draw order left → right (then next row for 5+ teams):
1. 44×8 line bar (team colour — stays with the team across shuffles; colour is by config index, never by rank).
2. Rank numeral `01`… in the display face, 800 weight. Rank 1 is `--accent-text`; others are `--ink`.
3. Team name (700) **under** the numeral (beside it only on phones and on 4+ team boards).
4. Member list: rows separated by 1px rules; each row = member number (`01`, display face 700, muted, fixed
   1.25em column) + name (Anuphan 500, ink). Filled column-major when there are sub-columns.

Bar: tally left; secondary "Edit list" + `Esc`, primary "Shuffle again" + `Space`.

### 2.4 Per width

| | 1440 | 1024 | 390 |
|---|---|---|---|
| Board columns (3 teams) | 3, weighted (e.g. 1 : 1.7 : 1) | 3, weighted | 1 (stacked) |
| Board columns (4 teams) | 4 | 2 | 1 |
| Board columns (5+ teams) | 3 (≤6 teams) / 4 (7+), rows | 2 | 1 |
| Member sub-columns | per §3 | per §3 | always 1 |
| Team name | under numeral | under numeral | beside numeral |
| Head meta / hint | shown | shown | hidden |
| Key caps in buttons | shown | shown | hidden |
| Vertical rules | yes | yes | no; teams separated by a 1px top rule |

Breakpoints: `max-width: 1100px` (4+ teams → 2 columns; column side padding 20px, member gaps tighten so
two sub-columns of Latin names like "Marta Kowalska" don't wrap at 1024), `860px` (all multi-team boards → 2 columns; 1-team
board stops splitting), `640px` (phone). Short screens `max-height: 820px` (1024×768, 1366×768) tighten row
padding and scale rank numerals to 85% — type size of names does not shrink.

---

## 3. Adapting to team count and member count

JS sets on `.board`: `data-n="1|2|3|4|many"` (many = 5+), `style="--cols:N; --tpl:…"`, and on each members list
`--mcols` (sub-columns) and `--mrows = ceil(M / mcols)`.

### 3.1 By team count (result)

| Teams | Columns | Rank numeral | Team name | Member name | Member no. |
|---|---|---|---|---|---|
| 1 | 1 column split 4fr / 8fr: numeral + name left, members right | 140–220px | 30–44px | 26–44px | 24–38px |
| 2 | 2 | 96–144px | 26–36px | 22–30px | 20–28px |
| 3 (target) | 3 | 84–120px | 24–32px | 19–30px (`1.6vw + 7px`: 23px at 1024) | 18–27px |
| 4 | 4 (2 under 1100px) | 64–88px | 21–26px | 19–23px | 18–21px |
| 5–6 | 3 per row | 64–88px | 21–26px | 19–23px | 18–21px |
| 7–12 | 4 per row | 64–88px | 21–26px | 19–23px | 18–21px |

All sizes are `clamp()` in the CSS (`.board--result[data-n=…]`); values above are the min–max (max reached at
1440). With 7+ teams the board scrolls; the sticky bar keeps actions reachable. That is acceptable — the stated
target is 3 teams.

**1 team** must not feel empty: the 4/12 + 8/12 split puts a 220px `01` and the team name on the left and the
members in large type (44px) across up to three sub-columns on the right. See `mockup-1440-result-1team.png`.

### 3.2 By member count (sub-columns per team)

| Teams on board | 1 sub-column | 2 sub-columns | 3 sub-columns |
|---|---|---|---|
| 1 | M ≤ 6 | 7–12 | 13+ |
| 2 | M ≤ 8 | 9+ | – |
| 3 | M ≤ 9 | 10+ | – |
| 4+ | M ≤ 8 | 9+ | – |
| Prepare (any) | M ≤ 10 | 11+ | – |

**Weighted columns:** on boards with 2–4 teams, when any team has 2 sub-columns, `--tpl` gives each column
`minmax(0, 1.7fr)` if it has 2 sub-columns, else `minmax(0, 1fr)`. Example 3 teams with 7 / 14 / 7 members →
`1fr 1.7fr 1fr`. Otherwise columns are equal. Under 860px `--tpl` is cleared.

Verified (Chromium screenshots): 3 teams / 28–30 people incl. one 15-member team fit with no scrolling at
**1440×900 and 1024×768**, member names 30px and 23px respectively, with a Thai/English mix of names. 1 team / 12 people fits at both.

### 3.3 Prepare state

Same column rules as the result (columns = teams, up to 3/4 per row; weighted when a roster has 2 sub-columns).
3 teams / 30 people fits 1440×900 and 1024×768.

---

## 4. Theme and tokens

### 4.1 Config input

```js
window.APP_CONFIG = {
  title: "Weekly report order",
  subtitle: "Product team sync",
  theme: {
    primary: "#E4002B",      // required — the CI colour
    secondary: "#1A1A1A",    // optional — ink (text, rules). default #15171A
    background: "#FAF7F2",   // optional — paper. default #F4F1EA
  },
  teams: [ { name: "Frontend", members: [...], color: "#0F7A5C" /* optional */ }, ... ],
};
```

Accepted colour format: `#RGB` or `#RRGGBB` only (case-insensitive). Anything else → default + notice (§9.4).
If `theme` is missing entirely, use `primary: "#D6401A"` (vermilion) and the defaults.

### 4.2 What derives from what

`app/js/theme.js` = the mockup's `Theme` module. It runs before first render, computes every value below in JS,
and writes them on `<html>` with `style.setProperty`; it also sets `<html data-accent="text|fill">`.
JS is the single source of truth (works the same in every browser over `file://`); CSS keeps the defaults so the
page is still readable if JS fails.

| CSS custom property | From | Rule |
|---|---|---|
| `--primary` | `primary` | as given |
| `--paper` | `background` | as given; **guard:** relative luminance < 0.80 → default (light theme only) |
| `--ink` | `secondary` | as given; **guard:** contrast with paper < 10:1 → default `#15171A` |
| `--accent-text` | primary + paper | see 4.3 |
| `--on-primary` | primary | white or ink, whichever has higher contrast on `--primary` |
| `--muted` | ink + paper | `mix(ink, paper, 42%)`; reduce the paper share in 2% steps until ≥ 4.6:1 on paper |
| `--team-1…8` | primary hue + paper | see 4.4 |
| `--rule` | CSS | `color-mix(in srgb, var(--ink) 16%, var(--paper))` |
| `--sheet` | CSS | `color-mix(in srgb, #fff 55%, var(--paper))` (bar ground) |
| `--hover` | CSS | `color-mix(in srgb, var(--ink) 5%, var(--paper))` |
| `--primary-hover` | CSS | `color-mix(in srgb, var(--primary) 86%, var(--ink))` |
| `--pending` | CSS | `color-mix(in srgb, var(--ink) 30%, var(--paper))` (numerals while flipping; decorative) |
| `--danger` | fixed | `#B42318` (config errors only) |

`color-mix()` needs Chrome 111 / Firefox 113 / Safari 16.2 — fine for this app. If an older browser must be
supported, compute these four in `theme.js` too (the mixing function is already there).

### 4.3 Accent guardrails (`--accent-text`, `data-accent`)

`--accent-text` is only ever used for ≥ 64px numerals and the 3px focus ring, so the target is **3:1** on paper
(WCAG large text / non-text contrast).

| CI contrast on paper | Mode | Result |
|---|---|---|
| ≥ 3:1 (red, blue, green, vermilion) | `text` | `--accent-text = primary` |
| 2–3:1 (mid orange, cyan) | `text` | darken in OKLCH (same hue and chroma, lower L in 0.01 steps) until 3:1 |
| < 2:1 (yellow, pastel, light cyan) | `fill` | `--accent-text = ink`; rank 1 numeral stays ink and gets a CI bar behind its base (`box-shadow: inset 0 -.14em 0 var(--primary)`); the CI is never muddied into an olive |

Primary button: `background: var(--primary); color: var(--on-primary)` — a yellow CI gets ink text
automatically (see `mockup-1440-result-3x30-ci-yellow.png`). Because the button is 21px/600 with a 2px border
on the secondary, its label meets AA in every case the engine allows.

### 4.4 Team line colours

Harmonised with the CI, but constrained so every line is clean and distinct (no olive, khaki or mud):

1. Candidates: hues every 15° on the OKLCH wheel.
2. Skip the **55°–135° band** (mustard / olive / khaki / yellow-green) — at the lightness needed for contrast these
   read as dirt on paper.
3. Skip **±40° around the CI hue**, so no team line is confused with the accent.
4. For each hue take L 0.52, C 0.15 (chroma reduced until in sRGB gamut), lowering L until ≥ 4.5:1 on paper;
   **drop the hue if its chroma ends below 0.11** (no greys).
5. Pick 8 by farthest-point sampling, starting from the hue opposite the CI. Config order follows pick order, so
   teams 1–3 (the common case) are always far apart on the wheel.
6. Neighbouring hues (sorted by hue) alternate lightness: every second one is re-made at L 0.58 (kept ≥ 3.2:1),
   so even close hues separate by value.
7. Near-neutral CI (chroma < 0.04: black, grey): no CI band is skipped and sampling starts at 250°.

Team `i` (config order) uses `--team-(i mod 8 + 1)`. Output for the tested CIs (teams 1–8):

| CI | Lines |
|---|---|
| vermilion `#D6401A` | `#0C82BF #B6508E #0A7E3A #6358BA #8949A3 #1F68BC #5872D2 #8962C5` |
| red `#E4002B` | `#0C82BF #0A7E3A #AA55A4 #6358BA #1F68BC #5872D2 #8962C5 #8949A3` |
| blue `#0B3D91` | `#C0571E #0A7E3A #9B5BB6 #A93B65 #C24D5D #AF3E30 #974391 #B6508E` |
| green `#00843D` | `#AA55A4 #0D70A4 #C0571E #6358BA #A93B65 #C24D5D #AF3E30 #337BD0` |
| yellow `#FFD100` | `#5872D2 #A94608 #1B9247 #AA55A4 #A93B65 #0D70A4 #7750B1 #C24D5D` |

The line bar is a non-text graphic, so its requirement is 3:1 on paper (all are ≥ 3.2:1). With 7–8 teams some
hues are inevitably 30° apart; the alternating lightness plus the team name keep them apart.

A per-team `color` in config overrides its line colour, validated the same way (hex only; darkened in OKLCH to
≥ 3:1 on paper if needed).

Line colour is only used for the 44×8 bar; text is never set in a team colour.

### 4.5 Default contrast (vermilion CI, default paper/ink)

| Pair | Ratio | Level |
|---|---|---|
| ink `#15171A` on paper `#F4F1EA` | 15.9:1 | AAA |
| muted (computed `#6A6A69`) on paper | ≥ 4.6:1 (engine-enforced) | AA (member numbers, meta, notes only) |
| accent `#D6401A` on paper (≥ 84px numeral) | 4.0:1 | AA large |
| white on primary `#D6401A` (button) | 4.56:1 | AA |
| team lines on paper | ≥ 3.2:1 | above 3:1 non-text |

Names (the thing people read) are always ink: AAA everywhere.

### 4.6 Spacing, radii, rules, shadows

- Spacing scale: 4, 8, 12, 16, 24, 32, 48, 64 (`--s-1`…`--s-8`). Column padding 24 top / 32 sides; member row
  padding `.22em` top `.2em` bottom (scales with name size); bar padding 12.
- Radii: `--r-sm` 3px (key caps, tags), `--r-md` 4px (buttons). Nothing else is rounded.
- Rules: 3px ink (top of board), 2px ink (top of bar, secondary button border), 1px `--rule` (rows, columns).
- Shadows: **none.** The rank-1 CI bar in `fill` mode is an inset box-shadow used as a fill, not a shadow.

---

## 5. Typography

| Role | Family | Weights |
|---|---|---|
| All text: English UI copy and Thai/English names | **Anuphan** (Cadson Demak, OFL 1.1) | 400 (ship for safety), 500, 600, 700 |
| Numerals only (ranks, member numbers, tally, counts, error numbers) | **Big Shoulders Display** (OFL 1.1) | 700, 800 |

Why this pairing, now that the UI is English and names are mixed:

- **Anuphan carries both scripts in one face.** Its Latin was drawn with its Thai (matched x-height to Thai
  body height, same stroke contrast and weight steps), so a column alternating "Priya Raman" and "ภาณุพงศ์"
  reads as one typeface, not a Thai font with a fallback Latin. It is loopless and contemporary, not the
  old-fashioned looped textbook style. Checked in the screenshots: mixed rows share baseline, colour and rhythm.
  I considered IBM Plex Sans Thai + Plex Sans (good, but more technical/cold, and a second Latin family) and a
  separate Latin display face for headings (rejected: team names in headings can be Thai, so a Latin-only
  heading face would fall back mid-word).
- **Big Shoulders Display is the distinctive Latin face**, restricted to digits — the part of the board that is
  always Latin. Its tall condensed numerals (wayfinding signage) give the departure-board voice and stay huge
  without stealing width. Two families, strict roles: words in Anuphan, numbers in Big Shoulders.
- English UI words (buttons, tally words, meta) are Anuphan 500/600 in sentence case — no tracked capitals.

Bundling (`app/fonts/`): woff2 for Anuphan 400/500/600/700 (Thai + Latin + Latin-ext subsets, for names like “Kowalska”, “Lindqvist”, “Nguyễn”) and Big Shoulders Display
700/800 (Latin subset is enough — digits only). Include `OFL.txt` for both. `@font-face` with
`font-display: swap`. Fallback stack: `"Anuphan","Noto Sans Thai","Leelawadee UI","Thonburi",system-ui`.
(`@fontsource/anuphan` on npm ships the woff2 files; Big Shoulders Display is on Google Fonts / its GitHub repo.)

Sizes (min → max via `clamp`, max at ≥ 1440):

| Element | Size | Weight | Line-height |
|---|---|---|---|
| Subtitle | 14 → 16 | 600, muted | 1.4 |
| Title | 24 → 34 | 700 | 1.3 |
| Head meta / hint | 15 → 17 | 500, muted | 1.55 |
| Prepare team name | 20 → 28 | 700 | 1.3 |
| Prepare count | 26 → 34 display | 800 | .82 |
| Roster name | 18 → 24 | 500 | 1.3 |
| Result rank / team / member | see §3.1 | 800 / 700 / 500 | .82 / 1.2 / 1.3 |
| Tally numerals | 40 display (32 phone) | 800 | .8 |
| Tally words | 18 | 600 | |
| Button | 18 → 21 | 600 | 1 |
| Key cap | 14 | 600 | 1 |
| Error title / item | 26 / 19 | 700 / 400 | 1.35 |

Rules: numerals use `font-variant-numeric: tabular-nums`; zero-pad ranks and member numbers to 2 digits
(`String(n).padStart(2,'0')`). `<html lang="en">`; names are not tagged (unknown language), Chrome still
line-breaks Thai by dictionary. Names wrap with `overflow-wrap: break-word` — **never** `anywhere` (it splits
Thai words mid-syllable). Never truncate a name with ellipsis.

---

## 6. Icons (Lucide, inline SVG, stroke 2, `currentColor`)

| Control / place | Lucide name |
|---|---|
| Primary "Shuffle" | `shuffle` |
| Primary "Shuffle again" | `refresh-cw` |
| Secondary "Edit list" | `arrow-left` |
| Absent member row (right end) | `user-round-x` |
| Prepare hint | `mouse-pointer-click` |
| Config error title / theme notice | `triangle-alert` |

Paths for all six are in the `<symbol>` sprite at the top of `mockup.html` (lucide-static 1.86, ISC licence —
keep the licence comment). Sizes: 22px in buttons, 18px elsewhere, 30px in the error title. Icons are
`aria-hidden="true"`; every control has a text label.

---

## 7. Motion

Tokens: `--ease: cubic-bezier(.2,.8,.2,1)` (UI), `--ease-enter: cubic-bezier(.22,1,.36,1)` (settling).
Only `transform`, `opacity`, `color`, `background-color`, `border-color` animate. No layout properties.

### 7.1 Split-flap shuffle (signature, ≤ 1.2 s)

Trigger: primary button, `Space` or `Enter` (prepare or result).

1. **t = 0** — compute the draw. Render the result board immediately in its **final layout** (final names in the
   DOM). Button → disabled, label "Shuffling…". Each rank, team name and member name cell gets class `has-spin`
   (its real text `visibility: hidden`) and an absolutely-positioned, single-line `.spin` overlay
   (`white-space: nowrap; overflow: hidden`). Because the real text holds the layout, **nothing reflows** during
   the shuffle, however long the names are.
2. **Spin** — every 80 ms each overlay gets a random value (rank: random 2-digit number; team name: random team;
   member: random name from the same team) and plays a flap:
   `rotateX(-88deg) opacity .15 → rotateX(0) opacity 1`, 70 ms, `--ease-enter`, `transform-origin: 50% 60%`.
   Overlays are muted; spinning rank numerals are `--pending` grey.
3. **Settle columns left → right** — column `i` settles at `380 + i · min(120, 320 / N)` ms (last column ≤ 700 ms).
   Rank and team name: remove overlay, flap the real text in (220 ms, `--ease-enter`). Rank 1 turns accent
   at this moment — the "first up" lands.
4. **Cascade members top → bottom** (column-major order) — member `j` settles at
   `columnSettle + 40 + j · min(24, 240 / M)` ms with a 200 ms flap.
5. **End ≤ 700 + 40 + 240 + 200 = 1180 ms.** Re-enable buttons (label "Shuffle again"), move focus to the primary
   button, announce the result in the live region (§9.5), stamp "Drawn at HH:MM".

Guards: ignore `Space`/`Enter` while spinning. `Esc` while spinning cancels all timers and goes to prepare.
Use one `setInterval` per board (not per cell) in the real app; WAAPI `element.animate()` for flaps.

### 7.2 Everything else

| Interaction | Motion |
|---|---|
| Button hover (fine pointer) | fill → `--primary-hover` / `--hover`, `translateY(-1px)`, 150 ms `--ease` |
| Button press | `translateY(1px) scale(.985)`, 90 ms |
| Roster row toggle | marker fill + text colour 120–150 ms; strike-through appears instantly; nothing moves |
| Roster hover | background `--hover`, 150 ms |
| Tally numbers | update instantly (no count-up) |
| Result → prepare (`Esc` / button) | instant swap; focus to the first roster row of the first team |
| Focus ring | 3px `--accent-text`, offset 2px, no transition |

### 7.3 Reduced motion (`prefers-reduced-motion: reduce`)

No spin, no flaps, no hover translate. On shuffle the final board appears with a single 150 ms opacity fade
(the board element, not per cell); colour transitions become instant. The live-region announcement and focus
move still happen.

---

## 8. States and edge cases

| State | Behaviour |
|---|---|
| Absent member | Row: hollow square, muted + line-through name, `user-round-x` icon; `aria-pressed="true"`. Excluded from the draw. Click again to restore. In-memory only (refresh = everyone present). |
| Whole team absent | Line bar becomes a 2px outline; name muted; count replaced with tag "All absent · skipped". Team is not drawn and not counted in the tally’s team number. |
| Everyone absent | Primary disabled, label "Nobody to shuffle"; tally note "Everyone is marked absent — tap a name to bring them back". `Space` does nothing. |
| Empty config (`teams: []`) | Config error screen (§9.4). |
| Invalid config | Config error screen: title, numbered list of every problem found, how to fix. Never a blank page. Bar hidden. |
| Invalid theme colour | Non-blocking: app renders with the default for that input; one muted notice line with `triangle-alert` above the board (§9.4). |
| Very long name | Wraps onto 2–3 lines inside its cell (`break-word`), never truncated; the row grows, the number stays on the first line (baseline-aligned). Rows beside it keep their own height (grid row). |
| Very long team name | Wraps under the numeral; never truncated. |
| Very long title | Wraps; head meta stays bottom-aligned on the right. |
| 1 team | 4/12 + 8/12 split (§3.1). Shuffle still flips rank (always lands on `01`) and members. |
| 12 teams | 4 columns × 3 rows at 1440; page scrolls; bar sticky. |
| 1 member | One row; list still has its top rule. |
| 15 members | 2 sub-columns (8 + 7) on 2–4 team boards; 3 sub-columns on a 1-team board. |
| > 15 members | Not an error; same rules (sub-columns cap at 2 on multi-team boards, the column just gets taller). |
| JS disabled | `<noscript>` message (§9.6). |

---

### 8a. Team lead

Optional `lead` per team (R15). The lead always speaks last in their team; the rest are shuffled. The lead is one person
whether or not they are also listed in `members` (de-duplicated; if not listed, they are added to the end of the
prepare roster). They are a normal toggleable row: marked absent, the team just has no lead that round; a team that
contains only its lead still counts.

Visual: no badge, label or text. The lead's row (prepare roster row and result member row) gets `.is-lead`: a soft
tint of the team's line colour (`color-mix(in srgb, var(--team) 11%, transparent)`) plus a 3px inset tick in the team
colour at the row's left edge (hover 17%; absent: no tint, faded tick). Names stay ink, so contrast is unchanged in every CI theme.
Config error: "Team “{name}”: `lead` is empty. Use a name, or delete the line."

---

## 9. Copy (English UI)

Voice: short, plain, sentence case, no exclamation marks. Numbers in the tally and counts are set in the display
face; the words around them in Anuphan. Use the typographic apostrophe (’) and ellipsis (…).

### 9.1 Prepare

| Where | String |
|---|---|
| Hint (head meta) | Tap a name to mark absent |
| Team count | `{present}/{total}` (numerals only, e.g. 14/15) |
| Whole team absent tag | All absent · skipped |
| Absent row (visually hidden suffix for screen readers) | (absent) |
| Roster group label (aria-label) | {team} members |
| Primary | Shuffle |
| Primary, nobody left | Nobody to shuffle |
| Tally note, nobody left | Everyone is marked absent — tap a name to bring them back |

### 9.2 Result

| Where | String |
|---|---|
| Head meta | Drawn at {HH:MM} (24-hour) |
| Hidden heading | Draw result |
| Primary | Shuffle again |
| Primary while spinning | Shuffling… |
| Secondary | Edit list |

### 9.3 Bar / shared

| Where | String |
|---|---|
| Tally (visual) | **{n}** team / teams · **{p}** person / people · {a} absent — rendered as big numeral + word groups, e.g. "**3** teams  **28** people  2 absent"; the absent part only when a > 0 |
| Tally (text form, e.g. for screen readers) | 3 teams · 28 people · 2 absent |
| Key caps | Space · Esc |
| `title` fallback if config has none | Report order |

Pluralise: 1 team / 2 teams, 1 person / 2 people.

### 9.4 Config errors and notices

Error screen title: **config.js needs a fix**
Summary line: **{n} problem(s) found. Fix them, save, then refresh this page (F5).**

| Problem | Message |
|---|---|
| `APP_CONFIG` missing (file absent or syntax error) | Couldn’t read the settings. Check that config.js is in the same folder as index.html and has no typos — a missing comma or quote is the usual cause. |
| `teams` missing / not an array | No team list found. config.js needs `teams: [ ... ]`. |
| `teams` empty | No teams yet. Add at least one team to `teams`. |
| team name empty | Team {i} has no name (`name` is empty). |
| duplicate team name | Two teams are called “{name}” (teams {i} and {j}). |
| `members` missing / not an array | Team “{name}”: `members` must be a list, e.g. `["Somchai", "Emily"]`. |
| `members` empty | Team “{name}” has no members. |
| member name empty | Team “{name}”: name {j} is empty. |
| duplicate member in a team | Team “{name}” lists “{member}” twice. |

`{i}`, `{j}` are 1-based. Error list items are numbered in the display face, `--danger` colour; wrap each message in a `<span>` (the `<li>` is flex).

Non-blocking notices (one line each, muted 15px with `triangle-alert`, above the board):

| Problem | Notice |
|---|---|
| `theme.primary` missing/invalid | theme.primary “{value}” isn’t a colour — using the default. Use #RRGGBB or #RGB. |
| `theme.background` not a colour | theme.background “…” isn’t a colour — using the default. Use #RRGGBB or #RGB. (A valid but dark colour is silently lightened to a pale tint of the same hue.) |
| `theme.secondary` not a colour | theme.secondary “…” isn’t a colour — using the default. Use #RRGGBB or #RGB. (A valid but light colour is silently deepened, same hue, to ≥10:1 on the background.) |
| team `color` invalid | Team “{name}” has an invalid colour — using an automatic one. |

### 9.5 Screen reader / live region

- Live region (`aria-live="polite"`, the tally `<p>`), after a shuffle:
  **Shuffled. {team} goes first, starting with {member}.**
- `lang="en"` on `<html>`.

### 9.6 No JavaScript

`<noscript>`: **This page needs JavaScript to run.**

---

## 10. Keyboard and accessibility

| Key | Prepare | Result |
|---|---|---|
| `Space` / `Enter` | shuffle (when focus is not on a roster row — on a row, Space/Enter toggles that row as a normal button) | shuffle again |
| `Esc` | — | back to prepare |
| `Tab` | rows in DOM order (team by team), then bar buttons | bar buttons |

- Roster rows are real `<button type="button" aria-pressed>`; `aria-pressed="true"` = absent.
- Board result is an `<ol>` of teams, each with an `<ol>` of members (order is semantic).
- Focus ring always visible (`:focus-visible`), 3px `--accent-text`.
- Touch targets ≥ 44px tall.
- Nothing conveys meaning by colour alone: absent = strike-through + hollow marker + icon; first-up = position +
  numeral `01` (accent is extra).

---

## 11. Notes for the developer

- `file://`: no fetch, no modules. Load order in `index.html`: `config.js` → `js/shuffle.js` → `js/theme.js` →
  `js/app.js`. `theme.js` exposes `window.RandomMeTheme = { build, apply }` (pure `build` can be unit-tested in
  node, same pattern as `shuffle.js`).
- Render with the exact classes and structure of the mockup's `prepare()` / `result()` functions:
  `.board.board--prep|--result[data-n][style=--cols,--tpl] > .col[style=--team] > .col__head > .rank.num.flap + .col__name.flap`
  and `ol.members[style=--mcols,--mrows] > li.member > .mno + .mname.flap > .txt`.
- Keep team colour assignment by config index so a team keeps its line colour across shuffles.
- The mockup's frame tags (`.frame`, `.mk-tag`) and the `?ci=` switcher are mockup-only.
- Fonts in the mockup come from Google Fonts; the app must not reference any network URL.
