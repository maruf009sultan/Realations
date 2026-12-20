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
 * Setup - The Realations menu + one-shot idempotent workspace setup: dropdowns, checkboxes, conditional formatting, native Google Tables, native charts.
 * ------------------------------------------------------------------- */

/* =================== menu =================== */
function onOpen() {
  ui().createMenu('Realations')
    .addItem('Setup / Repair Workspace', 'setupWorkspace')
    .addSeparator()
    .addItem('Life Metric +1', 'showMetricDialog')
    .addItem('Record Mood', 'showMoodDialog')
    .addSeparator()
    .addItem('Send Due Reminders Now', 'menuSendReminders')
    .addItem('Send Daily Digest Now', 'menuDigest')
    .addItem('Send Test Email', 'sendTestEmail')
    .addSeparator()
    .addItem('Import Contacts (CSV)', 'showCsvImportDialog')
    .addItem('Export vCards', 'exportVCards')
    .addSeparator()
    .addItem('Apply Permissions', 'menuApplyPermissions')
    .addItem('Create Time Triggers', 'createTimeTriggers')
    .addItem('Backup Vault (JSON)', 'backupVault')
    .addSeparator()
    .addItem('Open Web App', 'openWebApp')
    .addToUi();
}

/* =================== setup (idempotent) =================== */
function setupWorkspace() {
  var steps = [
    ['People list', _refreshPeopleList],
    ['Validations', _applyValidations],
    ['Checkboxes', _applyCheckboxes],
    ['Formatting', _applyConditionalFormatting],
    ['Native Tables', _buildNativeTables],
    ['Charts', _buildCharts],
    ['Permissions', applyPermissions],
    ['Triggers', createTimeTriggers],
    ['Hide system tabs', _hideSystemTabs]
  ];
  var report = [];
  steps.forEach(function (st) {
    try { st[1](); report.push(st[0] + ': OK'); }
    catch (err) { report.push(st[0] + ': ' + err.message); }
  });
  _auditRow(getSetting('admin_email', ''), 'System', 'WORKSPACE_SETUP', '-', '-',
            '-', report.join(' | '));
  toast('Setup complete: ' + report.join(' | '));
  Logger.log(report.join('\n'));
}

function _hideSystemTabs() {
  sh(RL.TABS.LISTS).hideSheet();
  sh(RL.TABS.CALC).hideSheet();
}

function _listCol(header) {
  var lists = sh(RL.TABS.LISTS);
  var head = lists.getRange(1, 1, 1, lists.getLastColumn()).getDisplayValues()[0];
  for (var c = 0; c < head.length; c++) {
    if (head[c] === header) return c + 1;
  }
  throw new Error('Lists column not found: ' + header);
}
function _listRange(header) {
  var col = _listCol(header);
  return sh(RL.TABS.LISTS).getRange(2, col, 499, 1);
}
function _listValues(header) {
  return _listRange(header).getDisplayValues().map(function (r) { return r[0]; })
    .filter(function (v) { return v !== ''; });
}

function _refreshPeopleList() {
  var lists = sh(RL.TABS.LISTS);
  var col = _listCol('People');
  var cs = sh(RL.TABS.CONTACTS);
  var names = ['Me'];
  var last = cs.getLastRow();
  if (last > 1) {
    cs.getRange(2, 2, last - 1, 2).getDisplayValues().forEach(function (r) {
      if (r[0]) names.push(r[0] + ' ' + (r[1] || ''));
    });
  }
  lists.getRange(2, col, 499, 1).clearContent();
  lists.getRange(2, col, names.length, 1)
    .setValues(names.map(function (n) { return [n]; }));
}

