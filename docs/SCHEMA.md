# Realations data schema

The Google Sheet is the single source of truth. Every tab below is created by
`template/Realations_Template.xlsx` (or built/verified by `setupWorkspace`).
All dropdown options live in the hidden **Lists** tab — add a value there once
and every dropdown updates. IDs are auto-numbered (`CT-016`, `AC-028`, …).

> Computed columns are plain **spreadsheet formulas** — no hidden magic, fix
> them by hand if you want to.

---

## Contacts — 30 columns (A–AD)

| # | Column | Type | Notes |
|---|---|---|---|
| A | ID | auto | `CT-###` |
| B | First Name | text | required (web app enforces) |
| C | Last Name | text | |
| D | Nickname | text | |
| E | Gender | dropdown | Male · Female · Other |
| F | Pronoun | dropdown | he/him · she/her · they/them · per/per · ve/ver · xe/xem · ze/hir |
| G | Birthday | date | yearless birthdays supported by the app ecosystem |
| H | Age | **computed** | `=IF(G2="","",DATEDIF(G2,TODAY(),"Y"))` |
| I | Relationship Group | dropdown | Love · Family · Friend · Work |
| J | Relationship Type | dropdown | 24 types across the 4 groups (Spouse, Significant other, Date, Lover, In love with, Loved by, Ex-boyfriend, Parent, Child, Brother/Sister, Grand-parent, Grand-child, Uncle/Aunt, Nephew/Niece, Cousin, Godparent, Godchild, Friend, Best friend, Colleague, Subordinate, Boss, Mentor, Protege) |
| K | Email | text | used by the mail system |
| L | Phone | text | |
| M | WhatsApp | text | |
| N | Telegram | text | |
| O | City | text | |
| P | Country | text | |
| Q | Religion | dropdown | 9 options (Christian → Atheist) |
| R | Company | text | |
| S | Job Position | text | |
| T | First Met | date | |
| U | How We Met | text | the app's "quick facts" |
| V | Stay-in-Touch (days) | number | cadence target |
| W | Last Talked To | **computed** | latest matching Activity date: `MAXIFS(Activities!B:B, Activities!C:C, AD2)` |
| X | Times Interacted | **computed** | `COUNTIF(Activities!C:C, AD2)` |
| Y | Needs Verification | checkbox | amber row tint + "verify" chip in the web app |
| Z | Visibility | dropdown | **Everyone · Manager only** — Manager-only rows are hidden server-side from non-managers and row-protected |
| AA | Tags | text | comma-separated |
| AB | Notes | text | |
| AC | Created At | auto | set on create |
| AD | Full Name | **computed** | `=IF(B2="","",B2&" "&C2)` — the join key used by every other tab |

## Relationships — 6 columns

| Column | Type | Notes |
|---|---|---|
| ID | auto | `RL-###` |
| Contact A | dropdown (People) | from Contacts, live |
| Relationship | dropdown | Rel Types list |
| Contact B | dropdown (People) | |
| Since | date | |
| Notes | text | |

## Activities — 11 columns

The interaction log — feeds Last Talked To / Times Interacted / charts.

| Column | Type | Notes |
|---|---|---|
| ID | auto | `AC-###` |
| Date | date | |
| Contact | dropdown (People) | |
| Category | dropdown | Transportation · Social · Sport · Work |
| Type | dropdown | 20 types across the 4 categories |
| Summary | text | |
| Emotional State | dropdown | Positive · Neutral · Negative (color-coded) |
| Location | text | |
| Duration (min) | number | |
| Logged By | auto | editor's email |
| Created At | auto | |

## Notes — 8 columns

`ID · Date · Contact (dropdown) · Emotional State · Title · Body · Pinned (checkbox → yellow tint) · Logged By`

## Reminders — 11 columns

| Column | Type | Notes |
|---|---|---|
| ID | auto | `RM-###` |
| Contact | dropdown (People) | |
| Title | text | |
| Frequency | dropdown | `one_time · recurring_week · recurring_month · recurring_year` |
| Next Due | date | after each send, recurring items **reschedule from the due date** (anti-drift) |
| Last Triggered | auto | timestamp of last send |
| Times Triggered | auto | counter |
| Channel | dropdown | Email · None |
| Status | **computed** | Done / Overdue / Due Soon / Scheduled (uses `reminder_days_before`) |
| Done | checkbox | |
| Notes | text | |

## Tasks — 9 columns

