# Setting up Realations

Realations is a **container-bound Apps Script** system: the code lives inside a
Google Sheet. This guide installs it in ~10 minutes, with or without a terminal.

> Prefer to look before you build? Open [`preview/index.html`](../preview/index.html)
> first — a fully offline demo with sample data.

---

## Contents

1. [Road A — no terminal (spreadsheet people)](#road-a--no-terminal-spreadsheet-people)
2. [Road B — clasp (developers)](#road-b--clasp-developers)
3. [Deploy the web app](#3-deploy-the-web-app)
4. [Invite people and set permissions](#4-invite-people-and-set-permissions)
5. [The mail system](#5-the-mail-system)
6. [Automation schedule](#6-automation-schedule)
7. [Updating Realations](#7-updating-realations)
8. [Troubleshooting](#8-troubleshooting)

---

## Road A — no terminal (spreadsheet people)

### Step 1 — create the spreadsheet

1. Download [`template/Realations_Template.xlsx`](../template/Realations_Template.xlsx)
   from this repo.
2. Go to [sheets.new](https://sheets.new), then **File → Import → Upload** the file
   → *Import location: **Replace spreadsheet***.
   (Or upload it to Drive and open with Google Sheets — same result.)

You now have a Google Sheet with 20 tabs and **15 sample contacts** so every
feature is alive from minute one. Nothing is wired to code yet — that is the
next step.

> **Privacy note:** the template's `admin_email` is a placeholder
> (`your.email@gmail.com`). You will set it to your real email in Step 5.

### Step 2 — paste the code

In the new spreadsheet: **Extensions → Apps Script**.

Recreate these 8 files from the repo's [`src/`](../src/) folder
(**File → New → Script / New → HTML**, then paste each file's contents and save):

| Repo file | Apps Script file name | Type |
|---|---|---|
| `src/Config.gs` | `Config` | Script |
| `src/Setup.gs` | `Setup` | Script |
| `src/Permissions.gs` | `Permissions` | Script |
| `src/Automation.gs` | `Automation` | Script |
| `src/Dialogs.gs` | `Dialogs` | Script |
| `src/Portability.gs` | `Portability` | Script |
| `src/WebApp.gs` | `WebApp` | Script |
| `src/WebApp.html` | `WebApp` | **HTML** — the name must be exactly `WebApp`, no extension |

Delete the default `Code.gs` (or leave it empty).

> All script files are concatenated by Apps Script, so the file split is purely
> organizational — but keep the names, they match the docs.

### Step 3 — enable the Sheets API service

Still in Apps Script, left sidebar: **Services (+) → find "Google Sheets API" → Add**.

This is what lets Realations convert every data tab into a **native Google
Table** (banding, column stats, table filters). If you skip it, the script
detects it, keeps the styled ranges instead, and tells you what to enable —
nothing else breaks.

### Step 4 — run setup once

In the Apps Script toolbar, pick **`setupWorkspace`** → **Run**. Authorize when
asked (your own account only — the scopes are the spreadsheet, Gmail sending,
Drive backups, and triggers).

Setup is **idempotent** — safe to re-run anytime. It builds:

- native Google Tables on all 12 data tabs
- dynamic dropdowns from the hidden Lists tab (+ the People list)
- checkboxes and all conditional formatting (status colors, private-row red…)
- 4 native charts on the Dashboard tab
- sheet protections for Settings / Users / Audit / Mail and Manager-only rows
- the `Realations` menu and the automation triggers

You should see a toast: *Setup complete … : OK*.

### Step 5 — make it yours

1. **Settings tab → `admin_email`** → your own email (this is the Manager account).
2. Look around: the *Realations* menu (mood, +1 life metrics, CSV import,
   vCard export, backup…), the Dashboard tab, the sample contacts.
3. When you are ready, clear the sample rows (keep row 1 — headers) or
   import your own people via **Realations → Import Contacts (CSV)**.

### Step 6 — deploy the web app

See [Deploy the web app](#3-deploy-the-web-app) below.

---

## Road B — clasp (developers)

```bash
git clone https://github.com/maruf009sultan/Realations.git
cd Realations
npm i -g @google/clasp && clasp login

# Create the container: create a Google Sheet, open Extensions → Apps Script once,
# copy the script id from the URL (…/apps_script home /docs/…/edit → project settings)
cp .clasp.json.example .clasp.json    # paste your script id
clasp push                             # pushes src/ incl. appsscript.json
```

Because [`src/appsscript.json`](../src/appsscript.json) ships in the repo, the
push also **enables the Sheets API advanced service** and sets the OAuth scopes
for you — Step 3 of Road A is not needed.

Then open the script editor once, run **`setupWorkspace`**, and deploy as below.

> `.clasp.json` is git-ignored (it contains your private script id).

---

## 3. Deploy the web app

1. Apps Script: **Deploy → New deployment → ⚙ Web app**
2. Configure:
   - **Execute as: Me** (the script must read/write *your* spreadsheet on behalf of visitors)
   - **Who has access:**
     - **Anyone with a Google account** — recommended. Roles are resolved from each
       visitor's email via *Users & Permissions*; unlisted visitors get `default_role`.
     - **Anyone within your Workspace domain** — if you only share inside an organization.
     - **Only myself** — you get no sharing, just a personal app UI.
3. **Deploy**, copy the `/exec` URL.
4. Paste it into the **Settings tab → `webapp_url`**. The menu item
   *Realations → Open Web App* now opens it directly, and invite emails
   (Mail tab template `member_welcome`) include the link.

**To update after code changes:** Deploy → **Manage deployments → ✏ Edit →
New version** (keep the same URL), then reload the web app.

> Deploying **Execute as: Me** with **Anyone with a Google account** is the
> intended mode: visitors never get edit rights to the spreadsheet — every
> mutation is performed *by your script* after a server-side role check.

---

## 4. Invite people and set permissions

1. **Users & Permissions tab** — one row per person:
   | Column | Meaning |
   |---|---|
   | Email | their Google identity (matched against the web app visitor) |
   | Role | `Manager` (full control) · `Editor` (edits data tabs) · `Viewer` (read-only) |
   | Row Scope | scaffold for per-user row scoping (currently informational) |
   | Can Send Mail / Can Export | reserved flags for those actions |
   | Status | `Active` / `Revoked` |
2. **Share the Google Sheet itself** (Drive → Share):
   Managers and Editors → **Editor**; Viewers → **Viewer**. (Editors need sheet
   access to edit tabs directly; Viewers get their richer, filtered experience
   in the web app.)
3. Run **Realations → Apply Permissions** (re-runs automatically whenever you
   edit the Users tab).

**Row-level privacy:** any contact with `Visibility = Manager only` is hidden
from non-managers in the web app (filtered server-side) and its sheet row is
range-protected. That is how you show *one person's record* to someone without
showing the rest of the vault.

---

## 5. The mail system

- Templates live in the **Mail** tab with `{{placeholders}}` — edit them there,
  no code needed. Six templates ship: `overdue_reminder`, `due_soon_reminder`,
  `birthday_reminder`, `daily_digest`, `weekly_report`, `member_welcome`.
- Every send is logged in the Mail outbox (to / subject / status / trigger / preview).
  Failed sends are logged with the error and never crash the daily job.
- Mail goes out from your Gmail via `MailApp` (consumer quota ≈ 100/day).
- Test it: **Realations → Send Test Email**.

---

## 6. Automation schedule

| What | When (Settings key) |
|---|---|
| Due + overdue reminder emails | daily at `reminder_send_hour` (default 8:00) |
| Birthday alerts | daily, `reminder_days_before` (default 3) ahead |
| Daily digest | daily at `digest_hour` if `daily_digest = On` |
| Weekly report | Mondays if `weekly_report = On` |
| Auto work log | on every edit (installable onEdit trigger) |

Recreate or reschedule triggers anytime: **Realations → Create Time Triggers**
(reads the current Settings). All triggers are idempotent — re-running never
duplicates them.

---

## 7. Updating Realations

- **Code changes (Road B):** `clasp push`, then in the sheet run
  `setupWorkspace` again (idempotent) and bump the deployment to a new version.
- **Code changes (Road A):** re-paste the changed files, save, run
  `setupWorkspace`, re-deploy with a new version.
- **Schema evolution:** new columns are appended by hand — add the column in
  the tab, then re-run `setupWorkspace` to extend validations/formatting.
- Take a snapshot first: **Realations → Backup Vault (JSON)**.

---

## 8. Troubleshooting

| Symptom | Fix |
|---|---|
| Toast *"Enable the Google Sheets API advanced service"* | Step 3 not done — the service is per script project. Add it, re-run `setupWorkspace`. (clasp users: ensure `src/appsscript.json` was pushed.) |
| Web app shows *"Could not load"* | You opened the `/dev` test URL or forgot to deploy — Deploy → New deployment → Web app, and open the `/exec` URL. |
| Web app says *Permission denied (Viewer)* for someone who should have more rights | Their email in *Users & Permissions* must exactly match the Google account they are signed in with (lowercase it), and Status must be Active. |
| Visitor sees no contacts but should see some | Contacts they may not see are flagged `Manager only`. Visibility defaults for new contacts come from `default_visibility`. |
| No reminder emails | The reminder needs Channel `Email`, the contact needs an email, Done must be unchecked, and the daily trigger must exist (*Realations → Create Time Triggers*). Check the Mail outbox tab for errors. |
| Charts duplicated on Dashboard | `setupWorkspace` removes and rebuilds them — just re-run it; it is safe. |
| Wrong name in emails | Settings → `vault_name`, `mail_from_name`, `mail_signature` drive all mail branding. |
| My timezone is wrong | The script runs in the spreadsheet's time zone (File → Settings). `src/appsscript.json` ships `Asia/Dhaka` for clasp users — edit before pushing. |

Still stuck? [Open an issue](https://github.com/maruf009sultan/Realations/issues).
