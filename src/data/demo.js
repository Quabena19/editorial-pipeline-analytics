import { date, iso } from './dates.js';

export const SEED = 74031;
export const AS_OF = '2025-12-31';
export const STAGES = ['Screening', 'Editor assignment', 'Reviewer selection', 'Invitations sent',
  'Awaiting reports', 'Editorial decision', 'Author revision'];

const tasks = ['Check submission', 'Assign editor', 'Select reviewers', 'Follow up invitations',
  'Collect reports', 'Assess reports', 'Await revision'];

// Simulation parameters are illustrative. No fitted parameters or external input.
export function simulate(seed = SEED) {
  let state = seed >>> 0;
  const random = () => (state = (Math.imul(state, 1664525) + 1013904223) >>> 0) / 4294967296;
  const int = (lo, hi) => lo + Math.floor(random() * (hi - lo + 1));
  const pick = items => items[int(0, items.length - 1)];
  const end = date(AS_OF);
  const snapshot = [['id', 'version', 'submitted', 'stage', 'editor', 'article_type', 'collection',
    'task', 'task_start', 'revision_due', 'last_invite', 'invitations', 'reviewers_accepted',
    'declined', 'reports', 'approver']];
  const history = [['id', 'revision', 'submitted', 'assigned', 'editor', 'article_type',
    'outcome', 'decision_date', 'desk_rejected', 'desk_date']];
  for (let i = 1; i <= 640; i++) {
    const id = 'SIM-' + String(i).padStart(4, '0');
    const article = pick(['Research article', 'Methods', 'Brief report', 'Review', 'Research article']);
    const editor = 'Editor ' + String(random() < 0.89 ? int(1, 10) : int(11, 18)).padStart(2, '0');
    const submitted = end - int(0, 599);
    const desk = random() < 0.16;
    const assigned = submitted + int(1, 13);
    const decision = desk ? assigned + pick([0, 0, 1, 3]) :
      assigned + int(35, 112) + int(0, 105) + (random() < 0.24 ? int(90, 230) : 0);
    const closed = decision <= end;
    const rounds = desk ? 0 : pick([0, 0, 1, 1, 1, 2]);
    let version = 1, recent = submitted;
    for (let r = 1; r <= rounds + 1; r++) {
      const milestone = assigned + Math.floor(r * (decision - assigned) / (rounds + 1));
      const revised = r <= rounds && milestone <= end;
      const outcome = revised ? 'Sent to revision' : !closed ? 'Open' :
        desk ? '' : random() < 0.58 ? 'Accepted' : 'Rejected';
      const handler = assigned > end ? '' : r > 1 && i % 17 === 0 ? 'Editor 19' : editor;
      const event = [id, r, iso(submitted), assigned > end || i % 57 === 0 ? '' : iso(assigned),
        handler, article, outcome, revised || (closed && !desk) ? iso(milestone) : '',
        desk && closed ? 'Yes' : 'No', desk && closed ? iso(decision) : ''];
      history.push(event);
      if (i % 53 === 0 && r === 1) history.push([...event]);
      version = r;
      if (!revised) break;
      recent = milestone;
    }
    if (closed) continue;
    const activityStart = Math.max(recent, assigned <= end ? assigned : submitted);
    const elapsed = end - activityStart;
    const s = assigned > end ? (end - submitted <= 3 ? 0 : 1) :
      desk ? 5 : pick([2, 2, 3, 3, 3, 4, 4, 4, 4, 4, 5, 5, 6, 6, 6]);
    const start = end - int(0, Math.min(elapsed, s === 4 ? 115 : s === 6 ? 71 : 38));
    const invited = s >= 3 && !desk ? int(3, 11) : 0;
    const accepted = !invited ? 0 : s === 3 ? int(0, 1) : int(2, Math.min(4, invited));
    const reports = !accepted || s === 3 ? 0 : s === 4 ? int(0, accepted - 1) : accepted;
    const task = s === 4 && end - start > 38 ? 'Resolve overdue reports' : tasks[s];
    const record = [id, version, i % 41 ? iso(submitted) : '', STAGES[s], history.at(-1)[4],
      article, pick(['General', 'Methods series', 'Field studies', 'General', '']),
      task, i % 23 ? iso(start) : '', s === 6 ? iso(start + 35) : '',
      invited ? iso(Math.max(activityStart, start - int(0, 17))) : '', invited, accepted,
      int(0, invited - accepted), i % 19 ? reports : '', s === 5 ? pick(['Lead A', 'Lead B']) : ''];
    snapshot.push(record);
    if (i % 9 === 0) snapshot.push([...record]);
    if (i % 11 === 0 && s === 4) {
      const other = [...record];
      other[7] = 'Check reviewer availability';
      other[8] = iso(Math.min(end, start + 2));
      snapshot.push(other);
    }
    if (version > 1 && i % 4 === 0) {
      const previous = [id, version - 1, record[2], STAGES[6], record[4], article, record[6],
        tasks[6], iso(recent), iso(recent + 35), '', '', '', '', '', ''];
      snapshot.push(previous);
    }
  }
  return { snapshot, history };
}