`ID · Contact · Task · Status (Open/In Progress/Done/Cancelled) · Priority (Low/Medium/High/Urgent) · Due Date · Days Left (computed = F−TODAY(), red when negative) · Completed At · Notes`

## Gifts — 8 columns

`ID · Contact · Occasion (Birthday/Anniversary/Christmas/Just because/Wedding) · Gift · State (Idea → Searched → Found → Bought → Offered, each color-coded) · Est. Cost (currency from Settings) · Link · Notes`

## Loans — 11 columns

`ID · Contact · Direction (Lent/Borrowed) · Kind (Money/Item) · Item / Description · Value · Repaid · Balance (computed) · Due Date · Status (computed: Settled / Outstanding / Overdue) · Notes`

## Goals — 8 columns

`ID · Contact · Goal · Category · Target Date · Progress (0–1, gradient-colored) · Status (Active/Achieved/Dropped) · Notes`

## Pets — 7 columns

`ID · Contact · Name · Category (10: Dog, Cat, Bird, Fish, Small animal, Hamster, Horse, Rabbit, Rat, Reptile) · Breed · Birthday · Notes`

## Life Metrics — 5 columns (event-log pattern)

`ID (LM-###) · Date · Metric (dropdown: Walked 10k steps, Read a chapter, Gym session, Early to bed, Called Mom, Deep work block — extend freely) · User · Note`

One row per "+1". The web app's +1 buttons and the sheet menu both append here.

## Mood — 5 columns

`Date · Rating (Awesome/Good/Meh/Bad/Awful) · Score (computed 5…1) · User · Note`

## Users & Permissions — 9 columns

| Column | Notes |
|---|---|
| Email | must match the web-app visitor's Google identity |
| Name | display |
| Role | Manager · Editor · Viewer |
| Row Scope | All · My rows (scaffold — enforcement on the roadmap) |
| Can Send Mail / Can Export | Yes/No flags |
| Status | Active · Revoked |
| Added At · Notes | |

## Settings — key/value

| Key | Default | Meaning |
|---|---|---|
| `vault_name` | Realations | branding in dashboard/mails |
| `admin_email` | *set yours* | the Manager account; receives digests & alerts |
| `default_currency` | USD | gift/loan amounts |
| `timezone` | Asia/Dhaka | trigger schedule display |
| `reminder_days_before` | 3 | "Due Soon" window + birthday alert horizon |
| `reminder_send_hour` | 8 | daily job hour (0–23) |
| `birthday_reminders` | On | email manager about birthdays |
| `daily_digest` / `digest_hour` | On / 9 | manager digest |
| `weekly_report` | On | Monday report |
| `audit_log` | On | auto work logs |
| `mail_from_name` / `mail_signature` | Realations | mail branding |
| `webapp_url` | *paste after deploy* | used by menu + invite mails |
| `default_role` | Viewer | role for unlisted visitors |
| `default_visibility` | Everyone | visibility for new contacts |

## Audit Log — 8 columns (append-only)

`Timestamp · User · Surface (Sheet / Web App / System) · Action (CONTACT_UPDATED, ACTIVITY_LOGGED, REMINDERS_SENT, …) · Tab · Target · Old Value · New Value`

Written by the installable `onEdit` trigger (every sheet edit) **and** by every
web-app API mutation.

## Mail — templates + outbox

- Rows 2–8: templates — `Template · Subject · Body` with `{{placeholders}}`
  (`overdue_reminder`, `due_soon_reminder`, `birthday_reminder`, `daily_digest`,
  `weekly_report`, `member_welcome`)
- Rows below `OUTBOX`: log of every send — `Timestamp · To · Subject · Status · Trigger · Preview`

## Dashboard, Lists, Calc

- **Dashboard** — KPI header (contacts, due in 7 days, open tasks, trends) +
  4 native charts; rebuilt by `setupWorkspace`, data feeds from Calc.
- **Lists** (hidden) — 28 columns of dropdown sources + the auto-refreshing
  People list (rebuilt whenever Contacts change).
- **Calc** (hidden) — chart feeder ranges: activities per month (6), contacts
  by relationship group, mood daily average (14 days), outstanding loans by contact.

## Web-app API payloads

`WebApp.gs` returns objects keyed by these exact column headers (that is why
the mock in `preview/index.html` speaks the same shape). Bootstrap payload:
`role`, `contacts`, `relationships`, `activities`, `notes`, `reminders`,
`tasks`, `gifts`, `loans`, `goals`, `pets`, `metrics`, `metricNames`,
`moodLog`, `audit` (managers only), `kpis`.
