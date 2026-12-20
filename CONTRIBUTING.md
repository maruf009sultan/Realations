# Contributing to Realations

Thanks for considering a contribution!

## Dev setup

1. Clone and install [clasp](https://github.com/google/clasp): `npm i -g @google/clasp`
2. Create a Google Sheet, open **Extensions > Apps Script**, copy the script ID from the URL.
3. `cp .clasp.json.example .clasp.json` and paste your script ID.
4. `clasp login && clasp push` - this uploads `src/` (the manifest in `src/appsscript.json`
   enables the Sheets advanced service for you).
5. Run `setupWorkspace` once from the editor.
6. Hack on `src/*.gs` and `src/WebApp.html`, then `clasp push` again.
   (The Apps Script editor also works fine if you prefer copy/paste.)

## Ground rules

- Keep the domain model faithful to the source of inspiration
  ([naiba/bonds](https://github.com/naiba/bonds)) unless there is a strong reason not to.
- The spreadsheet remains the single source of truth: no web-app-only state.
- Keep everything vanilla (no build step, no frameworks) - the whole point is
  zero-server, zero-dependency.
- Test both surfaces: the Sheet tabs and the web app.
- Run `python3 scripts/build_preview.py` to refresh the offline demo after
  frontend changes, and include `preview/index.html` in your PR.

## PRs welcome

- UI polish (the web app is intentionally dependency-free HTML/CSS/JS)
- More importers/exporters (Google Contacts CSV dialects, full vCard fields)
- Localized mail templates
- Tests / lint configs for the Apps Script code

By contributing you agree your work is released under the MIT license.
