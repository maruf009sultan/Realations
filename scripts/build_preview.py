#!/usr/bin/env python3
"""
Build preview/index.html - a fully offline, single-file demo of the Realations
web app, with sample data extracted from template/Realations_Template.xlsx.

A local mock of google.script.run serves the same payloads the real
apiBootstrap() returns, so the unmodified src/WebApp.html frontend runs in
any browser with zero setup.

Usage:
    python3 scripts/build_preview.py [--chartjs PATH]

Chart.js is inlined if a local copy is found (scripts/vendor/chart.umd.min.js
or the path given), otherwise it is downloaded from the CDN, and if that
fails the preview keeps the CDN <script> tag.
"""
import argparse
import json
import os
import re
import sys
import urllib.request
from datetime import datetime

HERE = os.path.dirname(os.path.abspath(__file__))
ROOT = os.path.dirname(HERE)
SRC_HTML = os.path.join(ROOT, 'src', 'WebApp.html')
TEMPLATE = os.path.join(ROOT, 'template', 'Realations_Template.xlsx')
OUT = os.path.join(ROOT, 'preview', 'index.html')
CHART_CDN = ('<script src="https://cdn.jsdelivr.net/npm/chart.js@4.4.1'
             '/dist/chart.umd.min.js"></script>')
CHART_URL = 'https://cdn.jsdelivr.net/npm/chart.js@4.4.1/dist/chart.umd.min.js'

import openpyxl  # noqa: E402


def cvt(v):
    """Spreadsheet cell -> display string (getDisplayValues semantics)."""
    if v is None:
        return ''
    if isinstance(v, bool):
        return 'TRUE' if v else 'FALSE'
    if isinstance(v, datetime):
        return v.strftime('%Y-%m-%d')
    if isinstance(v, float) and v == int(v):
        return str(int(v))
    return str(v).strip()


def rows_of(ws):
    headers = [str(c.value) if c.value is not None else '' for c in ws[1]]
    out = []
    for row in ws.iter_rows(min_row=2):
        if all(c.value is None or c.value == '' for c in row):
            continue
        obj = {}
        for h, c in zip(headers, row):
            if h:
                obj[h] = cvt(c.value)
        out.append(obj)
    return out


def norm_bool(s):
    return 'TRUE' if str(s).upper() in ('TRUE', 'TRUE()', 'YES', '1') else 'FALSE'


def parse_date(s):
    m = re.match(r'(\d{4})-(\d{1,2})-(\d{1,2})', str(s or ''))
    return (int(m.group(1)), int(m.group(2)), int(m.group(3))) if m else None


def days_between(a, b):
    return (datetime(*a) - datetime(*b)).days


