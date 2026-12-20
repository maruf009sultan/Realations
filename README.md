<div align="center">

<img src="docs/assets/banner.png" alt="Realations" width="830"/>

**Your relationships. Engineered.**

Realations is a self-hosted personal CRM that lives entirely in **one Google Sheet**.
No server. No binary. No Docker. No subscription.

A faithful, zero-infrastructure reimagining of [naiba/bonds](https://github.com/naiba/bonds)
(the Go + React rewrite of [Monica](https://github.com/monicahq/monica)) - rebuilt on
**Google Sheets + Apps Script**, where the spreadsheet is the database and a
dark-mode web app is the permission-enforcing application layer.

[![license](https://img.shields.io/badge/license-MIT-6366f1)](LICENSE)
[![platform](https://img.shields.io/badge/Google%20Apps%20Script-backend-4285F4?logo=googleappsscript&logoColor=white)](https://developers.google.com/apps-script)
[![database](https://img.shields.io/badge/Google%20Sheets-database-34A853?logo=googlesheets&logoColor=white)](https://sheets.new)
[![frontend](https://img.shields.io/badge/frontend-vanilla%20JS%20SPA-111827)](src/WebApp.html)
[![version](https://img.shields.io/badge/version-1.0.0-22D3EE)](CHANGELOG.md)
[![PRs welcome](https://img.shields.io/badge/PRs-welcome-brightgreen)](CONTRIBUTING.md)

[![GitHub stars](https://img.shields.io/github/stars/maruf009sultan/Realations?style=social)](https://github.com/maruf009sultan/Realations/stargazers)
[![GitHub forks](https://img.shields.io/github/forks/maruf009sultan/Realations?style=social)](https://github.com/maruf009sultan/Realations/network/members)
[![GitHub issues](https://img.shields.io/github/issues/maruf009sultan/Realations?style=social)](https://github.com/maruf009sultan/Realations/issues)

[Features](#-why-realations) · [Screenshots](#-the-web-app) · [Quick start](#-quick-start) · [Permissions](#-permissions--row-level-security) · [Demo](#-zero-install-demo) · [Docs](#-documentation) · [FAQ](#-faq)

</div>

---

## ✨ Why Realations?

Most personal CRMs ask you to choose: **a real app** (server, Docker, upgrades, cost)
or **a spreadsheet** (fast, but no app, no permissions, no automation).

Realations refuses to choose. It gives you both, backed by the same data:

| | Hosted CRMs (Monica…) | A plain Sheet | **Realations** |
|---|:---:|:---:|:---:|
| Your data stays in your Drive | ❌ | ✅ | ✅ |
| A real app with a UI | ✅ | ❌ | ✅ web app + sheet |
| Multi-user with **row-level** visibility | ✅ | ❌ | ✅ |
| Charts & dashboards | ✅ | manual | ✅ both surfaces |
| Reminders, digests, weekly report by email | ✅ | ❌ | ✅ |
| Servers, Docker, upgrades, bills | ❌ | — | **none** |
| Everything is a table you can touch | ❌ | ✅ | ✅ native Tables |

> **The idea in one line:** the Google Sheet *is* the database; Apps Script *is* the
> backend; the web app *is* the application layer that enforces who sees which rows.
> One source of truth, two surfaces.

## 🧭 Two surfaces, one brain

```mermaid
flowchart LR
  subgraph WEBAPP["Web App - application layer (dark SPA)"]
    UI["Dashboard - contacts - activities<br/>tasks - reminders - gifts - mood<br/>audit feed (managers only)"]
  end
  subgraph GAS["Apps Script backend"]
    API["WebApp.gs API<br/>role-checked JSON endpoints"]
    MENU["Sheet menu + dialogs<br/>mood, +1 metrics, CSV import"]
    AUTO["Triggers - onEdit audit log,<br/>daily reminders, digests, weekly report"]
  end
  subgraph SHEET["Google Sheet - data layer (20 tabs as native Tables)"]
    TABS["Contacts - relationships - activities - notes<br/>reminders - tasks - gifts - loans - goals - pets<br/>life metrics - mood - users - settings - audit - mail"]
  end
  MAIL[("Gmail<br/>reminders, digests")]

  UI -- "google.script.run" --> API
  API --> TABS
  MENU --> TABS
  AUTO --> TABS
  AUTO --> MAIL
  API -- "role-scoped rows" --> UI
```

| Layer | What it is | Why it exists |
|---|---|---|
| 📊 **Google Sheet** | 20 tabs, native Tables, dropdowns, color coding, 4 native charts | The database - and a full UI for spreadsheet people |
| ⚙️ **Apps Script** | 7 backend modules (~1,200 lines) + triggers | Business rules, permissions, automation, mail |
| 🌐 **Web App** | Dependency-free dark SPA (Chart.js only) | An app-like face for daily use and for people you share *rows* with |

## 📸 The web app

<table>
  <tr>
    <td width="50%" valign="top"><img src="docs/assets/shot-dashboard.png" alt="Dashboard"/><sub><b>Vault dashboard</b> — 6 live KPIs, charts, mood, life metrics</sub></td>
    <td width="50%" valign="top"><img src="docs/assets/shot-contacts.png" alt="Contacts"/><sub><b>Contacts</b> — avatars, relationship chips, filters, per-row actions</sub></td>
  </tr>
  <tr>
    <td valign="top"><img src="docs/assets/shot-contact.png" alt="Contact detail"/><sub><b>Contact profile</b> — everything about one person in one modal</sub></td>
    <td valign="top"><img src="docs/assets/shot-reminders.png" alt="Reminders"/><sub><b>Reminders</b> — one-time &amp; recurring, with anti-drift rescheduling</sub></td>
  </tr>
</table>

<details>
<summary><b>🎬 The audit feed — every edit, from both surfaces (click to expand)</b></summary>
<br/>
<img src="docs/assets/shot-audit.png" alt="Audit feed"/>
</details>

## 🚀 Quick start

Two roads lead to the same place. **~10 minutes, either way.**

### Road A — no terminal (spreadsheet people)

1. **Make a copy** of [`template/Realations_Template.xlsx`](template/Realations_Template.xlsx) into your Google Drive
   (File → Make a copy → open the copy as a Google Sheet). It ships with 15 sample contacts and full demo data.
2. **Paste the code** — in the copy: *Extensions → Apps Script*. Recreate the 8 files from
   [`src/`](src/): seven `.gs` files (each one becomes a script file) plus one HTML file named exactly
   `WebApp` (contents of [`src/WebApp.html`](src/WebApp.html)).
3. **Enable the Sheets API** — in the Apps Script sidebar: *Services (+) → Google Sheets API*.
   This is what lets Realations build **native Google Tables**.
4. **Run `setupWorkspace`** once (authorize when asked). Tables, charts, dropdowns, checkboxes,
   protections, triggers and the *Realations* menu appear.
5. **Set your email** — Settings tab, key `admin_email` (the template ships with `your.email@gmail.com` as a placeholder).
6. **Deploy the web app** — *Deploy → New deployment → Web app*, **Execute as: Me**,
   **Who has access: Anyone with a Google account**. Copy the URL into Settings → `webapp_url`.

### Road B — clasp (developers)

```bash
git clone https://github.com/maruf009sultan/Realations.git
npm i -g @google/clasp && clasp login
cd Realations && cp .clasp.json.example .clasp.json   # paste your scriptId
clasp push                                             # appsscript.json enables the Sheets API service
```
Then run `setupWorkspace` once from the editor and deploy as in step 6 above.

📖 **Full walkthrough (deploy modes, sharing, troubleshooting): [docs/SETUP.md](docs/SETUP.md)**

### First five minutes after setup

| Do this | Where |
|---|---|
| Set `admin_email` to your own email | Settings tab |
| Add your people | Contacts tab or web app (*+ Add contact*) |
| Invite teammates (Manager / Editor / Viewer) | Users & Permissions tab |
| Share the Sheet (Editors as *Editor*, Viewers as *Viewer*) | Google Drive Share |
| Apply permissions once | Menu → *Realations → Apply Permissions* |
| Try the sample data, then clear it | Contacts tab (15 seeded rows) |

## 🔐 Permissions & row-level security

Google Sheets alone cannot show **different rows to different people** - that is exactly
why the web app exists. Realations enforces access in **two places**:

| Role | In the Google Sheet | In the web app |
|---|---|---|
| **Manager** | everything (Settings, Users, Audit, Mail are protected tabs) | everything + audit feed + *Send reminders now* |
| **Editor** | all data tabs; system tabs locked | create/update contacts, activities, tasks, reminders, gifts, loans |
| **Viewer** | view-only (share the file as Viewer) | read-only, and **"Manager only" rows are hidden server-side** |

- **Row-level visibility:** any contact with `Visibility = Manager only` is (1) hidden from
  non-managers in every web-app response *before* it reaches the browser, and (2) its sheet row
  is range-protected so only Managers can edit it in the Sheet itself.
- **Unknown visitors** get the `default_role` from Settings (default: Viewer) - they never
  see Manager-only people.
- Every mutation is **role-checked server-side** in `WebApp.gs` - the frontend has no secrets to keep.

## 🪵 Auto work logs & automation

An installable `onEdit` trigger writes an **automatic work log** for every edit from either
surface - who, when, which tab, which target, old value → new value:

```text
2026-12-19 09:12  your.email  Sheet      CONTACT_UPDATED   Contacts   Arif Hossain  +880 181 555 0102 → +880 181 555 0199
2026-12-17 19:26  your.email  Web App    TASK_COMPLETED    Tasks      Book anniversary dinner   Open → Done
2026-12-18 08:03  your.email  System     REMINDERS_SENT    Reminders  2 sent / 1 already handled / 0 without email
```

| Runs by itself | When | Where it lands |
|---|---|---|
| Auto work logs | every edit (sheet or web app) | Audit Log tab |
| Due + overdue reminders | daily at `reminder_send_hour` | contact email + Mail outbox |
| Birthday alerts | daily, `reminder_days_before` ahead | manager email |
| Daily digest | daily at `digest_hour` | manager email |
| Weekly report | Monday | manager email |
| Recurring reminders | after each send | rescheduled from the due date (anti-drift, like the app) |
| People dropdown | on contact edits | hidden Lists tab (dynamic dropdowns) |
| Permissions | on Users tab edits | sheet protections re-applied |

## 📊 The data layer

<details open>
<summary><b>Tab inventory</b> (click to collapse)</summary>
<br/>

| Tab | Columns | What it holds |
|---|---|---|
| **Contacts** | 30 | Full CRM record: identity, gender & pronoun, relationship group/type, birthday (+computed age), email, phone, WhatsApp, Telegram, city/country, religion, company & job, first met + how we met, stay-in-touch cadence, last talked to & interaction count (computed), needs-verification flag, **visibility**, tags, notes |
| **Relationships** | 6 | Person ↔ person graph with type and start date |
| **Activities** | 11 | The interaction log: date, person, category, type, summary, emotional state, location, duration |
| **Notes** | 8 | Pinned notes per contact with emotional state |
| **Reminders** | 11 | One-time & recurring (week/month/year), channel, computed status |
| **Tasks** | 9 | Status, priority, due date, computed days-left |
| **Gifts** | 8 | Occasion, state machine (Idea → Searched → Found → Bought → Offered), cost, link |
| **Loans** | 11 | Money & items, lent/borrowed, computed balance & status |
| **Goals** | 8 | Per-person goals with progress gradient |
| **Pets** | 7 | 10 pet categories, breed, birthday |
| **Life Metrics** | 5 | Event-log pattern: one row per "+1" (walked 10k, gym, read a chapter…) |
| **Mood** | 5 | The app's exact 5 levels (Awesome…Awful) with computed score |
| **Users & Permissions** | 9 | Email, role, row scope, can-send-mail / can-export, status |
| **Settings** | 4 | Every knob: admin email, currency, hours, digest, roles, visibility defaults |
| **Audit Log** | 8 | The auto work log |
| **Mail** | 3 | Editable `{{placeholder}}` templates + the outbox log |
| **Dashboard** | — | KPI header + 4 native charts (built by setup) |
| **Lists** (hidden) | 28 | Every dropdown's source of truth - add a value once, every dropdown updates |
| **Calc** (hidden) | 19 | Chart feeder ranges |
| **README** | — | The in-spreadsheet guide |

</details>

- Every data tab is a **real native Google Table** (banding, column stats, table filters) -
  created programmatically through the Sheets API advanced service.
- **Dropdowns are dynamic**: they read from the hidden Lists tab, and the People dropdown
  auto-refreshes itself when contacts change.
- **Color coding everywhere**: status chips (Overdue / Due Soon / Done), task states and
  priorities, gift states, loan states, mood levels, role badges, needs-verification amber,
  private-row red, zebra banding.
- 📖 Full column-by-column documentation: **[docs/SCHEMA.md](docs/SCHEMA.md)**

## 🎨 Color system

| Meaning | Where you see it |
|---|---|
| 🟣 Indigo `#6366F1` | the accent - buttons, active nav, chart primary |
| 🟢 Green | Done / Settled / Positive / Offered / Active |
| 🟠 Amber | Due Soon / Outstanding / Bought / needs-verification |
| 🔴 Red | Overdue / Negative / private (Manager-only) rows |
| ⚪ Slate | Neutral / Cancelled / Scheduled / Viewer |
| 🌈 Mood palette | Awesome → Awful in the app's exact five colors |

## 🧪 Zero-install demo

Don't even have a Google account handy? The repo ships a **fully offline, single-file demo**:

👉 **Open [`preview/index.html`](preview/index.html) in any browser.**

It is the *unmodified* web app frontend running against a local mock of `google.script.run`,
pre-loaded with the same sample data as the template - charts, search, add-contact,
record-mood and the audit feed all work. Regenerate it anytime with
`python3 scripts/build_preview.py`.

## 📚 Documentation

| Doc | What's inside |
|---|---|
| 🚀 [docs/SETUP.md](docs/SETUP.md) | Both install roads, deploy modes, sharing & permissions, mail system, automation schedule, updating, troubleshooting |
| 🧬 [docs/SCHEMA.md](docs/SCHEMA.md) | Every tab, every column, every dropdown list, every computed formula |
| 🏗️ [docs/ARCHITECTURE.md](docs/ARCHITECTURE.md) | The dual-layer design, request lifecycle, permission model, native Tables, quotas & design decisions |
| 🔄 [CHANGELOG.md](CHANGELOG.md) | Release history |
| 🤝 [CONTRIBUTING.md](CONTRIBUTING.md) | Dev setup with clasp, ground rules, PR ideas |

## 📁 Project structure

```text
Realations/
├── README.md                 ← you are here
├── LICENSE · CHANGELOG.md · CONTRIBUTING.md · .gitignore · .clasp.json.example
├── src/                      ← paste these into Apps Script (or `clasp push`)
│   ├── appsscript.json       ← manifest: scopes + Sheets API advanced service
│   ├── Config.gs             ← constants + helpers (IDs, settings, audit)
│   ├── Setup.gs              ← menu + one-shot idempotent workspace setup
│   ├── Permissions.gs        ← roles + row-level protection
│   ├── Automation.gs         ← triggers, mail system, KPIs
│   ├── Dialogs.gs            ← sheet dialogs + CSV import
│   ├── Portability.gs        ← vCard export, JSON backup
│   ├── WebApp.gs             ← doGet + the role-checked API surface
│   └── WebApp.html           ← the dark SPA (vanilla JS + Chart.js)
├── template/
│   └── Realations_Template.xlsx   ← ready-to-copy spreadsheet with sample data
├── preview/
│   └── index.html            ← offline single-file demo
├── scripts/
│   └── build_preview.py      ← regenerates the offline demo
└── docs/
    ├── SETUP.md · SCHEMA.md · ARCHITECTURE.md
    └── assets/               ← banner + screenshots
```

## 🛠️ Tech

| Piece | Choice | Note |
|---|---|---|
| Backend | Google Apps Script (V8) | ~1,200 lines of plain `.gs` |
| Database | Google Sheets | native Tables via Sheets API v4 (advanced service) |
| Frontend | Single-file HTML/CSS/JS | zero build step, zero dependencies |
| Charts | Chart.js 4 (CDN) in the web app; native embedded charts in the sheet | |
| Mail | `MailApp` | templates live in the Mail tab - edit them there |
| Backup | JSON export to Drive, vCard export, CSV import | |

## 🗺️ Roadmap

- [ ] Enforce per-user **row scope** (column is already scaffolded in Users & Permissions)
- [ ] Mobile layout polish for the web app
- [ ] Google Contacts CSV dialect presets
- [ ] i18n for mail templates
- [ ] QUnit tests for the `.gs` modules

## ❓ FAQ

<details>
<summary><b>Is my data really private?</b></summary>
Yes. Everything lives in your own Google Sheet / Drive. There is no third-party
server, no analytics, no telemetry. People you invite only ever reach your data
through the web app URL you share (and see only what their role allows).
</details>

<details>
<summary><b>Does it work on a free Google account?</b></summary>
Yes. Consumer accounts get the full feature set. Only the mail volumes differ
(~100 emails/day on free accounts) which is plenty for personal digests and
reminders. Apps Script triggers are limited to 90 min/day - also fine here.
</details>

<details>
<summary><b>What if I skip the Sheets API advanced service?</b></summary>
Nothing breaks - Realations detects it, keeps classic styled ranges instead of
native Tables, and tells you what to enable. (If you used `clasp push`,
`appsscript.json` enables the service for you automatically.)
</details>

<details>
<summary><b>Can I run this with my team?</b></summary>
Yes - add them in Users & Permissions with a role, share the Sheet accordingly
(Editors as Editor, Viewers as Viewer), and run Apply Permissions once.
Managers get the audit feed and automation settings; Viewers never see
Manager-only people in the web app.
</details>

<details>
<summary><b>Why a spreadsheet instead of a real database?</b></summary>
Because for personal data, the ability to open a grid and fix one cell with
your own hands beats every admin panel. Realations just refuses to give up
the app-tier features (UI, permissions, automation) that spreadsheets lack.
</details>

## 🙏 Credits

- **[naiba/bonds](https://github.com/naiba/bonds)** - the direct inspiration, and the source of
  the domain model (24 relationship types, 20 activity types, 5 gift states, 10 pet categories,
  mood levels, reminder frequencies, roles). Realations borrows its soul, not its stack.
- **[Monica](https://github.com/monicahq/monica)** - the personal CRM that started it all.
- **[Chart.js](https://www.chart.js)** - charts in the web app.

## ⭐ Show your support

If Realations saved you a server (or a subscription), leave a star - it helps
other spreadsheet people find it.

[![Star History Chart](https://api.star-history.com/svg?repos=maruf009sultan/Realations&type=Date)](https://star-history.com/#maruf009sultan/Realations&Date)

<div align="center">
<sub>Built with ❤️ and zero servers by <a href="https://github.com/maruf009sultan">Maruf Sultan</a> · MIT License</sub>
</div>
