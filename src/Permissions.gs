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
 * Permissions - Role model (Manager / Editor / Viewer) + row-level protection for "Manager only" contacts.
 * ------------------------------------------------------------------- */

/* =================== permissions =================== */
function _users() {
  return _rows(RL.TABS.USERS).map(function (u) {
    return { email: String(u['Email'] || '').toLowerCase(), name: u['Name'],
             role: u['Role'] || 'Viewer', scope: u['Row Scope'] || 'All',
             canMail: u['Can Send Mail'] === 'Yes', canExport: u['Can Export'] === 'Yes',
             status: u['Status'] || 'Active' };
  });
}
function getRole(email) {
  email = String(email || '').toLowerCase();
  var admin = String(getSetting('admin_email', '')).toLowerCase();
  if (admin && email === admin) return 'Manager';
  var u = _users().filter(function (x) { return x.email && x.email === email && x.status === 'Active'; })[0];
  if (u) return u.role;
  return getSetting('default_role', 'Viewer');
}
function menuApplyPermissions() { applyPermissions(); toast('Permissions applied from Users & Permissions.'); }
function applyPermissions() {
  var tag = RL.TAG;
  ss().getProtections(SpreadsheetApp.ProtectionType.SHEET).forEach(function (p) {
    if (String(p.getDescription()).indexOf(tag) === 0) p.remove();
  });
  ss().getProtections(SpreadsheetApp.ProtectionType.RANGE).forEach(function (p) {
    if (String(p.getDescription()).indexOf(tag) === 0) p.remove();
  });
  var users = _users().filter(function (u) { return u.email && u.status === 'Active'; });
  var managers = users.filter(function (u) { return u.role === 'Manager'; }).map(function (u) { return u.email; });
  var editors = users.filter(function (u) { return u.role === 'Manager' || u.role === 'Editor'; })
    .map(function (u) { return u.email; });
  var admin = String(getSetting('admin_email', '')).toLowerCase();
  if (managers.indexOf(admin) < 0) managers.push(admin);
  if (editors.indexOf(admin) < 0) editors.push(admin);

  function protectTab(name, allowed) {
    var p = sh(name).protect();
    p.setDescription(tag + ' ' + name);
    try { p.removeEditors(p.getEditors().map(function (u) { return u.getEmail(); })); } catch (e) {}
    try { if (p.canDomainEdit()) p.setDomainEdit(false); } catch (e) {}
    allowed.forEach(function (e2) { try { p.addEditor(e2); } catch (e3) {} });
  }
  [RL.TABS.SETTINGS, RL.TABS.USERS, RL.TABS.AUDIT, RL.TABS.MAIL, RL.TABS.DASH, RL.TABS.README]
    .forEach(function (t) { protectTab(t, managers); });
  RL.DATA_TABS.forEach(function (t) { protectTab(t, editors); });

  // Row-level protection: contacts flagged "Manager only" (web app also hides them)
  var cs = sh(RL.TABS.CONTACTS);
  _rows(RL.TABS.CONTACTS).forEach(function (r) {
    if ((r['Visibility'] || '') === 'Manager only') {
      var p = cs.getRange('A' + r._row + ':AD' + r._row).protect();
      p.setDescription(tag + ' row');
      try { p.removeEditors(p.getEditors().map(function (u) { return u.getEmail(); })); } catch (e) {}
      managers.forEach(function (m) { try { p.addEditor(m); } catch (e2) {} });
    }
  });
}
