# Realations architecture

A zero-server system with a strict rule: **the Google Sheet is the database;
everything else is a view with rules on top.**

```text
   spreadsheet person                    teammate (Viewer)                anywhere
        │                                     │                          │
        ▼                                     ▼                          ▼
  ┌─────────────┐                     ┌───────────────┐          ┌──────────────┐
  │ Google Sheet │                     │  Web App SPA  │          │ preview/     │
  │ (tabs/Tables)│  ◄── role-filtered ─│ (WebApp.html) │          │ index.html   │
  └──────┬──────┘      payloads        └───────┬───────┘          └──────┬───────┘
         │                                     │ google.script.run       │ mock
         ▼                                     ▼                         ▼
  ┌────────────────────────── Apps Script (the backend) ────────────────────────┐
  │ Setup.gs (menu, tables, charts, validations)   Permissions.gs (roles, rows)  │
  │ Automation.gs (onEdit audit, triggers, mail)   Dialogs.gs (CSV import)      │
  │ Portability.gs (vCard, backup)                 WebApp.gs (role-checked API) │
  └──────────────────────────────────┬──────────────────────────────────────────┘
                                     ▼
                     Gmail (reminders · digests · reports)
                     Drive (JSON backups, vCard files)
```

## The two layers

| Layer | Tech | Responsibility |
|---|---|---|
| **Data layer** | Google Sheet, 20 tabs, native Tables | Storage + a first-class UI (formulas, dropdowns, charts) |
| **Application layer** | Apps Script web app (`WebApp.html` via HtmlService, IFRAME mode) | Role enforcement, row-level visibility, app-grade UX |

Both surfaces call the **same Apps Script functions** to mutate data, so there
is exactly one place where business rules live. No sync, no webhooks, no cache
invalidation — the sheet *is* the state.

## Request lifecycle (web app)

```mermaid
sequenceDiagram
  participant V as Visitor (browser)
  participant S as HtmlService/WebApp.gs
  participant T as Spreadsheet (Tabs)
  V->>S: GET /exec (deploy URL)
  S->>T: read nothing yet — serves static SPA
  S-->>V: WebApp.html (vanilla JS + Chart.js)
  V->>S: google.script.run.apiBootstrap()
  S->>T: Session.getActiveUser() → resolve role (Users & Permissions)
  S->>T: read all tabs
  S-->>V: role-scoped payload (Manager-only rows REMOVED server-side)
  V->>S: apiAddActivity(...) etc.
  S->>T: role check → append row → audit log → recompute contact rollups
  S-->>V: {ok:true} → client refreshes via apiBootstrap
```

Key properties:

- **Filter before send.** Manager-only rows are removed *on the server* — a
  Viewer's browser never receives them. The client has no secrets to keep.
- **Every mutation is role-checked** in `WebApp.gs` (`_requireRole`) and logged
  to the Audit Log with old → new values.
- **The spreadsheet remains directly editable.** Sheet edits go through an
  installable `onEdit` trigger that writes the same audit trail, refreshes the
  People dropdown, and re-applies permissions when Users & Permissions changes.

## Permissions model

```
role(visitor) = admin_email            → Manager
              = Users & Permissions row → that role (if Active)
              = otherwise              → Settings.default_role (Viewer)
```

Enforcement happens in **two places, on purpose**:

1. **Web app (row-level):** `apiBootstrap` / `apiSearch` drop contacts with
   `Visibility = Manager only` for non-managers before responding.
2. **Google Sheet (tab-level):** `applyPermissions` protects system tabs
   (Settings, Users, Audit Log, Mail, Dashboard, README) for Managers only,
   data tabs for Managers+Editors, and wraps each Manager-only contact row in
   a range protection.

A shared Google Sheet cannot render different rows to different people — that
platform limitation is the reason the web-app layer exists.

## Native Tables

`_buildNativeTables` (Setup.gs) uses the **Sheets API v4 advanced service**:

```js
Sheets.Spreadsheets.batchUpdate({
  requests: [{ addTable: { table: { name: 'tbl_contacts',
    range: { sheetId, startRowIndex: 0, endRowIndex: N, … } } } }, …]
}, spreadsheetId);
```