function _applyValidations() {
  var T = RL.TABS;
  var map = [
    [T.CONTACTS, 'E', 'Genders'], [T.CONTACTS, 'F', 'Pronouns'], [T.CONTACTS, 'I', 'Rel Groups'],
    [T.CONTACTS, 'J', 'Rel Types'], [T.CONTACTS, 'Q', 'Religions'], [T.CONTACTS, 'Z', 'Visibility'],
    [T.REL, 'B', 'People'], [T.REL, 'C', 'Rel Types'], [T.REL, 'D', 'People'],
    [T.ACT, 'C', 'People'], [T.ACT, 'D', 'Act Categories'], [T.ACT, 'E', 'Act Types'], [T.ACT, 'G', 'Emotions'],
    [T.NOTES, 'C', 'People'], [T.NOTES, 'D', 'Emotions'],
    [T.REM, 'B', 'People'], [T.REM, 'D', 'Rem Freqs'], [T.REM, 'H', 'Rem Channels'],
    [T.TASKS, 'B', 'People'], [T.TASKS, 'D', 'Task Statuses'], [T.TASKS, 'E', 'Task Priorities'],
    [T.GIFTS, 'B', 'People'], [T.GIFTS, 'C', 'Gift Occasions'], [T.GIFTS, 'E', 'Gift States'],
    [T.LOANS, 'B', 'People'], [T.LOANS, 'C', 'Loan Directions'], [T.LOANS, 'D', 'Loan Kinds'],
    [T.GOALS, 'B', 'People'], [T.GOALS, 'G', 'Goal Statuses'],
    [T.PETS, 'B', 'People'], [T.PETS, 'D', 'Pet Categories'],
    [T.METRICS, 'C', 'Life Metrics'], [T.MOOD, 'B', 'Moods'],
    [T.USERS, 'C', 'Roles'], [T.USERS, 'D', 'Row Scopes'], [T.USERS, 'E', 'Yes/No'],
    [T.USERS, 'F', 'Yes/No'], [T.USERS, 'G', 'User Statuses']
  ];
  map.forEach(function (m) {
    var rule = SpreadsheetApp.newDataValidation()
      .requireValueInRange(_listRange(m[2]), true)
      .setAllowInvalid(true)
      .setHelpText('Pick from the list (or extend it on the hidden Lists tab).')
      .build();
    sh(m[0]).getRange(m[1] + '2:' + m[1] + '500').setDataValidation(rule);
  });
  var s = sh(T.SETTINGS);
  [['C4', 'Currencies'], ['C8', 'On/Off'], ['C9', 'On/Off'], ['C11', 'On/Off'], ['C12', 'On/Off'],
   ['C16', 'Roles'], ['C17', 'Visibility']].forEach(function (m) {
    var rule = SpreadsheetApp.newDataValidation()
      .requireValueInRange(_listRange(m[1]), true).setAllowInvalid(true).build();
    s.getRange(m[0]).setDataValidation(rule);
  });
}

function _applyCheckboxes() {
  var T = RL.TABS;
  [[T.CONTACTS, 'Y2:Y500'], [T.NOTES, 'G2:G500'], [T.REM, 'J2:J500']].forEach(function (m) {
    sh(m[0]).getRange(m[1]).setDataValidation(
      SpreadsheetApp.newDataValidation().requireCheckbox().build());
  });
}

