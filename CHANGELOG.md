# Changelog

## v1.0.0 - 2026-12-20

First public release.

**Data layer (Google Sheets)**
- 20 tabs: Contacts (30 columns), Relationships, Activities, Notes, Reminders,
  Tasks, Gifts, Loans, Goals, Pets, Life Metrics, Mood, Users & Permissions,
  Settings, Audit Log, Mail, README, Dashboard + hidden Lists / Calc.
- Native Google **Tables** for every data tab (via the Sheets API advanced service).
- Dynamic dropdowns driven by the hidden Lists tab (People list auto-refreshes).
- Color coding: status chips, mood colors, overdue/verification highlights, banding.
- 4 native charts + KPI header on the Dashboard tab.
- Installable `onEdit` trigger writes an auto work log for every edit.
- Time triggers: daily reminder job, birthday alerts, daily digest, weekly report.
- Row-level protection for "Manager only" contacts; protected system tabs.

**App layer (Apps Script Web App)**
- Dark-mode SPA: dashboard (KPIs, doughnut / bar / line charts, mood, life metrics),
  contacts, activities, tasks, reminders, gifts & loans, audit feed.
- Role-scoped data: Viewers never see "Manager only" rows (filtered server-side).
- Quick add/edit flows for contacts, activities, tasks, reminders, gifts, loans.
- Instant search across contacts and notes.
- Template mail system with an outbox log.

**Portability**
- CSV contact import, vCard export, one-click JSON backup to Drive.
- Zero-install local demo in `preview/index.html`.

Inspired by [naiba/bonds](https://github.com/naiba/bonds) (Go + React rewrite of
Monica CRM), which itself stands on the shoulders of the Monica community.
