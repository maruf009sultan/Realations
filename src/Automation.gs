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
 * Automation - Installable onEdit auto work logs, time triggers, the mail system (templates, reminders, digests, weekly report) and KPIs.
 * ------------------------------------------------------------------- */

/* =================== edit handler (auto work logs) =================== */
function _debounced(key, fn) {
  var cache = CacheService.getScriptCache();
  if (cache.get(key)) return;
  cache.put(key, '1', 20);
  fn();
}
function handleVaultEdit(e) {
  try {
    if (!e || !e.range) return;
    var s = e.range.getSheet(), name = s.getName();
    if (name === RL.TABS.AUDIT || name === RL.TABS.MAIL) return;
    var who = (e.user && String(e.user)) || Session.getActiveUser().getEmail() || '';
    var newVal = e.range.getValue();
    _auditRow(who, 'Sheet', 'EDIT', name, e.range.getA1Notation(),
              e.oldValue === undefined ? '' : e.oldValue, newVal);
    if (name === RL.TABS.CONTACTS) _debounced('bv_people', _refreshPeopleList);
    if (name === RL.TABS.USERS) _debounced('bv_perms', applyPermissions);
    if (name === RL.TABS.SETTINGS) {
      _debounced('bv_triggers', createTimeTriggers);
    }
  } catch (err) { Logger.log(err); }
}

/* =================== time triggers & automation =================== */
function _triggerHandlers() { return ['handleVaultEdit', 'runDailyJobs', 'sendWeeklyReport']; }
function createTimeTriggers() {
  var removed = 0;
  ScriptApp.getProjectTriggers().forEach(function (t) {
    if (_triggerHandlers().indexOf(t.getHandlerFunction()) >= 0) {
      ScriptApp.deleteTrigger(t); removed++;
    }
  });
  var sendHour = Number(getSetting('reminder_send_hour', 8)) || 8;
  ScriptApp.newTrigger('runDailyJobs').timeBased().everyDays(1)
    .atHour(Math.min(Math.max(sendHour, 0), 23)).nearMinute(0).create();
  if (getSetting('weekly_report', 'On') === 'On') {
    var dh = Number(getSetting('digest_hour', 9)) || 9;
    ScriptApp.newTrigger('sendWeeklyReport').timeBased().onWeekDay(ScriptApp.WeekDay.MONDAY)
      .atHour(Math.min(Math.max(dh, 0), 23)).nearMinute(30).create();
  }
  var hasEdit = ScriptApp.getProjectTriggers().some(function (t) {
    return t.getHandlerFunction() === 'handleVaultEdit';
  });
  if (!hasEdit) ScriptApp.newTrigger('handleVaultEdit').forSpreadsheet(ss()).onEdit().create();
  toast('Triggers ready (daily job at ' + sendHour + ':00, removed ' + removed + ' old).');
}
function runDailyJobs() {
  var out = [];
  try { var r = sendDueReminders(); out.push('reminders sent: ' + r.sent); } catch (e1) { out.push('reminders: ' + e1.message); }
  try { if (getSetting('birthday_reminders', 'On') === 'On') { var b = notifyBirthdays(); out.push('birthday alerts: ' + b.sent); } } catch (e2) { out.push('birthdays: ' + e2.message); }
  try { if (getSetting('daily_digest', 'On') === 'On') { sendDailyDigest(); out.push('digest: sent'); } } catch (e3) { out.push('digest: ' + e3.message); }
  _auditRow(getSetting('admin_email', ''), 'System', 'DAILY_JOBS', '-', '-', '-', out.join(' | '));
}