function _applyConditionalFormatting() {
  var T = RL.TABS;
  function rules(sheet, list) {
    sheet.clearConditionalFormatRules();
    sheet.setConditionalFormatRules(list);
  }
  function textRule(sheet, a1, value, bg, fc) {
    return SpreadsheetApp.newConditionalFormatRule()
      .whenTextEqualTo(value).setBackground(bg).setFontColor(fc).setBold(true)
      .setRanges([sheet.getRange(a1)]).build();
  }
  function formulaRule(sheet, a1, formula, bg) {
    return SpreadsheetApp.newConditionalFormatRule()
      .whenFormulaSatisfied(formula).setBackground(bg)
      .setRanges([sheet.getRange(a1)]).build();
  }
  function banding(sheet, a1) {
    return SpreadsheetApp.newConditionalFormatRule()
      .whenFormulaSatisfied('MOD(ROW(),2)=0').setBackground('#F1F5F9')
      .setRanges([sheet.getRange(a1)]).build();
  }
  var group = { bg: {}, fc: {} };
  function statusColors(sheet, a1, pairs) {
    return pairs.map(function (p) { return textRule(sheet, a1, p[0], p[1], p[2]); });
  }

  RL.DATA_TABS.forEach(function (t) {
    var s = sh(t);
    var L = s.getRange(1, s.getLastColumn()).getA1Notation().replace('1', '');
    rules(s, [banding(s, 'A2:' + L + '500')]);
  });

  var c = sh(T.CONTACTS);
  rules(c, [banding(c, 'A2:AD500'),
            formulaRule(c, 'A2:AD500', '$Y2=TRUE', '#FFF7ED'),
            formulaRule(c, 'A2:AD500', '$Z2="Manager only"', '#FEE2E2')]);
  var a = sh(T.ACT);
  rules(a, [banding(a, 'A2:K500')].concat(
    statusColors(a, 'G2:G500', [['Positive', '#DCFCE7', '#166534'],
                                ['Neutral', '#F1F5F9', '#475569'],
                                ['Negative', '#FEE2E2', '#991B1B']])));
  var n = sh(T.NOTES);
  rules(n, [banding(n, 'A2:H500'), formulaRule(n, 'A2:H500', '$G2=TRUE', '#FEF9C3')].concat(
    statusColors(n, 'D2:D500', [['Positive', '#DCFCE7', '#166534'],
                                ['Neutral', '#F1F5F9', '#475569'],
                                ['Negative', '#FEE2E2', '#991B1B']])));
  var r = sh(T.REM);
  rules(r, [banding(r, 'A2:K500')].concat(
    statusColors(r, 'I2:I500', [['Overdue', '#FEE2E2', '#991B1B'],
                                ['Due Soon', '#FEF3C7', '#92400E'],
                                ['Done', '#DCFCE7', '#166534'],
                                ['Scheduled', '#F1F5F9', '#475569']])));
  var t = sh(T.TASKS);
  var numRules = [
    SpreadsheetApp.newConditionalFormatRule().whenNumberLessThan(0)
      .setFontColor('#B91C1C').setBold(true).setRanges([t.getRange('G2:G500')]).build(),
    SpreadsheetApp.newConditionalFormatRule().whenNumberEqualTo(0)
      .setFontColor('#C2410C').setBold(true).setRanges([t.getRange('G2:G500')]).build()
  ];
  rules(t, [banding(t, 'A2:I500')].concat(numRules,
    statusColors(t, 'D2:D500', [['Open', '#FEF3C7', '#92400E'],
                                 ['In Progress', '#DBEAFE', '#1E40AF'],
                                 ['Done', '#DCFCE7', '#166534'],
                                 ['Cancelled', '#F1F5F9', '#94A3B8']]),
    statusColors(t, 'E2:E500', [['Urgent', '#FEE2E2', '#991B1B'],
                                ['High', '#FEF3C7', '#92400E']])));
  var g = sh(T.GIFTS);
  rules(g, [banding(g, 'A2:H500')].concat(
    statusColors(g, 'E2:E500', [['Idea', '#F1F5F9', '#475569'],
                                ['Searched', '#DBEAFE', '#1E40AF'],
                                ['Found', '#EDE9FE', '#5B21B6'],
                                ['Bought', '#FEF3C7', '#92400E'],
                                ['Offered', '#DCFCE7', '#166534']])));
  var l = sh(T.LOANS);
  rules(l, [banding(l, 'A2:K500')].concat(
    statusColors(l, 'J2:J500', [['Settled', '#DCFCE7', '#166534'],
                                ['Outstanding', '#FEF3C7', '#92400E'],
                                ['Overdue', '#FEE2E2', '#991B1B']])));
  var go = sh(T.GOALS);
  rules(go, [banding(go, 'A2:H500'),
    SpreadsheetApp.newConditionalFormatRule()
      .setGradientMinpointWithValue('#E0E7FF', SpreadsheetApp.InterpolationType.NUMBER, 0)
      .setGradientMaxpointWithValue('#4F46E5', SpreadsheetApp.InterpolationType.NUMBER, 1)
      .setRanges([go.getRange('F2:F500')]).build()].concat(
    statusColors(go, 'G2:G500', [['Active', '#DBEAFE', '#1E40AF'],
                                 ['Achieved', '#DCFCE7', '#166534'],
                                 ['Dropped', '#F1F5F9', '#94A3B8']])));
  var mo = sh(T.MOOD);
  rules(mo, [banding(mo, 'A2:E500')].concat(
    statusColors(mo, 'B2:B500', [['Awesome', '#D9F99D', '#3F6212'],
                                 ['Good', '#FEF9C3', '#713F12'],
                                 ['Meh', '#CFFAFE', '#155E75'],
                                 ['Bad', '#FFEDD5', '#9A3412'],
                                 ['Awful', '#FEE2E2', '#991B1B']])));
  var u = sh(T.USERS);
  rules(u, [banding(u, 'A2:I500')].concat(
    statusColors(u, 'C2:C500', [['Manager', '#EDE9FE', '#5B21B6'],
                                ['Editor', '#DBEAFE', '#1E40AF'],
                                ['Viewer', '#F1F5F9', '#475569']]),
    statusColors(u, 'G2:G500', [['Active', '#DCFCE7', '#166534'],
                                ['Revoked', '#FEE2E2', '#991B1B']])));
  var se = sh(T.SETTINGS);
  rules(se, [banding(se, 'A2:D500')]);
}

