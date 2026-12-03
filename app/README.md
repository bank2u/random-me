# Random Me

Randomizes the reporting order for team meetings: the order of the teams, and the order of people inside each team.
A single static page. No server, no internet, no install.

## Use it

1. Copy the whole `app` folder anywhere (a USB stick, a shared drive, your desktop).
2. Double-click `index.html`. It opens in your browser and works offline.
3. Click a name to mark that person absent (they are skipped; a refresh brings everyone back), then press **Shuffle**.

Use a current browser (Chrome, Edge, Firefox or Safari from 2023 or later).

## Change the title, teams and people

Open `config.js` in any text editor (Notepad is fine), edit it, save, and refresh the page (F5). It is the only file you need to edit.

- `title` / `subtitle`: the heading of the page.
- `teams`: one entry per team, each with a `name` and a list of `members`. Thai, English or mixed names are fine.
  Team names must be unique, and so must the names inside one team.
- `lead` (optional, per team): the team lead, e.g. `lead: "Somchai"`. The lead always speaks last in their team and their row
  has a subtle tint. They may or may not also be listed in `members` (same person either way). Mark them absent like anyone
  else and the team simply has no lead that round. Leave the line out for a team without a lead.
- `color` (optional, per team): a `#RRGGBB` colour for that team's small colour bar.
- Keep the quotes and commas. If something is wrong, the page shows a "config.js needs a fix" screen that lists what to correct.

### Company (CI) colours

```js
theme: {
  primary:    "#D6401A",   // required: your brand colour
  secondary:  "#15171A",   // optional: text/lines colour (dark)
  background: "#F4F1EA",   // optional: page colour (light)
}
```

The primary colour is used for the Shuffle button, the first team's number and the focus outline. Text on the button
switches between white and dark automatically, and colours that would be hard to read are adjusted (a very light
brand colour such as yellow is shown as a bar behind the first number). The background must be light and the text
colour dark; otherwise the defaults are used and a note appears on the page.

## Keyboard shortcuts

| Key | Action |
|---|---|
| `Space` or `Enter` | Shuffle / Shuffle again |
| `Esc` | Back to the list (from the result) |
| `Tab` | Move between names and buttons |

When a name or button has focus, `Space`/`Enter` does what that button says (for a name: mark absent).

## Development

`npm test` (or `node --test tests/*.test.js`) runs the unit tests. No dependencies. Fonts (Anuphan, Big Shoulders Display) and
icons (Lucide) are bundled; licences are in `fonts/` and `LICENSES.md`.
