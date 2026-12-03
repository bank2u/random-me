# Random Me

Randomly orders team reports for a meeting: which team goes first, and the speaking order inside each team (the team lead always goes last).

- **Run:** copy the `app/` folder anywhere and double-click `app/index.html`. Works fully offline.
- **Configure:** edit `app/config.js` (title, teams, members, `lead`, `theme` CI colours). See `app/README.md`.
- **Tests:** `npm test` (unit) · `node tests/e2e/qa.e2e.js` and `node tests/e2e/qa-lead.e2e.js` (Playwright e2e).
- **Docs:** `docs/SPEC.md`, `docs/UX.md`, final screenshots in `docs/final/`.