/* =================== native Google Tables (Sheets API) =================== */
function _buildNativeTables() {
  if (typeof Sheets === 'undefined') {
    throw new Error('Enable the Google Sheets API advanced service (docs/SETUP.md - enable the Sheets API service); banding kept meanwhile');
  }
  var id = ss().getId();
  var info = Sheets.Spreadsheets.get(id);
  var bySheetId = {};
  (info.sheets || []).forEach(function (s) {
    if (s.tables) s.tables.forEach(function (t) { bySheetId[s.properties.sheetId] = t; });
  });
  var requests = [];
  RL.DATA_TABS.forEach(function (name) {
    var sheet = sh(name);
    var sid = sheet.getSheetId();
    if (bySheetId[sid]) {
      requests.push({ deleteTable: { tableId: bySheetId[sid].tableId } });
    }
    requests.push({ clearBasicFilter: { sheetId: sid } });
    requests.push({
      addTable: {
        table: {
          name: 'tbl_' + name.toLowerCase().replace(/[^a-z0-9]+/g, '_'),
          range: {
            sheetId: sid,
            startRowIndex: 0,
            endRowIndex: Math.max(sheet.getLastRow(), 2),
            startColumnIndex: 0,
            endColumnIndex: sheet.getLastColumn()
          }
        }
      }
    });
  });
  Sheets.Spreadsheets.batchUpdate({ requests: requests }, id);
}

/* =================== native charts =================== */
function _buildCharts() {
  var dash = sh(RL.TABS.DASH), calc = sh(RL.TABS.CALC);
  dash.getCharts().forEach(function (ch) { dash.removeChart(ch); });
  function build(type, a1, title, colors, pos, extra) {
    var b = dash.newChart().setChartType(type)
      .addRange(calc.getRange(a1))
      .setNumHeaders(1)
      .setPosition(pos[0], pos[1], 0, 0)
      .setOption('title', title)
      .setOption('colors', colors)
      .setOption('width', 560).setOption('height', 320)
      .setOption('backgroundColor', '#FFFFFF')
      .setOption('titleTextStyle', { color: '#0F172A', fontSize: 13, bold: true });
    if (extra) Object.keys(extra).forEach(function (k) { b = b.setOption(k, extra[k]); });
    dash.insertChart(b.build());
  }
  build(Charts.ChartType.COLUMN, 'A1:B7', 'Activities per month', ['#4F46E5'], [10, 2],
        { legend: { position: 'none' } });
  build(Charts.ChartType.DOUGHNUT, 'D1:E5', 'Contacts by relationship group',
        ['#4F46E5', '#7C3AED', '#0284C7', '#059669'], [10, 9], { pieHole: 0.55 });
  build(Charts.ChartType.LINE, 'G1:H15', 'Mood - daily average (14 days)', ['#0891B2'], [26, 2],
        { legend: { position: 'none' }, curveType: 'function' });
  build(Charts.ChartType.BAR, 'J1:K5', 'Outstanding loans by contact', ['#E11D48'], [26, 9],
        { legend: { position: 'none' } });
}
