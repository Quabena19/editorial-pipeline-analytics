import { ageMonths } from '../data/dates.js';
import { STAGES } from '../data/demo.js';

export const bands = ['Under 3 mo', '3–6 mo', '6–7 mo', '7–9 mo', '9–12 mo', '12+ mo'];
export const band = age => age == null ? 'Unknown' : bands[[3, 6, 7, 9, 12, Infinity].findIndex(x => age < x)];
const unique = values => [...new Set(values.filter(Boolean))];

export function quantile(values, q = 0.5) {
  const a = values.filter(Number.isFinite).sort((x, y) => x - y);
  if (!a.length) return null;
  const p = (a.length - 1) * q, lo = Math.floor(p);
  return a[lo] + (p - lo) * (a[Math.ceil(p)] - a[lo]);
}

export function compareVersions(a, b) {
  const x = a.split('.').map(Number), y = b.split('.').map(Number);
  for (let i = 0; i < Math.max(x.length, y.length); i++) {
    const d = (x[i] ?? 0) - (y[i] ?? 0);
    if (d) return d;
  }
  return 0;
}

function measured(start, end) {
  return start == null || start > end ? null : end - start;
}

function reviewerCheck(m) {
  const { invites: i, accepted: a, declined: d, reports: r } = m;
  if ((i != null && (a > i || d > i || r > i || (a != null && d != null && a + d > i))) ||
      (a != null && r > a)) return 'Inconsistent reviewer counts';
  if ([i, a, d, r].includes(null)) return 'Incomplete reviewer counts';
  return '';
}

export function snapshot(model, cutoff) {
  if (model.kind !== 'snapshot' || !Number.isInteger(cutoff)) throw Error('A snapshot and valid reference date are required.');
  const items = [], excluded = [];
  const audit = { ...model.audit, superseded: 0, merged: 0, conflicts: 0 };
  for (const rows of model.groups) {
    const id = rows[0].id;
    if (rows.some(m => m.version && (!/^\d+(\.\d+)*$/.test(m.version) || !m.version.split('.').every(x => Number.isSafeInteger(+x)))) ||
        (rows.length > 1 && rows.some(m => !m.version) && rows.some(m => m.version))) {
      excluded.push({ id, reason: 'Ambiguous version' });
      continue;
    }
    const sorted = [...rows].sort((a, b) => compareVersions(b.version, a.version));
    const latest = sorted.filter(m => !compareVersions(m.version, sorted[0].version));
    audit.superseded += rows.length - latest.length;
    const fields = Object.keys(latest[0]).filter(k => !['issues', 'task', 'taskStart', 'version'].includes(k));
    const conflict = latest.some(m => fields.some(k => m[k] !== latest[0][k]));
    const winner = conflict ? [...latest].sort((a, b) => (b.taskStart ?? -Infinity) - (a.taskStart ?? -Infinity))[0] : latest[0];
    const m = { ...winner, issues: unique(latest.flatMap(x => x.issues)), conflict };
    if (m.submitted != null && m.submitted > cutoff) {
      excluded.push({ id, reason: 'Submitted after reference date' });
      continue;
    }
    if (conflict) { m.issues.push('Latest version conflict'); audit.conflicts++; }
    else if (latest.length > 1) audit.merged++;
    m.tasks = unique(latest.map(x => x.task));
    const validStart = d => d != null && d <= cutoff && (m.submitted == null || d >= m.submitted);
    const starts = (conflict ? [winner] : latest).filter(x => x.task && validStart(x.taskStart)).map(x => x.taskStart);
    m.taskStart = starts.length ? Math.min(...starts) : null;
    if (latest.some(x => x.taskStart != null && !validStart(x.taskStart))) m.issues.push('Task outside observation window');
    if (m.tasks.length && m.taskStart == null) m.issues.push('Missing task start');
    if (!m.stage && !m.stageKey) m.issues.push('Unknown stage');
    m.stage ||= m.stageKey || 'Unknown';
    m.editor ||= 'Unassigned';
    m.article ||= 'Unknown';
    m.collection ||= 'Unknown';
    m.approver ||= 'Unassigned';
    m.version ||= 'Unknown';
    if (m.submitted == null) m.issues.push('Missing submission date');
    m.age = ageMonths(m.submitted, cutoff);
    m.band = band(m.age);
    m.taskDays = measured(m.taskStart, cutoff);
    m.inviteDays = validStart(m.lastInvite) ? measured(m.lastInvite, cutoff) : null;
    if (m.lastInvite != null && m.inviteDays == null) m.issues.push('Invitation outside observation window');
    const stage = m.stage + ' ' + m.stageKey;
    m.revision = /with author|author revision|out-for-(revision|amendment)/i.test(stage);
    m.inReview = /reviewers (invited|accepted)|invitations sent|awaiting reports|awaiting-review|peer review/i.test(stage);
    m.awaiting = /awaiting reports|reviewers accepted|awaiting-review-reports/i.test(stage);
    m.revisionLate = m.revision && m.due != null && m.due < cutoff;
    m.reportsLate = m.tasks.some(t => /overdue[ -](reviewer[ -])?reports/i.test(t));
    m.reviewIssue = reviewerCheck(m);
    if (m.reviewIssue) m.issues.push(m.reviewIssue);
    items.push(m);
  }
  items.sort((a, b) => (b.age ?? -1) - (a.age ?? -1));
  return { items, excluded, audit };
}

export function group(rows, key) {
  const grouped = new Map();
  for (const row of rows) {
    const values = key === 'task' ? (row.tasks.length ? row.tasks : ['No task']) : [row[key]];
    for (const label of values) {
      if (!grouped.has(label)) grouped.set(label, []);
      grouped.get(label).push(row);
    }
  }
  const rank = s => { const i = STAGES.indexOf(s); return i < 0 ? 100 : i; };
  return [...grouped].sort(([a, x], [b, y]) => key === 'stage' ? rank(a) - rank(b) || a.localeCompare(b) :
    y.length - x.length || a.localeCompare(b));
}

export function summary(rows) {
  const dated = rows.filter(m => m.age != null);
  const aged = dated.filter(m => m.age >= 6);
  const delayed = rows.filter(m => m.reportsLate || m.revisionLate);
  return { dated, aged, delayed, median: quantile(dated.map(m => m.age)),
    taskMedian: quantile(rows.map(m => m.taskDays)), taskN: rows.filter(m => m.taskDays != null).length };
}

export function review(rows) {
  const complete = rows.filter(m => !m.reviewIssue);
  const invited = complete.filter(m => m.invites > 0);
  const sum = k => invited.reduce((n, m) => n + m[k], 0);
  const invites = sum('invites'), accepted = sum('accepted'), declined = sum('declined');
  return { complete, invited, invites, accepted, declined, reports: sum('reports'), pending: invites - accepted - declined };
}

export function bottlenecks(rows) {
  const all = summary(rows);
  return group(rows, 'stage').map(([stage, list]) => {
    const s = summary(list), signals = [];
    if (list.length >= 5) {
      if (all.taskMedian > 0 && s.taskMedian >= 1.5 * all.taskMedian) signals.push('Long tasks');
      if (s.aged.length >= 3 && s.aged.length / s.dated.length >= 1.5 * all.aged.length / all.dated.length)
        signals.push('Older backlog');
    }
    return { stage, list, signals, ...s };
  });
}