def extract_demo():
    wb = openpyxl.load_workbook(TEMPLATE)
    demo = {
        'contacts': rows_of(wb['Contacts']),
        'relationships': rows_of(wb['Relationships']),
        'activities': rows_of(wb['Activities']),
        'notes': rows_of(wb['Notes']),
        'reminders': rows_of(wb['Reminders']),
        'tasks': rows_of(wb['Tasks']),
        'gifts': rows_of(wb['Gifts']),
        'loans': rows_of(wb['Loans']),
        'goals': rows_of(wb['Goals']),
        'pets': rows_of(wb['Pets']),
        'metrics': rows_of(wb['Life Metrics']),
        'mood': rows_of(wb['Mood']),
        'audit': rows_of(wb['Audit Log']),
    }

    # ---- settings (key -> value)
    settings = {}
    for r in rows_of(wb['Settings']):
        if r.get('Key'):
            settings[r['Key']] = r.get('Value', '')
    demo['settings'] = settings
    demo['metricNames'] = [c for c in rows_of_lists(wb) if c]
    demo['email'] = 'your.email@gmail.com'

    # ---- computed columns (mirror the live spreadsheet formulas)

    # Contacts: Full Name, Age, Times Interacted, Last Talked To
    for c in demo['contacts']:
        c['Full Name'] = (c['First Name'] + ' ' + (c.get('Last Name') or '')).strip()
        b = parse_date(c.get('Birthday'))
        today = datetime.now()
        c['Age'] = str(today.year - b[0]) if b else ''
        c['Needs Verification'] = norm_bool(c.get('Needs Verification'))

    for c in demo['contacts']:
        acts = [a for a in demo['activities'] if a['Contact'] == c['Full Name']]
        c['Times Interacted'] = str(len(acts))
        c['Last Talked To'] = max((a['Date'] for a in acts if a.get('Date')), default='')

    # Reminders: Status (Done / Overdue / Due Soon / Scheduled)
    today = datetime.now()
    days_before = int(float(settings.get('reminder_days_before', '3') or 3))
    for r in demo['reminders']:
        r['Done'] = norm_bool(r.get('Done'))
        if r['Done'] == 'TRUE' or not r.get('Next Due'):
            r['Status'] = 'Done' if r['Done'] == 'TRUE' else 'Scheduled'
            continue
        d = parse_date(r['Next Due'])
        if not d:
            r['Status'] = 'Scheduled'
        elif datetime(*d) < today:
            r['Status'] = 'Overdue'
        elif (datetime(*d) - today).days <= days_before:
            r['Status'] = 'Due Soon'
        else:
            r['Status'] = 'Scheduled'

    # Tasks: Days Left
    for t in demo['tasks']:
        d = parse_date(t.get('Due Date'))
        t['Days Left'] = str((datetime(*d) - today).days) if d else ''

    # Loans: Balance + Status
    for l in demo['loans']:
        val, rep = float(l.get('Value') or 0), float(l.get('Repaid') or 0)
        l['Balance'] = str(int(val - rep)) if (val - rep) == int(val - rep) else str(val - rep)
        if l.get('Kind') == 'Item':
            l['Balance'] = str(0 if rep > 0 else int(val))
        bal = float(l['Balance'] or 0)
        d = parse_date(l.get('Due Date'))
        l['Status'] = ('Settled' if bal <= 0 else
                       'Outstanding' if not d else
                       ('Overdue' if datetime(*d) < today else 'Outstanding'))

    # Mood: Score
    score = {'Awesome': 5, 'Good': 4, 'Meh': 3, 'Bad': 2, 'Awful': 1}
    for m in demo['mood']:
        m['Score'] = str(score.get(m.get('Rating'), 0))
        m['Date'] = (m['Date'] or '')[:10]

    # Life Metrics / Activities: trim dates
    for m in demo['metrics']:
        m['Date'] = (m['Date'] or '')[:10]
    for a in demo['activities']:
        a['Date'] = (a['Date'] or '')[:10]

    # ---- top up the audit feed so the demo audit view looks alive
    acts_recent = sorted(demo['activities'], key=lambda a: a['Date'])[-6:]
    synth = []
    for i, a in enumerate(acts_recent):
        synth.append({'Timestamp': a['Date'] + ' 2%d:0%d' % (1 + i % 8, i % 6),
                      'User': demo['email'], 'Surface': 'Web App',
                      'Action': 'ACTIVITY_LOGGED', 'Tab': 'Activities',
                      'Target': a['Contact'], 'Old Value': '-',
                      'New Value': a.get('Summary') or a.get('Type', '')})
    synth += [
        {'Timestamp': '2026-12-19 09:12', 'User': demo['email'], 'Surface': 'Sheet',
         'Action': 'CONTACT_UPDATED', 'Tab': 'Contacts', 'Target': 'Arif Hossain',
         'Old Value': '+880 181 555 0102', 'New Value': '+880 181 555 0199'},
        {'Timestamp': '2026-12-18 22:41', 'User': demo['email'], 'Surface': 'Web App',
         'Action': 'MOOD_RECORDED', 'Tab': 'Mood', 'Target': '-', 'Old Value': '-',
         'New Value': 'Good'},
        {'Timestamp': '2026-12-18 08:03', 'User': demo['email'], 'Surface': 'System',
         'Action': 'REMINDERS_SENT', 'Tab': 'Reminders', 'Target': '-', 'Old Value': '-',
         'New Value': '2 sent / 1 already handled / 0 without email'},
        {'Timestamp': '2026-12-17 19:26', 'User': demo['email'], 'Surface': 'Web App',
         'Action': 'TASK_COMPLETED', 'Tab': 'Tasks', 'Target': 'Book anniversary dinner',
         'Old Value': 'Open', 'New Value': 'Done'},
        {'Timestamp': '2026-12-17 10:05', 'User': demo['email'], 'Surface': 'Web App',
         'Action': 'METRIC_INCREMENT', 'Tab': 'Life Metrics', 'Target': 'Read a chapter',
         'Old Value': '-', 'New Value': '+1'},
        {'Timestamp': '2026-12-16 21:19', 'User': demo['email'], 'Surface': 'Web App',
         'Action': 'CONTACT_CREATED', 'Tab': 'Contacts', 'Target': 'Tasnim Rahman',
         'Old Value': '-', 'New Value': 'CT-015'},
    ]
    demo['audit'] = sorted(demo['audit'] + synth, key=lambda a: a['Timestamp'])
    return demo


