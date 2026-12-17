const accepted = new Set(['accepted']);
const rejected = new Set(['rejected', 'otr reject', 'cancel reject', 'rejected after revision', 'rejected after review']);
const interim = new Set(['', 'open', 'sent to revision', 'under review', 'pending', 'whoops']);
const deskLabels = new Set(['desk rejected', 'desk reject']);
export const horizons = [90, 180, 270, 365];
export const lowRisk = 10;

function classify(rows, { cutoff, origin, excludeAtAssignment }) {
  if (rows.some(r => !/^\d+$/.test(r.revision) || !Number.isSafeInteger(+r.revision)))
    return 'Invalid revision';
  const ordered = [...rows].sort((a, b) => +a.revision - +b.revision);
  const first = ordered[0], last = ordered.at(-1);
  if (+first.revision > 1) return 'Missing initial revision';
  if (new Set(ordered.map(r => +r.revision)).size !== rows.length) return 'Conflicting revision rows';
  const { submitted, assigned } = first;
  if (submitted == null || (origin === 'assigned' && assigned == null)) return 'Missing origin';
  if (rows.some(r => r.submitted != null && r.submitted !== submitted)) return 'Inconsistent submission dates';
  if (assigned != null && assigned < submitted) return 'Assignment before submission';
  const start = first[origin];
  if (start > cutoff) return 'Origin after cutoff';

  const events = [];
  let prior = submitted;
  for (const r of ordered) {
    const outcome = r.outcome.toLowerCase(), desk = r.desk.toLowerCase();
    if (!['yes', 'y', '1', 'true', 'no', 'n', '0', 'false', ''].includes(desk)) return 'Unknown desk flag';
    const isDesk = ['yes', 'y', '1', 'true'].includes(desk) || deskLabels.has(outcome);
    if (!isDesk && (r.deskDate != null || r.issues.includes('Invalid deskDate'))) return 'Unconfirmed desk date';
    const code = accepted.has(outcome) ? 1 : rejected.has(outcome) ? 2 : 0;
    if (!code && !interim.has(outcome) && !deskLabels.has(outcome)) return 'Unmapped outcome';
    if (isDesk && (code === 1 || outcome === 'sent to revision')) return 'Conflicting terminal outcomes';
    if (code || isDesk) {
      const end = isDesk ? (r.deskDate ?? (deskLabels.has(outcome) ? r.decision : null)) : r.decision;
      if (end == null) return 'Missing decision date';
      if (end < prior) return 'Decision before submission or revision';
      events.push({ end, e: isDesk ? 2 : code, desk: isDesk, first: r === first });
    } else {
      if (events.length) return 'Activity after terminal outcome';
      if (r.decision != null && r.decision < prior) return 'Nonmonotone revision dates';
      if (r.decision != null) prior = r.decision;
    }
  }
  // Repeated desk flags refer to a single event. All other multiple terminals are ambiguous.
  if (events.length > 1 && !events.every(e => e.desk)) return 'Conflicting terminal outcomes';
  const event = events.sort((a, b) => a.end - b.end)[0];
  if (event && event.end < start) return 'Decision before origin';
  if (event && !event.desk && assigned != null && event.end < assigned) return 'Non-desk decision before assignment';
  const observed = event && event.end <= cutoff;
  if (origin === 'assigned' && excludeAtAssignment && observed && event.desk && event.first && event.end === start)
    return 'Desk rejection at assignment';
  const end = observed ? event.end : cutoff;
  const e = observed ? event.e : 0;
  const desk = Boolean(observed && event.desk);
  const changed = new Set(rows.map(r => r.editor).filter(Boolean)).size > 1;
  return {
    id: first.id, article: first.article || 'Unknown', editor: last.editor || 'Unassigned', changed,
    submitted, assigned, versions: rows.length, start, end, t: end - start, e, desk,
    status: !e ? 'Censored' : desk ? 'Desk rejected' : e === 1 ? 'Accepted' : 'Other rejection'
  };
}

export function cohort(model, { cutoff, origin = 'submitted', excludeAtAssignment = true }) {
  if (model.kind !== 'history' || !Number.isInteger(cutoff) || !['submitted', 'assigned'].includes(origin))
    throw Error('Check cutoff, origin and history input.');
  const items = [], excluded = [];
  for (const group of model.groups) {
    const result = classify(group, { cutoff, origin, excludeAtAssignment });
    if (typeof result === 'string') excluded.push({ id: group[0].id, reason: result });
    else items.push(result);
  }
  return { items, excluded, audit: model.audit };
}

// One entry at time zero per manuscript. Count everyone tied at t in Y(t).
export function aalenJohansen(items) {
  const sorted = [...items].sort((a, b) => a.t - b.t);
  const steps = [];
  let s = 1, f1 = 0, f2 = 0;
  for (let i = 0; i < sorted.length;) {
    const n = sorted.length - i, t = sorted[i].t;
    if (!Number.isSafeInteger(t) || t < 0) throw Error('Invalid follow-up time.');
    const counts = [0, 0, 0];
    while (i < sorted.length && sorted[i].t === t) {
      const { e } = sorted[i++];
      if (![0, 1, 2].includes(e)) throw Error('Invalid cause code.');
      counts[e]++;
    }
    const [c, d1, d2] = counts;
    f1 += s * d1 / n;
    f2 += s * d2 / n;
    s *= 1 - (d1 + d2) / n;
    steps.push({ t, n, c, d1, d2, s, f1, f2 });
  }
  return steps;
}

// Include events at h in the estimates. The risk set is measured just before h.
export function atDay(steps, h) {
  if (!steps.length || h < 0 || h > steps.at(-1).t) return null;
  let previous;
  for (const step of steps) {
    if (step.t <= h) previous = step;
    if (step.t >= h) return { n: step.n, f1: previous?.f1 ?? 0, f2: previous?.f2 ?? 0, s: previous?.s ?? 1 };
  }
}
