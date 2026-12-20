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
 * Dialogs - Sheet-side dialogs (mood, life metric +1) and the CSV contact importer.
 * ------------------------------------------------------------------- */

/* =================== dialogs: mood, metric, csv =================== */
var _DLG_CSS = '<style>body{font-family:Inter,Arial,sans-serif;margin:14px;color:#0F172A}' +
  'button{padding:9px 14px;margin:4px;border:1px solid #E2E8F0;border-radius:8px;background:#F8FAFC;cursor:pointer;font-size:13px}' +
  'button:hover{background:#E0E7FF}textarea{width:100%;height:180px;font-family:monospace;font-size:12px}' +
  '.ok{color:#059669;font-weight:bold}.err{color:#DC2626}</style>';
function showMoodDialog() {
  var btns = RL.MOODS.map(function (m) {
    return '<button onclick="pick(\'' + m + '\')">' + m + '</button>';
  }).join('');
  var html = _DLG_CSS + '<h3>How was today?</h3><div>' + btns + '</div>' +
    '<script>function pick(m){google.script.run.withSuccessHandler(function(){google.script.host.close();})' +
    '.recordMoodFromDialog(m);}<\/script>';
  ui().showModalDialog(HtmlService.createHtmlOutput(html).setWidth(340).setHeight(130), 'Record mood');
}
function recordMoodFromDialog(m) { apiLogMood(m); toast('Mood recorded: ' + m); }
function showMetricDialog() {
  var names = _listValues('Life Metrics');
  var btns = names.map(function (n) {
    return '<button onclick="pick(\'' + String(n).replace(/'/g, "\\'") + '\')">+1 &nbsp;' + n + '</button>';
  }).join('');
  var html = _DLG_CSS + '<h3>Life Metric +1</h3><div>' + btns + '</div>' +
    '<script>function pick(n){google.script.run.withSuccessHandler(function(){google.script.host.close();})' +
    '.incrementMetricFromDialog(n);}<\/script>';
  ui().showModalDialog(HtmlService.createHtmlOutput(html).setWidth(420).setHeight(140), 'Life Metrics');
}
function incrementMetricFromDialog(metric) { apiIncrementMetric(metric); toast('+1 ' + metric); }
function showCsvImportDialog() {
  var html = _DLG_CSS + '<h3>Import contacts (CSV)</h3>' +
    '<p style="font-size:12px;color:#64748B">Paste CSV with a header row. Recognized columns: ' +
    'first_name, last_name, nickname, gender, pronoun, birthday, group, type, email, phone, ' +
    'city, country, company, job, tags, notes, how_met.</p>' +
    '<textarea id="csv"></textarea>' +
    '<button onclick="go()" style="background:#4F46E5;color:#fff">Import</button>' +
    '<span id="res" class="ok"></span>' +
    '<script>function go(){var v=document.getElementById("csv").value;' +
    'google.script.run.withSuccessHandler(function(r){document.getElementById("res").textContent=r.msg;})' +
    '.withFailureHandler(function(e){var s=document.getElementById("res");s.className="err";s.textContent=e.message;})' +
    '.importContactsCsv(v);}<\/script>';
  ui().showModalDialog(HtmlService.createHtmlOutput(html).setWidth(520).setHeight(420), 'CSV import');
}
function importContactsCsv(text) {
  var email = Session.getActiveUser().getEmail() || getSetting('admin_email', '');
  if (getRole(email) === 'Viewer') throw new Error('Permission denied (Viewer)');
  var lines = String(text).replace(/\r/g, '').split('\n').filter(function (l) { return l.trim() !== ''; });
  if (lines.length < 2) throw new Error('Paste at least a header row and one data row.');
  var delim = (lines[0].split('\t').length > lines[0].split(',').length) ? '\t' : ',';
  function parseLine(line) {
    var out = [], cur = '', q = false;
    for (var i = 0; i < line.length; i++) {
      var ch = line[i];
      if (q) { if (ch === '"' && line[i + 1] === '"') { cur += '"'; i++; } else if (ch === '"') q = false; else cur += ch; }
      else if (ch === '"') q = true;
      else if (ch === delim) { out.push(cur); cur = ''; } else cur += ch;
    }
    out.push(cur);
    return out.map(function (v) { return v.trim(); });
  }
  var head = parseLine(lines[0]).map(function (h) {
    return h.toLowerCase().replace(/[^a-z_]/g, '_');
  });
  var colMap = {
    first_name: 'First Name', last_name: 'Last Name', nickname: 'Nickname', gender: 'Gender',
    pronoun: 'Pronoun', birthday: 'Birthday', group: 'Relationship Group',
    type: 'Relationship Type', relationship: 'Relationship Type', email: 'Email',
    phone: 'Phone', city: 'City', country: 'Country', company: 'Company',
    job: 'Job Position', job_title: 'Job Position', tags: 'Tags', notes: 'Notes', how_met: 'How We Met'
  };
  var imported = 0, skipped = 0;
  var cs = sh(RL.TABS.CONTACTS);
  for (var i = 1; i < lines.length; i++) {
    var vals = parseLine(lines[i]);
    var rec = {};
    head.forEach(function (h, idx) { if (colMap[h]) rec[colMap[h]] = vals[idx] || ''; });
    if (!rec['First Name']) { skipped++; continue; }
    var row = new Array(30).fill('');
    row[0] = nextId('CT', RL.TABS.CONTACTS);
    row[1] = rec['First Name'] || ''; row[2] = rec['Last Name'] || ''; row[3] = rec['Nickname'] || '';
    row[4] = rec['Gender'] || ''; row[5] = rec['Pronoun'] || '';
    if (rec['Birthday']) row[6] = _toDate(rec['Birthday']);
    row[8] = rec['Relationship Group'] || 'Friend'; row[9] = rec['Relationship Type'] || 'Friend';
    row[10] = rec['Email'] || ''; row[11] = rec['Phone'] || '';
    row[14] = rec['City'] || ''; row[15] = rec['Country'] || '';
    row[17] = rec['Company'] || ''; row[18] = rec['Job Position'] || '';
    row[20] = rec['How We Met'] || '';
    row[25] = false; row[26] = getSetting('default_visibility', 'Everyone');
    row[27] = rec['Tags'] || ''; row[28] = rec['Notes'] || ''; row[29] = _dstr(new Date());
    cs.appendRow(row);
    var r = cs.getLastRow();
    cs.getRange(r, 8).setFormula('IF(G' + r + '="","",DATEDIF(G' + r + ',TODAY(),"Y"))');
    cs.getRange(r, 23).setFormula('IF(AD' + r + '="","",IF(MAXIFS(Activities!$B$2:$B$1000,Activities!$C$2:$C$1000,AD' + r + ')=0,"",MAXIFS(Activities!$B$2:$B$1000,Activities!$C$2:$C$1000,AD' + r + ')))');
    cs.getRange(r, 24).setFormula('IF(AD' + r + '="","",COUNTIF(Activities!$C$2:$C$1000,AD' + r + '))');
    cs.getRange(r, 30).setFormula('IF(B' + r + '="","",B' + r + '&" "&C' + r + ')');
    imported++;
  }
  _refreshPeopleList();
  _auditRow(email, 'Sheet', 'CSV_IMPORT', RL.TABS.CONTACTS, '-', '-', imported + ' imported / ' + skipped + ' skipped');
  return { msg: 'Imported ' + imported + ' contacts (' + skipped + ' skipped).' };
}