def rows_of_lists(wb):
    ws = wb['Lists']
    headers = [str(c.value) if c.value is not None else '' for c in ws[1]]
    col = headers.index('Life Metrics')
    out = []
    for row in ws.iter_rows(min_row=2):
        v = row[col].value
        if v not in (None, ''):
            out.append(cvt(v))
    return out


MOCK_JS = r"""
/* ============================================================
 * Realations - offline preview harness (auto-generated by
 * scripts/build_preview.py). Mocks google.script.run with
 * sample data from template/Realations_Template.xlsx.
 * No network, no Google account needed.
 * ============================================================ */
(function () {
  var DEMO = __DEMO__;
  var STATE = JSON.parse(JSON.stringify(DEMO));
  var EMAIL = DEMO.email;
  var MOOD_SCORE = { Awesome: 5, Good: 4, Meh: 3, Bad: 2, Awful: 1 };
  var DAYS_BEFORE = Number(STATE.settings.reminder_days_before || 3);

  function toDate(s) {
    if (!s) return null;
    var m = String(s).match(/(\d{4})-(\d{1,2})-(\d{1,2})/);
    return m ? new Date(+m[1], +m[2] - 1, +m[3]) : null;
  }
  function today() { var t = new Date(); t.setHours(0, 0, 0, 0); return t; }
  function dstr(d) {
    return d.getFullYear() + '-' + ('0' + (d.getMonth() + 1)).slice(-2) + '-' + ('0' + d.getDate()).slice(-2);
  }
  function nextId(prefix, arr) {
    var max = 0;
    arr.forEach(function (r) {
      var m = String(r['ID'] || '').match(new RegExp('^' + prefix + '-(\\d+)$'));
      if (m) max = Math.max(max, +m[1]);
    });
    return prefix + '-' + ('000' + (max + 1)).slice(-3);
  }
  function reminderStatus(r) {
    if (r['Done'] === 'TRUE') return 'Done';
    var d = toDate(r['Next Due']); if (!d) return 'Scheduled';
    var t = today();
    if (d < t) return 'Overdue';
    return d <= new Date(t.getTime() + DAYS_BEFORE * 86400000) ? 'Due Soon' : 'Scheduled';
  }
  function kpis(contacts) {
    var t = today(), monthStart = new Date(t.getFullYear(), t.getMonth(), 1);
    var birthdays = 0;
    contacts.forEach(function (c) { var d = toDate(c['Birthday']); if (d && d.getMonth() === t.getMonth()) birthdays++; });
    var openTasks = STATE.tasks.filter(function (x) { return x['Status'] === 'Open' || x['Status'] === 'In Progress'; }).length;
    var loans = 0;
    STATE.loans.forEach(function (l) { var v = Number(l['Balance']); if (v > 0) loans += v; });
    var acts = STATE.activities.filter(function (a) { var d = toDate(a['Date']); return d && d >= monthStart; }).length;
    var due7 = 0, overdue = 0;
    STATE.reminders.forEach(function (r) {
      if (r['Done'] === 'TRUE' || !r['Next Due']) return;
      var d = toDate(r['Next Due']); if (!d) return;
      if (d < t) overdue++; else if (d <= new Date(t.getTime() + 7 * 86400000)) due7++;
    });
    var ms = STATE.mood.map(function (m) { return { d: toDate(m['Date']), s: Number(m['Score']) || 0 }; })
      .filter(function (m) { return m.d && m.s && m.d >= new Date(t.getTime() - 29 * 86400000); });
    var moodAvg = ms.length ? Math.round(ms.reduce(function (a, b) { return a + b.s; }, 0) / ms.length * 10) / 10 : 0;
    return { contacts: contacts.length, due7: due7, overdue: overdue, openTasks: openTasks,
             outstandingLoans: loans, birthdaysThisMonth: birthdays, activitiesThisMonth: acts, moodAvg30: moodAvg };
  }
  function recomputeContact(c) {
    c['Full Name'] = (c['First Name'] + ' ' + (c['Last Name'] || '')).trim();
    var b = toDate(c['Birthday']);
    c['Age'] = b ? String(today().getFullYear() - b.getFullYear()) : '';
    var acts = STATE.activities.filter(function (a) { return a['Contact'] === c['Full Name']; });
    c['Times Interacted'] = String(acts.length);
    var last = '';
    acts.forEach(function (a) { if (a['Date'] && a['Date'] > last) last = a['Date']; });
    c['Last Talked To'] = last;
  }
  function payload() {
    var contacts = STATE.contacts;
    var visible = {};
    contacts.forEach(function (c) { visible[c['Full Name']] = true; });
    function scoped(arr) { return arr.filter(function (r) { return !r['Contact'] || visible[r['Contact']]; }); }
    return {
      ok: true, email: EMAIL, role: 'Manager', version: '1.0.0',
      vaultName: STATE.settings.vault_name || 'Realations', currency: STATE.settings.default_currency || 'USD',
      sheetUrl: '#', webappUrl: '',
      moods: ['Awesome', 'Good', 'Meh', 'Bad', 'Awful'],
      moodLog: STATE.mood.slice(-60),
      contacts: contacts, relationships: scoped(STATE.relationships),
      activities: scoped(STATE.activities), notes: scoped(STATE.notes),
      reminders: scoped(STATE.reminders), tasks: scoped(STATE.tasks),
      gifts: scoped(STATE.gifts), loans: scoped(STATE.loans),
      goals: scoped(STATE.goals), pets: scoped(STATE.pets),
      metrics: STATE.metrics.slice(-120), metricNames: STATE.metricNames,
      audit: STATE.audit.slice(-14), kpis: kpis(contacts)
    };
  }
  var API = {
    apiBootstrap: function () { return payload(); },
    apiUpsertContact: function (o) {
      o = o || {};
      if (!o['First Name']) return { ok: false, error: 'First name is required' };
      var c = null;
      STATE.contacts.forEach(function (x) { if (o.ID && x['ID'] === o.ID) c = x; });
      if (!c) {
        c = { 'ID': nextId('CT', STATE.contacts), 'Needs Verification': 'FALSE',
              'Visibility': STATE.settings.default_visibility || 'Everyone',
              'WhatsApp': '', 'Telegram': '', 'Religion': '', 'First Met': '',
              'Stay-in-Touch (days)': '', 'Created At': dstr(today()) };
        STATE.contacts.push(c);
      }
      ['First Name', 'Last Name', 'Nickname', 'Gender', 'Pronoun', 'Birthday',
       'Relationship Group', 'Relationship Type', 'Email', 'Phone', 'City', 'Country',
       'Company', 'Job Position', 'How We Met', 'Tags', 'Notes'].forEach(function (k) {
        if (o[k] !== undefined && o[k] !== null) c[k] = String(o[k]);
      });
      if (o['Needs Verification'] !== undefined)
        c['Needs Verification'] = o['Needs Verification'] ? 'TRUE' : 'FALSE';
      if (o['Visibility']) c['Visibility'] = String(o['Visibility']);
      recomputeContact(c);
      return { ok: true };
    },
    apiAddActivity: function (o) {
      o = o || {};
      if (!o.Contact || !o.Date) return { ok: false, error: 'Contact and date are required' };
      STATE.activities.push({
        'ID': nextId('AC', STATE.activities), 'Date': o.Date, 'Contact': o.Contact,
        'Category': o.Category || 'Social', 'Type': o.Type || 'Ate', 'Summary': o.Summary || '',
        'Emotional State': o.Emotional_State || 'Neutral', 'Location': o.Location || '',
        'Duration (min)': (o.Duration === undefined || o.Duration === '') ? '' : String(o.Duration),
        'Logged By': EMAIL, 'Created At': dstr(today()) });
      var c = STATE.contacts.filter(function (x) { return x['Full Name'] === o.Contact; })[0];
      if (c) recomputeContact(c);
      return { ok: true };
    },
    apiAddNote: function (o) {
      o = o || {};
      if (!o.Contact || !o.Title) return { ok: false, error: 'Contact and title are required' };
      STATE.notes.push({ 'ID': nextId('NT', STATE.notes), 'Date': o.Date || dstr(today()),
        'Contact': o.Contact, 'Emotional State': o.Emotional_State || 'Neutral',
        'Title': o.Title, 'Body': o.Body || '', 'Pinned': 'FALSE', 'Logged By': EMAIL });
      return { ok: true };
    },
    apiAddTask: function (o) {
      o = o || {};
      if (!o.Task) return { ok: false, error: 'Task is required' };
      var d = toDate(o.Date);
      STATE.tasks.push({ 'ID': nextId('TK', STATE.tasks), 'Contact': o.Contact || '',
        'Task': o.Task, 'Status': o.Status || 'Open', 'Priority': o.Priority || 'Medium',
        'Due Date': o.Date || '', 'Days Left': d ? String(Math.round((d - today()) / 86400000)) : '',
        'Completed At': '', 'Notes': o.Notes || '' });
      return { ok: true };
    },
    apiCompleteTask: function (id) {
      var t = STATE.tasks.filter(function (x) { return x['ID'] === id; })[0];
      if (!t) return { ok: false, error: 'Task not found: ' + id };
      t['Status'] = 'Done'; t['Completed At'] = dstr(today());
      return { ok: true };
    },
    apiAddReminder: function (o) {
      o = o || {};
      if (!o.Contact || !o.Title || !o['Next Due'])
        return { ok: false, error: 'Contact, title and next due are required' };
      var r = { 'ID': nextId('RM', STATE.reminders), 'Contact': o.Contact, 'Title': o.Title,
        'Frequency': o.Frequency || 'one_time', 'Next Due': o['Next Due'], 'Last Triggered': '',
        'Times Triggered': '0', 'Channel': o.Channel || 'Email', 'Status': '',
        'Done': 'FALSE', 'Notes': o.Notes || '' };
      r['Status'] = reminderStatus(r);
      STATE.reminders.push(r);
      return { ok: true };
    },
    apiAddGift: function (o) {
      o = o || {};
      if (!o.Contact || !o.Gift) return { ok: false, error: 'Contact and gift are required' };
      STATE.gifts.push({ 'ID': nextId('GF', STATE.gifts), 'Contact': o.Contact,
        'Occasion': o.Occasion || 'Birthday', 'Gift': o.Gift, 'State': o.State || 'Idea',
        'Est. Cost': o['Est. Cost'] ? String(o['Est. Cost']) : '', 'Link': o.Link || '', 'Notes': '' });
      return { ok: true };
    },
    apiAddLoan: function (o) {
      o = o || {};
      if (!o.Contact) return { ok: false, error: 'Contact is required' };
      var r = { 'ID': nextId('LN', STATE.loans), 'Contact': o.Contact,
        'Direction': o.Direction || 'Lent', 'Kind': o.Kind || 'Money',
        'Item / Description': o['Item / Description'] || '',
        'Value': String(Number(o.Value) || 0), 'Repaid': String(Number(o.Repaid) || 0),
        'Balance': '0', 'Due Date': o['Due Date'] || '', 'Status': '', 'Notes': '' };
      var v = Number(r['Value']), rep = Number(r['Repaid']);
      r['Balance'] = r['Kind'] === 'Item' ? (rep > 0 ? '0' : String(v)) : String(v - rep);
      var d = toDate(r['Due Date']);
      r['Status'] = (v - rep) <= 0 ? 'Settled' : (!d ? 'Outstanding' : (d < today() ? 'Overdue' : 'Outstanding'));
      STATE.loans.push(r);
      return { ok: true };
    },
    apiLogMood: function (rating) {
      if (!MOOD_SCORE[rating]) return { ok: false, error: 'Invalid mood: ' + rating };
      STATE.mood.push({ 'Date': dstr(today()), 'Rating': rating,
        'Score': String(MOOD_SCORE[rating]), 'User': EMAIL, 'Note': '' });
      return { ok: true };
    },
    apiIncrementMetric: function (metric) {
      if (STATE.metricNames.indexOf(metric) < 0) return { ok: false, error: 'Unknown metric: ' + metric };
      STATE.metrics.push({ 'ID': nextId('LM', STATE.metrics), 'Date': dstr(today()),
        'Metric': metric, 'User': EMAIL, 'Note': '' });
      return { ok: true };
    },
    apiSearch: function (q) {
      q = String(q || '').toLowerCase();
      if (!q) return { ok: true, contacts: [], notes: [] };
      var contacts = STATE.contacts.filter(function (c) {
        return ['First Name', 'Last Name', 'Nickname', 'Email', 'Tags', 'City', 'Company']
          .some(function (k) { return String(c[k] || '').toLowerCase().indexOf(q) >= 0; });
      }).map(function (c) {
        return { id: c['ID'], name: c['Full Name'],
                 detail: [c['Relationship Group'], c['City'], c['Email']].filter(Boolean).join(' - ') };
      });
      var notes = STATE.notes.filter(function (n) {
        return String(n['Title'] || '').toLowerCase().indexOf(q) >= 0 ||
               String(n['Body'] || '').toLowerCase().indexOf(q) >= 0;
      }).map(function (n) { return { id: n['ID'], contact: n['Contact'], title: n['Title'] }; });
      return { ok: true, contacts: contacts.slice(0, 20), notes: notes.slice(0, 10) };
    },
    apiSendRemindersNow: function () {
      var sent = 0;
      STATE.reminders.forEach(function (r) {
        if (r['Done'] === 'TRUE' || r['Channel'] !== 'Email') return;
        if (r['Status'] === 'Overdue' || r['Status'] === 'Due Soon') sent++;
      });
      return { ok: true, sent: sent, skipped: 0, noEmail: 0 };
    }
  };

  /* google.script.run mock - chained handlers, async like the real thing */
  function makeRun() {
    var onOk = function () {}, onFail = function () {};
    var proxy;
    var chain = {
      withSuccessHandler: function (f) { onOk = f; return proxy; },
      withFailureHandler: function (f) { onFail = f; return proxy; }
    };
    proxy = new Proxy(chain, {
      get: function (target, prop) {
        if (prop in target) return target[prop];
        return function () {
          var args = Array.prototype.slice.call(arguments);
          setTimeout(function () {
            try {
              var fn = API[prop];
              if (!fn) throw new Error('Not available in the offline preview: ' + String(prop));
              onOk(fn.apply(null, args));
            } catch (e) { onFail(e); }
          }, 180);
        };
      }
    });
    return proxy;
  }
  window.google = { script: { run: makeRun() } };
})();
"""