Every data tab becomes a real Google Table (banding, column stats, table
views). If the advanced service is not enabled, the script detects
`typeof Sheets === 'undefined'`, keeps the classic styled ranges, and reports
what to enable — graceful degradation, never a crash. `appsscript.json`
declares the service for clasp users so this step disappears entirely.

## Automation

| Trigger | Handler | Effect |
|---|---|---|
| Installable onEdit | `handleVaultEdit` | audit row per edit; debounced refresh of People list / permissions / triggers |
| Time, daily (`reminder_send_hour`) | `runDailyJobs` | due + overdue reminder mails, birthday alerts, daily digest |
| Time, weekly Monday | `sendWeeklyReport` | weekly report to the Manager |

Recurring reminders reschedule **from their due date, not from "now"** — the
anti-drift behavior the original app implements. Idempotent trigger creation
(`createTimeTriggers`) deletes and recreates its own handlers only, so re-runs
never duplicate jobs.

## Auto work logs

Every write, from either surface, produces one audit row:

```text
Timestamp · User · Surface(Sheet|Web App|System) · Action · Tab · Target · Old→New
```

Sheet edits capture `e.oldValue` when the platform provides it (single-cell
edits); multi-cell edits log the range and new values. Web-app mutations log
the full semantic action (`CONTACT_UPDATED`, `TASK_COMPLETED`, …).

## Portability

- **CSV import** — paste a CSV in a dialog; quoted fields, header mapping
  (`first_name`, `last_name`, `gender`, `birthday`, `group`, `type`, `email`,
  `phone`, `city`, `country`, `company`, `job`, `tags`, `notes`, `how_met`),
  auto-IDs, rollup formulas.
- **vCard export** — one `BEGIN:VCARD … END:VCARD 4.0` per contact →
  Drive folder *Realations* (importable by phone contacts).
- **JSON backup** — every data tab + settings as one pretty-printed JSON file
  in the same Drive folder.

## Frontend notes

- One file, no framework, no build. State object `S` + view functions per route,
  string templates, event delegation via data attributes.
- Chart.js (CDN) for the dashboard; native EmbeddedCharts on the sheet side.
- All dynamic markup is escaped (`esc()`); values cross the API as plain
  strings (Spreadsheet `getDisplayValues()` semantics).
- `preview/index.html` is generated by `scripts/build_preview.py`: the same
  `WebApp.html` plus a mock `google.script.run` (Proxy-based, async like the
  real API) and demo data extracted from the template workbook — so the demo
  never drifts from the real domain model.

## Constraints & quotas (why it's built this way)

| Constraint | Consequence |
|---|---|
| Apps Script 6-min execution | everything is incremental, no long jobs |
| Consumer triggers: 90 min/day | daily/weekly jobs are tiny |
| `MailApp` ~100 mails/day (consumer) | reminders & digests only; failures logged, never retried blindly |
| HtmlService = sandboxed IFRAME | no external cookies; CDN scripts are fine |
| `Session.getActiveUser()` empty for anonymous visitors | deploy with "Anyone with a Google account"; unknown emails fall back to `default_role` |
| Google Sheet row-level ACL does not exist | the web app filters server-side (the entire reason this layer exists) |

## Design decisions worth knowing

1. **Idempotent setup.** `setupWorkspace` deletes-and-rebuilds tables, charts,
   validations, protections, triggers. Safe to run after every upgrade.
2. **Formulas for computed columns, not scripts.** Age, rollups, statuses are
   real spreadsheet formulas — visible, editable, and recomputed by Google
   even when edited outside the app.
3. **Lists tab as the single option source.** Dropdowns read ranges from the
   hidden tab; users extend lists once and every surface updates.
4. **Strings over typed payloads.** The API returns display strings exactly as
   `getDisplayValues()` sees them — the frontend never fights type coercion.
5. **Graceful degradation everywhere.** Missing advanced service, failed
   mail send, unknown visitor — every failure path has a defined behavior.