/* =================== mail system =================== */
function _template(name) {
  var s = sh(RL.TABS.MAIL);
  var last = Math.min(s.getLastRow(), 8);
  for (var r = 2; r <= last; r++) {
    if (s.getRange(r, 1).getDisplayValue() === name) {
      return { subject: s.getRange(r, 2).getDisplayValue(), body: s.getRange(r, 3).getDisplayValue() };
    }
  }
  throw new Error('Mail template not found: ' + name);
}
function _render(text, vars) {
  Object.keys(vars).forEach(function (k) {
    text = text.replace(new RegExp('{{' + k + '}}', 'g'), vars[k] === null ? '' : vars[k]);
  });
  return text;
}
function _logMailRow(to, subject, status, trigger, preview) {
  var s = sh(RL.TABS.MAIL);
  s.getRange(s.getLastRow() + 1, 1, 1, 6)
    .setValues([[nowStr(), to, subject, status, trigger, String(preview).substring(0, 120)]]);
}
function _mailVars() {
  return { vault: getSetting('vault_name', 'Realations'),
           signature: getSetting('mail_signature', 'Realations') };
}
function menuSendReminders() {
  var r = sendDueReminders();
  toast('Reminder run: ' + r.sent + ' sent, ' + r.skipped + ' already handled.');
}
function sendDueReminders() {
  var rem = sh(RL.TABS.REM);
  var contactEmail = {};
  _rows(RL.TABS.CONTACTS).forEach(function (c) {
    if (c['Full Name']) contactEmail[c['Full Name']] = c['Email'];
  });
  var daysBefore = Number(getSetting('reminder_days_before', 3)) || 3;
  var today = new Date(); today.setHours(0, 0, 0, 0);
  var sent = 0, skipped = 0, noEmail = 0;
  _rows(RL.TABS.REM).forEach(function (r) {
    if (!r['Contact'] || r['Done'] === 'TRUE' || r['Channel'] !== 'Email' || !r['Next Due']) return;
    var due = _toDate(r['Next Due']);
    if (!due) return;
    var window = new Date(today); window.setDate(window.getDate() + daysBefore);
    if (due > window) return;
    var lt = _toDate(r['Last Triggered']);
    if (lt) {  // already sent for this occurrence window? (anti double-send)
      var occStart = new Date(due); occStart.setDate(occStart.getDate() - daysBefore - 1);
      if (lt >= occStart && lt <= new Date(due.getTime() + 86400000)) { skipped++; return; }
    }
    var to = contactEmail[r['Contact']];
    if (!to) { noEmail++; return; }
    var tpl = _template(due < today ? 'overdue_reminder' : 'due_soon_reminder');
    var vars = _mailVars();
    vars.title = r['Title']; vars.contact = r['Contact']; vars.date = r['Next Due'];
    var subject = _render(tpl.subject, vars), body = _render(tpl.body, vars);
    try {
      MailApp.sendEmail(to, subject, body, { name: getSetting('mail_from_name', 'Realations') });
      sent++;
    } catch (err) { _logMailRow(to, subject, 'FAILED: ' + err.message, 'sendDueReminders', body); return; }
    _logMailRow(to, subject, 'Sent', 'sendDueReminders', body);
    rem.getRange(r._row, 6).setValue(nowStr());
    rem.getRange(r._row, 7).setValue(Number(r['Times Triggered'] || 0) + 1);
    if (r['Frequency'] === 'one_time') {
      rem.getRange(r._row, 10).setValue(true);
    } else {  // anti-drift: advance from current scheduled date, not from now
      var next = _toDate(r['Next Due']);
      if (r['Frequency'] === 'recurring_week') next.setDate(next.getDate() + 7);
      if (r['Frequency'] === 'recurring_month') next.setMonth(next.getMonth() + 1);
      if (r['Frequency'] === 'recurring_year') next.setFullYear(next.getFullYear() + 1);
      rem.getRange(r._row, 5).setValue(_dstr(next));
    }
  });
  _auditRow(getSetting('admin_email', ''), 'System', 'REMINDERS_SENT', RL.TABS.REM, '-',
            '-', sent + ' sent / ' + skipped + ' already handled / ' + noEmail + ' without email');
  return { sent: sent, skipped: skipped, noEmail: noEmail };
}
function _kpis() {
  var today = new Date(); today.setHours(0, 0, 0, 0);
  var monthStart = new Date(today.getFullYear(), today.getMonth(), 1);
  var contacts = _rows(RL.TABS.CONTACTS);
  var birthdays = 0, mm = today.getMonth();
  contacts.forEach(function (c) {
    var d = _toDate(c['Birthday']);
    if (d && d.getMonth() === mm) birthdays++;
  });
  var openTasks = _rows(RL.TABS.TASKS).filter(function (t) {
    return t['Status'] === 'Open' || t['Status'] === 'In Progress'; }).length;
  var loans = 0;
  _rows(RL.TABS.LOANS).forEach(function (l) {
    var v = Number(String(l['Balance']).replace(/[^0-9.-]/g, ''));
    if (v > 0) loans += v;
  });
  var acts = _rows(RL.TABS.ACT).filter(function (a) { var d = _toDate(a['Date']); return d && d >= monthStart; }).length;
  var due7 = 0, overdue = 0;
  _rows(RL.TABS.REM).forEach(function (r) {
    if (r['Done'] === 'TRUE' || !r['Next Due']) return;
    var d = _toDate(r['Next Due']); if (!d) return;
    if (d < today) overdue++;
    else if (d <= new Date(today.getTime() + 7 * 86400000)) due7++;
  });
  var moods = _rows(RL.TABS.MOOD).map(function (m) {
    var d = _toDate(m['Date']);
    return { d: d, s: Number(m['Score']) || 0 };
  }).filter(function (m) { return m.d && m.s && m.d >= new Date(today.getTime() - 29 * 86400000); });
  var moodAvg = moods.length ? Math.round(moods.reduce(function (a, b) { return a + b.s; }, 0) / moods.length * 10) / 10 : 0;
  return { contacts: contacts.length, due7: due7, overdue: overdue, openTasks: openTasks,
           outstandingLoans: loans, birthdaysThisMonth: birthdays, activitiesThisMonth: acts,
           moodAvg30: moodAvg };
}
function sendDailyDigest() {
  var k = _kpis(), tpl = _template('daily_digest'), vars = _mailVars();
  vars.date = _dstr(new Date());
  vars.contacts = k.contacts; vars.due7 = k.due7 + k.overdue; vars.open_tasks = k.openTasks;
  vars.open_loans = k.outstandingLoans; vars.activities = k.activitiesThisMonth; vars.mood = k.moodAvg30;
  var to = getSetting('admin_email', '');
  if (!to) throw new Error('admin_email missing in Settings');
  var subject = _render(tpl.subject, vars), body = _render(tpl.body, vars);
  MailApp.sendEmail(to, subject, body, { name: getSetting('mail_from_name', 'Realations') });
  _logMailRow(to, subject, 'Sent', 'sendDailyDigest', body);
  return true;
}
function menuDigest() { try { sendDailyDigest(); toast('Daily digest sent.'); } catch (e) { toast(e.message); } }
function notifyBirthdays() {
  var days = Number(getSetting('reminder_days_before', 3)) || 3;
  var today = new Date(); today.setHours(0, 0, 0, 0);
  var sent = 0;
  _rows(RL.TABS.CONTACTS).forEach(function (c) {
    var b = _toDate(c['Birthday']);
    if (!b) return;
    var next = new Date(today.getFullYear(), b.getMonth(), b.getDate());
    if (next < today) next.setFullYear(today.getFullYear() + 1);
    var diff = Math.round((next - today) / 86400000);
    if (diff > days) return;
    var tpl = _template('birthday_reminder'), vars = _mailVars();
    vars.contact = c['Full Name'] || (c['First Name'] + ' ' + c['Last Name']);
    vars.date = _dstr(next); vars.age = next.getFullYear() - b.getFullYear();
    var subject = _render(tpl.subject, vars), body = _render(tpl.body, vars);
    var to = getSetting('admin_email', '');
    MailApp.sendEmail(to, subject, body, { name: getSetting('mail_from_name', 'Realations') });
    _logMailRow(to, subject, 'Sent', 'notifyBirthdays', body);
    sent++;
  });
  return { sent: sent };
}
function sendWeeklyReport() {
  var weekAgo = new Date(); weekAgo.setDate(weekAgo.getDate() - 7);
  var acts = _rows(RL.TABS.ACT).filter(function (a) { var d = _toDate(a['Date']); return d && d >= weekAgo; }).length;
  var done = _rows(RL.TABS.TASKS).filter(function (t) { var d = _toDate(t['Completed At']); return d && d >= weekAgo; }).length;
  var mails = _rows(RL.TABS.AUDIT).filter(function (a) { return a['Action'] === 'REMINDERS_SENT'; }).length;
  var metricEvents = _rows(RL.TABS.METRICS).filter(function (m) { var d = _toDate(m['Date']); return d && d >= weekAgo; }).length;
  var tpl = _template('weekly_report'), vars = _mailVars();
  vars.date = _dstr(new Date()); vars.activities = acts; vars.done_tasks = done;
  vars.sent_reminders = mails; vars.metric_events = metricEvents;
  var to = getSetting('admin_email', '');
  var subject = _render(tpl.subject, vars), body = _render(tpl.body, vars);
  MailApp.sendEmail(to, subject, body, { name: getSetting('mail_from_name', 'Realations') });
  _logMailRow(to, subject, 'Sent', 'sendWeeklyReport', body);
  _auditRow(to, 'System', 'WEEKLY_REPORT', '-', '-', '-', 'activities ' + acts + ', tasks done ' + done);
}
function sendTestEmail() {
  var to = getSetting('admin_email', '');
  if (!to) { toast('Set admin_email in Settings first.'); return; }
  var tpl = _template('daily_digest'), vars = _mailVars();
  vars.date = _dstr(new Date()); vars.contacts = _kpis().contacts;
  vars.due7 = _kpis().due7; vars.open_tasks = _kpis().openTasks;
  vars.open_loans = _kpis().outstandingLoans; vars.activities = _kpis().activitiesThisMonth;
  vars.mood = _kpis().moodAvg30;
  var subject = '[TEST] ' + _render(tpl.subject, vars), body = _render(tpl.body, vars);
  MailApp.sendEmail(to, subject, body, { name: getSetting('mail_from_name', 'Realations') });
  _logMailRow(to, subject, 'Sent', 'sendTestEmail', body);
  toast('Test email sent to ' + to);
}