BADGE = ('<div style="position:fixed;left:14px;bottom:14px;z-index:99;'
         'background:rgba(99,102,241,.92);color:#fff;'
         "font:600 11px/1 Inter,-apple-system,sans-serif;padding:8px 13px;"
         'border-radius:99px;box-shadow:0 6px 20px rgba(0,0,0,.35);cursor:help"'
         ' title="This is the offline preview: sample data, no Google account needed. '
         'Build the full system with docs/SETUP.md.">Offline preview &middot; sample data</div>')


def get_chartjs(path_arg):
    candidates = [path_arg] if path_arg else [os.path.join(HERE, 'vendor', 'chart.umd.min.js')]
    for p in candidates:
        if p and os.path.isfile(p) and os.path.getsize(p) > 10000:
            return open(p, encoding='utf-8').read()
    print('  downloading Chart.js from CDN ...')
    try:
        return urllib.request.urlopen(CHART_URL, timeout=20).read().decode('utf-8')
    except Exception as e:  # noqa: BLE001
        print(f'  ! download failed ({e}); the preview will use the CDN tag')
        return None


def main():
    ap = argparse.ArgumentParser()
    ap.add_argument('--chartjs', default=None)
    args = ap.parse_args()

    demo = extract_demo()
    html = open(SRC_HTML, encoding='utf-8').read()

    marker = "<script>\n/* ================= Realations web app"
    assert marker in html, 'app script marker not found in src/WebApp.html'
    mock = '<script>\n' + MOCK_JS.replace('__DEMO__', json.dumps(demo, ensure_ascii=True)) + '\n</script>\n'
    html = html.replace(marker, mock + marker, 1)

    chartjs = get_chartjs(args.chartjs)
    if chartjs:
        assert CHART_CDN in html
        html = html.replace(CHART_CDN, '<script>/* Chart.js v4.4.1 | (c) Chart.js contributors | MIT | '
                              'inlined for offline preview */\n' + chartjs + '\n</script>')
        print('  inlined Chart.js (%.0f KB)' % (len(chartjs) / 1024))

    html = html.replace('</body>', BADGE + '\n</body>')

    os.makedirs(os.path.dirname(OUT), exist_ok=True)
    with open(OUT, 'w', encoding='utf-8') as f:
        f.write(html)
    print(f'  wrote {OUT} ({len(html) / 1024:.0f} KB)')
    n = sum(len(v) for k, v in demo.items() if isinstance(v, list))
    print(f'  demo rows: {n} '
          f'({len(demo["contacts"])} contacts, {len(demo["activities"])} activities, '
          f'{len(demo["mood"])} moods, {len(demo["audit"])} audit entries)')


if __name__ == '__main__':
    sys.exit(main())
