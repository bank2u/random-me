# Random Me — Spec (v1)

An app that randomizes the reporting order for team meetings. A plain HTML page: no DB, no server, it runs straight from the file.

## 1. Agreed requirements

| # | Requirement | Decision |
|---|---|---|
| R1 | Multiple teams, configurable | Declared in `config.js` |
| R2 | Members of each team configurable | Array of member names per team in `config.js` |
| R3 | Randomize team order + member order within each team | Two-level Fisher–Yates shuffle (teams, then members in each team) |
| R4 | Easy to read, beautiful, animation only where needed (less is more) | See section 4 |
| R5 | Site title / team names / member names easy to configure | Edit the single file `config.js`, then refresh |
| R6 | HTML page, no DB | No backend; config is not stored in localStorage |
| R7 | English UI copy, light theme only | Team/member names may be Thai, so fonts must render Thai + Latin well |
| R8 | Results shown all at once | Rows enter one by one (stagger) |
| R9 | Absent members: click a name to exclude it from the draw temporarily | In-memory state only; a refresh restores everyone; a team with nobody left is not drawn |
| R10 | "Shuffle again" button | |
| R11 | Readable, modern (not dated) Thai font + modern icons | Font: Anuphan or IBM Plex Sans Thai (woff2); icons: Lucide (inline SVG) |
| R12 | Fully offline; copy the folder and open it | No CDN, no ES modules/fetch (because of `file://`); plain `<script src>` only |
| R13 | CI colour theming | `theme` in `config.js`; the UI derives all colours from it |
| R14 | Highly creative, distinctive design (avoid generic "UI slop") | One committed concept, described in UX.md |
| R16 | Moderator highlights who is speaking | Click a name in the result (or ↑/↓) → row fills with its team colour; one at a time |
| R17 | Team `name` may be empty | Shown as today's date, `dd-MMM-yyyy` |
| R18 | 1 team fills the screen | No "01" numeral; team name heads the board; member type is fitted to the laptop screen (no scroll, at most ~10% of names wrap) |
| R19 | Longer reveal that doesn't annoy | First draw ~2.4 s, later draws ~1.5 s; flips slow down before landing; Space/click skips |
| R20 | Reveal styles | `reveal`: board / countdown / scatter / mix (default mix: random, never twice in a row) |
| R21 | First speaker spotlight | On landing, the first speaker is auto-highlighted (team colour sweeps across the row, rest dims ~0.6 s) |
| R22 | Optional fixed first speaker per team | `first` per team: always speaks first in that team; can't also be `lead` |
| R15 | Each team may have a team lead who always speaks last in that team | Optional `lead` per team in `config.js`; may or may not also be in `members` (one person); absent lead = no lead that round; shown with a subtle tint, no badge (UX.md §8a) |

## 2. File layout

```
app/
  index.html        # the single page
  config.js         # ← the only file users edit
  css/style.css
  js/shuffle.js     # pure logic (no DOM), usable in browser and node tests
  js/app.js         # rendering + events
  fonts/*.woff2     # offline font + LICENSE
  icons/            # (if not inlined in the html)
tests/
  shuffle.test.js   # node --test
docs/
  SPEC.md, UX.md
```

## 3. config.js format

```js
window.APP_CONFIG = {
  title: "ลำดับการรายงานประจำสัปดาห์",
  subtitle: "Weekly Sync",            // optional
  teams: [
    { name: "Frontend", members: ["สมชาย", "สมหญิง", "อนันต์"] },
    { name: "Backend",  members: ["ปิยะ", "วรรณา"] },
  ],
  theme: {                            // CI (brand) colours
    primary: "#E4002B",               // required
    secondary: "#1A1A1A",             // optional
    background: "#FAF7F2",            // optional
  },
};
```

- The whole UI theme derives from `theme` (CI colours); text colour on top is picked automatically to stay readable (WCAG AA)
- `title` is used for both `<title>` and the page heading
- Per-team `color` is optional (otherwise assigned from the palette)
- Malformed config (no teams, empty names, duplicate names) → show an explanation on the page, never a white screen

## 3a. Capacity

- Typical: 3 teams, ~30 people total. Must support at least 3 teams.
- One team can have up to 15 members.
- A single-team setup must still look good.
- Primary device: laptop (1280–1536 px wide). Projector and phone are secondary.
- Accepted: 1 team with 13–15 members leaves empty space below; 3 teams / 31+ people with long Latin names may scroll slightly at 1440x900.
- Target: the 3-teams / ~30-people result fits on one 1440x900 screen (projector) without scrolling, with names still large.

## 4. Screens / behaviour

Two states on one page:

1. **Prepare** — heading, teams and members as chips; click a chip to toggle "absent" (strikethrough + dimmed); a big "Shuffle" button; a counter "x teams · y people"
2. **Result** — team order 1..N, each team with member order 1..M; large, clear order numbers readable on a projector; buttons "Shuffle again" and "Back to edit the list"

Animation (all honour `prefers-reduced-motion`):
- On shuffle: a short shuffle moment ≤ ~1.2s (names cycle fast, then settle), then the result
- Result enters team by team (stagger) with fade + small translate
- Gentle hover/press on buttons; nothing else

Keyboard: `Space`/`Enter` = shuffle / shuffle again, `Esc` = back to prepare

## 5. Logic (js/shuffle.js)

- `shuffle(array, rng = Math.random)` → a new array, original untouched (Fisher–Yates)
- `drawOrder(teams, absentSet, rng)` → `[{ name, members: [...] }]`, dropping absent members and empty teams
- `validateConfig(cfg)` → `{ ok, errors: [] }`
- Exposed as `window.RandomMe = {...}` and `module.exports` (when present) for node tests

## 6. Development workflow

1. Opus — requirements + spec (this document)
2. Opus UI/UX agent — drafts `docs/UX.md` + a static mockup
3. Sonnet dev agent — implementation + unit tests (`node --test`)
4. QA agent — functional tests with Playwright (file://, offline, edge cases) → failures go back to dev until they pass
5. Opus UI/UX agent — final proof (screenshots at 1440/1024/390 + projector)

## 7. Conventions

- Working documents (md) are in English; UI copy is English; names may be Thai.
