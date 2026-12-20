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
 * WebApp - doGet entry point + the google.script.run API surface used by the web app (role-checked).
 * ------------------------------------------------------------------- */

/* =================== web app =================== */
function doGet(e) {
  var t = HtmlService.createTemplateFromFile('WebApp');
  return t.evaluate().setTitle('Realations')
    .addMetaTag('viewport', 'width=device-width, initial-scale=1')
    .setXFrameOptionsMode(HtmlService.XFrameOptionsMode.ALLOWALL);
}
function include(name) {
  return HtmlService.createHtmlOutputFromFile(name).getContent();
}

/* =================== web API (google.script.run) =================== */
function _requireRole(roles) {
  var email = String(Session.getActiveUser().getEmail() || '').toLowerCase();
  var role = getRole(email);
  if (roles.indexOf(role) < 0) throw new Error('Permission denied (' + (role || 'guest') + ')');
  return { email: email, role: role };
}
function apiBootstrap() {
  try {
    var email = String(Session.getActiveUser().getEmail() || '').toLowerCase();
    var role = getRole(email);
    var isManager = role === 'Manager';
    var contacts = _rows(RL.TABS.CONTACTS);
    var visible = {};
    if (!isManager) {
      contacts = contacts.filter(function (c) {
        var ok = (c['Visibility'] || 'Everyone') !== 'Manager only';
        if (ok) visible[c['Full Name']] = true;
        return ok;
      });
    } else {
      contacts.forEach(function (c) { visible[c['Full Name']] = true; });
    }
    function scoped(tab) {
      if (isManager) return _rows(tab);
      return _rows(tab).filter(function (r) { return !r['Contact'] || visible[r['Contact']]; });
    }
    var metrics = _rows(RL.TABS.METRICS).slice(-120);
    var audit = isManager ? _rows(RL.TABS.AUDIT).slice(-14) : [];
    var payload = {
      ok: true, email: email, role: role, version: RL.VERSION,
      vaultName: getSetting('vault_name', 'Realations'),
      currency: getSetting('default_currency', 'USD'),
      sheetUrl: ss().getUrl(), webappUrl: getSetting('webapp_url', ''),
      moods: RL.MOODS,
      moodLog: _rows(RL.TABS.MOOD).slice(-60),
      contacts: contacts, relationships: scoped(RL.TABS.REL),
      activities: scoped(RL.TABS.ACT), notes: scoped(RL.TABS.NOTES),
      reminders: scoped(RL.TABS.REM), tasks: scoped(RL.TABS.TASKS),
      gifts: scoped(RL.TABS.GIFTS), loans: scoped(RL.TABS.LOANS),
      goals: scoped(RL.TABS.GOALS), pets: scoped(RL.TABS.PETS),
      metrics: metrics, metricNames: _listValues('Life Metrics'),
      audit: audit, kpis: _kpisScoped(contacts)
    };
    return payload;
  } catch (err) {
    return { ok: false, error: err.message };
  }
}
function _kpisScoped(contacts) {
  var k = _kpis();
  k.contacts = contacts.length;
  return k;
}
function _apiErr(err) { return { ok: false, error: String(err.message || err) }; }

function apiUpsertContact(o) {
  try {
    var who = _requireRole(['Manager', 'Editor']);
    o = o || {};
    if (!o['First Name']) throw new Error('First name is required');
    var cs = sh(RL.TABS.CONTACTS);
    var row;
    if (o.ID) {
      var found = _rows(RL.TABS.CONTACTS).filter(function (c) { return c['ID'] === o.ID; })[0];
      if (!found) throw new Error('Contact not found: ' + o.ID);
      row = found._row;
    } else {
      cs.appendRow(new Array(30).fill(''));
      row = cs.getLastRow();
      cs.getRange(row, 1).setValue(nextId('CT', RL.TABS.CONTACTS));
      cs.getRange(row, 29).setValue(_dstr(new Date()));
    }
    var order = ['First Name', 'Last Name', 'Nickname', 'Gender', 'Pronoun', 'Birthday',
                 'Relationship Group', 'Relationship Type', 'Email', 'Phone', 'WhatsApp',
                 'Telegram', 'City', 'Country', 'Religion', 'Company', 'Job Position',
                 'First Met', 'How We Met', 'Stay-in-Touch (days)', 'Needs Verification',
                 'Visibility', 'Tags', 'Notes'];
    var col = 2;
    order.forEach(function (k) {
      if (o[k] === undefined || o[k] === null) { col++; return; }
      var val = o[k];
      if (k === 'Birthday' || k === 'First Met') val = _toDate(val) || val;
      if (k === 'Needs Verification') val = (val === true || val === 'TRUE' || val === 'Yes');
      cs.getRange(row, col).setValue(val);
      col++;
    });
    ['H', 'W', 'X', 'AD'].forEach(function (c) {
      if (c === 'H') cs.getRange(row, 8).setFormula('IF(G' + row + '="","",DATEDIF(G' + row + ',TODAY(),"Y"))');
      if (c === 'W') cs.getRange(row, 23).setFormula('IF(AD' + row + '="","",IF(MAXIFS(Activities!$B$2:$B$1000,Activities!$C$2:$C$1000,AD' + row + ')=0,"",MAXIFS(Activities!$B$2:$B$1000,Activities!$C$2:$C$1000,AD' + row + ')))');
      if (c === 'X') cs.getRange(row, 24).setFormula('IF(AD' + row + '="","",COUNTIF(Activities!$C$2:$C$1000,AD' + row + '))');
      if (c === 'AD') cs.getRange(row, 30).setFormula('IF(B' + row + '="","",B' + row + '&" "&C' + row + ')');
    });
    _refreshPeopleList();
    _auditRow(who.email, 'Web App', o.ID ? 'CONTACT_UPDATED' : 'CONTACT_CREATED',
              RL.TABS.CONTACTS, o['First Name'] + ' ' + (o['Last Name'] || ''), '-', o.ID || 'new');
    return { ok: true };
  } catch (err) { return _apiErr(err); }
}

