/**
 * =====================================================================
 *  REALATIONS - Personal Relationship OS  (Apps Script backend) v1.0.0
 *  https://github.com/maruf009sultan/Realations
 *
 *  A Google Sheets + Apps Script recreation of naiba/bonds
 *  (the Go + React rewrite of Monica CRM) - reimagined as a
 *  zero-server personal CRM with a dark-mode web app on top.
 *
 *  Backend files: Config.gs (this), Setup.gs, Permissions.gs,
 *    Automation.gs, Dialogs.gs, Portability.gs, WebApp.gs
 *  Frontend:       WebApp.html
 *  Paste every file into the bound Apps Script project, then run
 *  setupWorkspace() once. Full guide: docs/SETUP.md
 * ===================================================================== */

/* ---------------------------------------------------------------------
 * Config - Config, constants, shared helpers (IDs, settings, row <-> object mapping, audit).
 * ------------------------------------------------------------------- */

var RL = {
  VERSION: '1.0.0',
  TAG: 'REALATIONS_MANAGED',            // marker for script-managed protections
  TABS: {
    DASH: 'Dashboard', CONTACTS: 'Contacts', REL: 'Relationships', ACT: 'Activities',
    NOTES: 'Notes', REM: 'Reminders', TASKS: 'Tasks', GIFTS: 'Gifts', LOANS: 'Loans',
    GOALS: 'Goals', PETS: 'Pets', METRICS: 'Life Metrics', MOOD: 'Mood',
    USERS: 'Users & Permissions', SETTINGS: 'Settings', AUDIT: 'Audit Log',
    MAIL: 'Mail', LISTS: 'Lists', CALC: 'Calc', README: 'README'
  },
  DATA_TABS: ['Contacts', 'Relationships', 'Activities', 'Notes', 'Reminders', 'Tasks',
              'Gifts', 'Loans', 'Goals', 'Pets', 'Life Metrics', 'Mood'],
  MOODS: ['Awesome', 'Good', 'Meh', 'Bad', 'Awful'],
  MOOD_SCORE: { 'Awesome': 5, 'Good': 4, 'Meh': 3, 'Bad': 2, 'Awful': 1 }
};

/* =================== tiny helpers =================== */
function ss() { return SpreadsheetApp.getActiveSpreadsheet(); }
function sh(name) {
  var s = ss().getSheetByName(name);
  if (!s) throw new Error('Missing tab: ' + name);
  return s;
}
function ui() { return SpreadsheetApp.getUi(); }
function nowStr() {
  return Utilities.formatDate(new Date(), Session.getScriptTimeZone(), 'yyyy-MM-dd HH:mm');
}
function getSetting(key, fallback) {
  var s = sh(RL.TABS.SETTINGS);
  var last = s.getLastRow();
  if (last < 2) return fallback;
  var vals = s.getRange(2, 2, last - 1, 2).getDisplayValues();
  for (var i = 0; i < vals.length; i++) {
    if (vals[i][0] === key) return vals[i][1];
  }
  return fallback;
}
function setSetting(key, value) {
  var s = sh(RL.TABS.SETTINGS);
  var last = s.getLastRow();
  for (var r = 2; r <= last; r++) {
    if (s.getRange(r, 2).getDisplayValue() === key) {
      s.getRange(r, 3).setValue(value);
      return true;
    }
  }
  return false;
}
function _toDate(s) {
  if (!s) return null;
  if (s instanceof Date) return s;
  var m = String(s).match(/(\d{4})-(\d{1,2})-(\d{1,2})/);
  if (!m) return null;
  return new Date(Number(m[1]), Number(m[2]) - 1, Number(m[3]), 12, 0, 0); // noon = tz-safe
}
function _dstr(d) {
  return Utilities.formatDate(d, Session.getScriptTimeZone(), 'yyyy-MM-dd');
}
function nextId(prefix, tabName) {
  var vals = sh(tabName).getRange(2, 1, Math.max(sh(tabName).getLastRow() - 1, 1), 1).getDisplayValues();
  var max = 0;
  vals.forEach(function (v) {
    var m = String(v[0]).match(new RegExp('^' + prefix + '-(\\d+)$'));
    if (m) max = Math.max(max, Number(m[1]));
  });
  return prefix + '-' + ('000' + (max + 1)).slice(-3);
}
function _rows(tabName) {
  var s = sh(tabName), last = s.getLastRow();
  if (last < 2) return [];
  var vals = s.getRange(1, 1, last, s.getLastColumn()).getDisplayValues();
  var head = vals[0], out = [];
  for (var r = 1; r < vals.length; r++) {
    var obj = { _row: r + 1 }, empty = true;
    for (var c = 0; c < head.length; c++) {
      obj[head[c]] = vals[r][c];
      if (vals[r][c] !== '') empty = false;
    }
    if (!empty) out.push(obj);
  }
  return out;
}
function _auditRow(who, surface, action, tabName, target, oldVal, newVal) {
  if (getSetting('audit_log', 'On') !== 'On' && action.indexOf('SETUP') < 0) return;
  sh(RL.TABS.AUDIT).appendRow([nowStr(), who || 'unknown', surface, action,
                               tabName, target, String(oldVal).substring(0, 180),
                               String(newVal).substring(0, 180)]);
}
function toast(msg) { try { ss().toast(String(msg).substring(0, 180), 'Realations', 6); } catch (e) {} }
