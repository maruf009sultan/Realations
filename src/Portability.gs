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
 * Portability - vCard export, JSON backup to Drive, open-web-app helper.
 * ------------------------------------------------------------------- */

/* =================== vCard export & backup =================== */
function _vaultFolder() {
  var it = DriveApp.getFoldersByName('Realations');
  return it.hasNext() ? it.next() : DriveApp.createFolder('Realations');
}
function exportVCards() {
  var email = Session.getActiveUser().getEmail() || getSetting('admin_email', '');
  var rows = _rows(RL.TABS.CONTACTS), out = [];
  rows.forEach(function (c) {
    if (!c['First Name']) return;
    out.push('BEGIN:VCARD', 'VERSION:4.0',
      'N:' + (c['Last Name'] || '') + ';' + c['First Name'] + ';;;',
      'FN:' + (c['First Name'] + ' ' + (c['Last Name'] || '')).trim());
    if (c['Nickname']) out.push('NICKNAME:' + c['Nickname']);
    if (c['Email']) out.push('EMAIL;TYPE=INTERNET:' + c['Email']);
    if (c['Phone']) out.push('TEL;TYPE=CELL:' + c['Phone']);
    if (c['Birthday']) out.push('BDAY:' + c['Birthday']);
    if (c['Job Position'] || c['Company']) {
      out.push('ORG:' + (c['Company'] || '') + ';' + (c['Job Position'] || ''));
    }
    if (c['Notes']) out.push('NOTE:' + String(c['Notes']).replace(/\n/g, '\\n'));
    out.push('END:VCARD');
  });
  var file = _vaultFolder().createFile('realations_contacts_' + _dstr(new Date()) + '.vcf',
    out.join('\r\n'), 'text/vcard');
  _auditRow(email, 'Sheet', 'VCARD_EXPORT', RL.TABS.CONTACTS, '-', '-', rows.length + ' vCards');
  toast('Exported ' + rows.length + ' vCards to the Realations folder.');
  return file.getUrl();
}
function backupVault() {
  var data = { version: RL.VERSION, exportedAt: nowStr(), settings: _rows(RL.TABS.SETTINGS) };
  RL.DATA_TABS.concat([RL.TABS.USERS]).forEach(function (t) { data[t] = _rows(t); });
  var file = _vaultFolder().createFile('realations_backup_' + _dstr(new Date()) + '.json',
    JSON.stringify(data, null, 2), 'application/json');
  _auditRow(getSetting('admin_email', ''), 'System', 'BACKUP', '-', '-', '-', file.getName());
  toast('Backup saved: ' + file.getName());
}
function openWebApp() {
  var url = getSetting('webapp_url', '');
  if (!url) {
    ui().alert('Web app not deployed yet.\n\nDeploy it once (docs/SETUP.md), then paste the URL into Settings > webapp_url. The menu item will open it directly afterwards.');
    return;
  }
  var html = _DLG_CSS + '<p>Web app URL:</p><p><a href="' + url + '" target="_blank" style="color:#4F46E5;font-weight:bold">' + url + '</a></p>';
  ui().showModalDialog(HtmlService.createHtmlOutput(html).setWidth(460).setHeight(120), 'Open Web App');
}