function apiAddActivity(o) {
  try {
    var who = _requireRole(['Manager', 'Editor']);
    o = o || {};
    if (!o.Contact || !o.Date) throw new Error('Contact and date are required');
    var s = sh(RL.TABS.ACT);
    s.appendRow([nextId('AC', RL.TABS.ACT), _toDate(o.Date), o.Contact, o.Category || 'Social',
                 o.Type || 'Ate', o.Summary || '', o.Emotional_State || 'Neutral',
                 o.Location || '', Number(o.Duration) || '', who.email, _dstr(new Date())]);
    _auditRow(who.email, 'Web App', 'ACTIVITY_LOGGED', RL.TABS.ACT, o.Contact, '-', o.Summary || '');
    return { ok: true };
  } catch (err) { return _apiErr(err); }
}
function apiAddNote(o) {
  try {
    var who = _requireRole(['Manager', 'Editor']);
    o = o || {};
    if (!o.Contact || !o.Title) throw new Error('Contact and title are required');
    var s = sh(RL.TABS.NOTES);
    s.appendRow([nextId('NT', RL.TABS.NOTES), _toDate(o.Date) || _dstr(new Date()), o.Contact,
                 o.Emotional_State || 'Neutral', o.Title, o.Body || '', false, who.email]);
    _auditRow(who.email, 'Web App', 'NOTE_CREATED', RL.TABS.NOTES, o.Contact, '-', o.Title);
    return { ok: true };
  } catch (err) { return _apiErr(err); }
}
function apiAddTask(o) {
  try {
    var who = _requireRole(['Manager', 'Editor']);
    o = o || {};
    if (!o.Task) throw new Error('Task is required');
    var s = sh(RL.TABS.TASKS);
    var r = s.appendRow([nextId('TK', RL.TABS.TASKS), o.Contact || '', o.Task,
                         o.Status || 'Open', o.Priority || 'Medium', _toDate(o.Date) || '',
                         null, '', o.Notes || '']).getRow();
    s.getRange(r, 7).setFormula('IF(F' + r + '="","",F' + r + '-TODAY())');
    _auditRow(who.email, 'Web App', 'TASK_CREATED', RL.TABS.TASKS, o.Contact || '-', '-', o.Task);
    return { ok: true };
  } catch (err) { return _apiErr(err); }
}
function apiCompleteTask(id) {
  try {
    var who = _requireRole(['Manager', 'Editor']);
    var found = _rows(RL.TABS.TASKS).filter(function (t) { return t['ID'] === id; })[0];
    if (!found) throw new Error('Task not found: ' + id);
    sh(RL.TABS.TASKS).getRange(found._row, 4).setValue('Done');
    sh(RL.TABS.TASKS).getRange(found._row, 8).setValue(_dstr(new Date()));
    _auditRow(who.email, 'Web App', 'TASK_COMPLETED', RL.TABS.TASKS, found['Task'], found['Status'], 'Done');
    return { ok: true };
  } catch (err) { return _apiErr(err); }
}
function apiAddReminder(o) {
  try {
    var who = _requireRole(['Manager', 'Editor']);
    o = o || {};
    if (!o.Contact || !o.Title || !o['Next Due']) throw new Error('Contact, title and next due are required');
    var s = sh(RL.TABS.REM);
    var r = s.appendRow([nextId('RM', RL.TABS.REM), o.Contact, o.Title,
                         o.Frequency || 'one_time', _toDate(o['Next Due']), '', 0,
                         o.Channel || 'Email', null, false, o.Notes || '']).getRow();
    s.getRange(r, 9).setFormula('IF(B' + r + '="","",IF(J' + r + '=TRUE,"Done",IF(E' + r +
      '<TODAY(),"Overdue",IF(E' + r + '<=TODAY()+ReminderDaysBefore,"Due Soon","Scheduled"))))');
    _auditRow(who.email, 'Web App', 'REMINDER_CREATED', RL.TABS.REM, o.Contact, '-', o.Title);
    return { ok: true };
  } catch (err) { return _apiErr(err); }
}
function apiAddGift(o) {
  try {
    var who = _requireRole(['Manager', 'Editor']);
    o = o || {};
    if (!o.Contact || !o.Gift) throw new Error('Contact and gift are required');
    sh(RL.TABS.GIFTS).appendRow([nextId('GF', RL.TABS.GIFTS), o.Contact, o.Occasion || 'Birthday',
      o.Gift, o.State || 'Idea', Number(o['Est. Cost']) || '', o.Link || '', '']);
    _auditRow(who.email, 'Web App', 'GIFT_ADDED', RL.TABS.GIFTS, o.Contact, '-', o.Gift);
    return { ok: true };
  } catch (err) { return _apiErr(err); }
}
function apiAddLoan(o) {
  try {
    var who = _requireRole(['Manager', 'Editor']);
    o = o || {};
    if (!o.Contact) throw new Error('Contact is required');
    var s = sh(RL.TABS.LOANS);
    var r = s.appendRow([nextId('LN', RL.TABS.LOANS), o.Contact, o.Direction || 'Lent',
      o.Kind || 'Money', o['Item / Description'] || '', Number(o.Value) || 0,
      Number(o.Repaid) || 0, null, _toDate(o['Due Date']) || '', null, '']).getRow();
    s.getRange(r, 8).setFormula('IF(C' + r + '="","",IF(D' + r + '="Item",IF(G' + r + '>0,0,F' + r + '),F' + r + '-G' + r + '))');
    s.getRange(r, 10).setFormula('IF(C' + r + '="","",IF(H' + r + '<=0,"Settled",IF(I' + r + '="","Outstanding",IF(I' + r + '<TODAY(),"Overdue","Outstanding"))))');
    _auditRow(who.email, 'Web App', 'LOAN_ADDED', RL.TABS.LOANS, o.Contact, '-', o['Item / Description'] || '');
    return { ok: true };
  } catch (err) { return _apiErr(err); }
}
function apiLogMood(rating) {
  try {
    var email = String(Session.getActiveUser().getEmail() || '').toLowerCase();
    if (!email) throw new Error('Sign in with a Google account to record mood');
    if (RL.MOODS.indexOf(rating) < 0) throw new Error('Invalid mood: ' + rating);
    var s = sh(RL.TABS.MOOD);
    var r = s.appendRow([_dstr(new Date()), rating, null, email, '']).getRow();
    s.getRange(r, 3).setFormula('IF(B' + r + '="","",IF(B' + r + '="Awesome",5,IF(B' + r +
      '="Good",4,IF(B' + r + '="Meh",3,IF(B' + r + '="Bad",2,IF(B' + r + '="Awful",1,""))))))');
    _auditRow(email, 'Web App', 'MOOD_RECORDED', RL.TABS.MOOD, '-', '-', rating);
    return { ok: true };
  } catch (err) { return _apiErr(err); }
}
function apiIncrementMetric(metric) {
  try {
    var email = String(Session.getActiveUser().getEmail() || '').toLowerCase();
    if (!email) throw new Error('Sign in with a Google account');
    if (_listValues('Life Metrics').indexOf(metric) < 0) throw new Error('Unknown metric: ' + metric);
    var r = sh(RL.TABS.METRICS).appendRow([nextId('LM', RL.TABS.METRICS), _dstr(new Date()),
                                           metric, email, '']).getRow();
    _auditRow(email, 'Web App', 'METRIC_INCREMENT', RL.TABS.METRICS, metric, '-', '+1');
    return { ok: true };
  } catch (err) { return _apiErr(err); }
}
function apiSearch(q) {
  try {
    var email = String(Session.getActiveUser().getEmail() || '').toLowerCase();
    var isManager = getRole(email) === 'Manager';
    q = String(q || '').toLowerCase();
    if (q.length < 1) return { ok: true, contacts: [], notes: [] };
    var contacts = _rows(RL.TABS.CONTACTS).filter(function (c) {
      if (!isManager && (c['Visibility'] || '') === 'Manager only') return false;
      return ['First Name', 'Last Name', 'Nickname', 'Email', 'Tags', 'City', 'Company']
        .some(function (k) { return String(c[k] || '').toLowerCase().indexOf(q) >= 0; });
    }).map(function (c) {
      return { id: c['ID'], name: c['Full Name'], detail: [c['Relationship Group'], c['City'],
        c['Email']].filter(Boolean).join(' - ') };
    });
    var notes = _rows(RL.TABS.NOTES).filter(function (n) {
      return String(n['Title'] || '').toLowerCase().indexOf(q) >= 0 ||
             String(n['Body'] || '').toLowerCase().indexOf(q) >= 0;
    }).map(function (n) {
      return { id: n['ID'], contact: n['Contact'], title: n['Title'] };
    });
    return { ok: true, contacts: contacts.slice(0, 20), notes: notes.slice(0, 10) };
  } catch (err) { return _apiErr(err); }
}
function apiSendRemindersNow() {
  try {
    _requireRole(['Manager']);
    var r = sendDueReminders();
    return { ok: true, sent: r.sent, skipped: r.skipped, noEmail: r.noEmail };
  } catch (err) { return _apiErr(err); }
}

