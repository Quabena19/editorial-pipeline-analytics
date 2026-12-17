import { date } from '../data/dates.js';

export const dimensions = { stage: 'Stage', editor: 'Editor', article: 'Article type', collection: 'Collection',
  version: 'Version', task: 'Task', approver: 'Approver', band: 'Age band' };
export const numbers = { age: 'Age (months)', taskDays: 'Task days', inviteDays: 'Days since invite',
  invites: 'Invitations', accepted: 'Reviewers accepted', reports: 'Reports', declined: 'Declined', submitted: 'Submitted' };
const ops = { '>': (a,b) => a > b, '>=': (a,b) => a >= b, '<': (a,b) => a < b, '<=': (a,b) => a <= b, '=': (a,b) => a === b };
const flags = {
  'overdue revisions': m => m.revisionLate, 'overdue reports': m => m.reportsLate,
  'awaiting reports': m => m.awaiting, 'in review': m => m.inReview, 'in revision': m => m.revision,
  conflicts: m => m.conflict, 'outstanding reports': m => m.reports != null && m.accepted > m.reports,
  'missing age': m => m.age == null, unassigned: m => m.editor === 'Unassigned'
};

export function filterRows(rows, spec = {}) {
  const { sets = {}, tests = [] } = spec;
  return rows.filter(m => Object.entries(sets).every(([key, values]) => {
    const actual = key === 'task' ? (m.tasks.length ? m.tasks : ['No task']) : [m[key]];
    return !values.length || actual.some(v => values.includes(v));
  }) && tests.every(({ key, op, value, flag }) => flag ? flags[flag](m) :
    m[key] != null && ops[op](m[key], value)));
}

const normalize = s => s.trim().toLowerCase().replace(/\s+/g, ' ');
const dimension = name => {
  const label = name.replace(/^pipeline /, '').replace(/^editors$/, 'editor').replace(/^age$/, 'age band');
  const entry = Object.entries(dimensions).find(([k, v]) => v.toLowerCase() === label || label === k);
  if (!entry) throw Error('Unknown grouping. Try stage, editor, article type or age band.');
  return entry[0];
};
const named = new Map([
  ['which editors have the most outstanding manuscripts', 'all by editor'],
  ['where are the major editorial bottlenecks', 'bottlenecks'],
  ['which manuscripts have remained in their current task for more than 30 days', 'task days > 30'],
  ['heatmap of editors by age', 'all by editor and age band'],
  ['task duration by stage box plot', 'task distribution by stage']
]);

// A deliberately bounded grammar. Every condition must parse or the entire request fails.
export function parseQuery(input, rows) {
  let text = normalize(input).replace(/\?$/, '');
  text = named.get(text) ?? text;
  if (text.length > 400 || !text) throw Error('Enter a question of 1–400 characters.');
  const result = { tests: [], sets: {}, group: '', split: '', view: 'counts' };
  const parts = text.split(' by ');
  if (parts.length > 2) throw Error('Use one grouping clause.');
  if (parts.length === 2) {
    const names = parts[1].split(' and ').map(dimension);
    if (names.length > 2) throw Error('Choose up to two grouping fields.');
    [result.group, result.split = ''] = names;
  }
  let where = parts[0].replace(/^(show( me)? |group |count |list )?((papers|manuscripts)( that have received| with)? ?)?/, '').trim();
  if (!where && !parts[0].includes('manuscripts') && !parts[0].includes('papers')) throw Error('Enter a condition or use all.');
  if (['bottlenecks', 'review activity', 'task distribution'].includes(where)) {
    result.view = where;
    return result;
  }
  if (!where || where === 'all') return result;
  for (let clause of where.split(' and ')) {
    if (Object.hasOwn(flags, clause)) { result.tests.push({ flag: clause }); continue; }
    const category = /^(stage|editor|article type|collection|version|task|approver|age band)\s*=\s*(.+)$/.exec(clause);
    if (category) {
      const key = dimension(category[1]);
      const values = rows.flatMap(m => key === 'task' ? m.tasks : [m[key]]);
      const match = [...new Set(values.filter(v => normalize(v) === category[2]))];
      if (!match.length || result.sets[key]) throw Error('Unknown or repeated category. Check the current selection.');
      result.sets[key] = match;
      continue;
    }
    clause = clause.replace(/\btwo\b/g, '2').replace(/\bone\b/g, '1')
      .replace(/^(older than|at least) ([\d.]+) months?$/, 'age >= $2')
      .replace(/^under ([\d.]+) months?$/, 'age < $1')
      .replace(/^(fewer than|less than) (\d+) (reviewer )?(reports|invitations)$/, '$4 < $2')
      .replace(/^more than (\d+) days? in (the )?(current )?task$/, 'task days > $1')
      .replace(/^submitted before /, 'submitted < ').replace(/^submitted since /, 'submitted >= ');
    const m = /^(age|task days|days since invite|invitations|reviewers accepted|reports|declined|submitted)\s*(>=|<=|=|>|<)\s*(\d+(?:\.\d+)?|\d{4}-\d{2}-\d{2})$/.exec(clause);
    if (!m) throw Error('Unrecognized condition. Try an example or use the fields below. Historical stage durations cannot be derived.');
    const key = Object.keys(numbers).find(k => numbers[k].toLowerCase().replace(' (months)', '') === m[1]);
    const value = key === 'submitted' ? date(m[3]) : Number(m[3]);
    if (!Number.isFinite(value)) throw Error('Use a valid number or YYYY-MM-DD date.');
    result.tests.push({ key, op: m[2], value });
  }
  return result;
}
