import { date } from './dates.js';

const aliases = {
  id: ['Submission ID', 'Manuscript ID'], submitted: ['Initial submitted date', 'Initial submission date', 'Submission date'],
  version: ['Current version'], stage: ['Pipeline stage (UI label)', 'Stage label'], stageKey: ['Pipeline stage'],
  editor: ['Assigned editor name', 'Assigned editor', 'Handling editor'], article: ['Article type', 'Manuscript type'],
  collection: ['Collection title'], approver: ['Recommendation approver name', 'Recommendation approver'],
  task: ['Open task', 'Current task'], taskStart: ['Task start date', 'Task started'],
  due: ['Revision due', 'Author revision deadline date', 'Revision deadline', 'Author revision deadline'],
  lastInvite: ['Latest reviewer invited date'], invites: ['Invitations', 'Reviewer invitations', 'Reviewer invitations (for latest version)'],
  accepted: ['Reviewers accepted', 'Count of reviewers accepted'], declined: ['Count of reviewers declined', 'Reviewers declined'],
  reports: ['Reviewer reports', 'Reviewer reports (for latest version)'],
  revision: [], assigned: ['Editor assigned on date', 'Editor assigned date'], outcome: ['OTR outcome'],
  decision: ['Decision date', 'OTR outcome date'], desk: ['Desk rejected', 'Desk rejected (Y/N)'], deskDate: ['Desk rejection date']
};
const norm = s => String(s ?? '').toLowerCase().replace(/[^a-z0-9]/g, '');
const fields = new Map(Object.entries(aliases).flatMap(([k, names]) => [k, ...names].map(n => [norm(n), k])));
const clean = v => String(v ?? '').trim();
const dates = new Set(['submitted', 'assigned', 'taskStart', 'due', 'lastInvite', 'decision', 'deskDate']);
const counts = new Set(['invites', 'accepted', 'declined', 'reports']);
const eventFields = new Set(['revision', 'outcome', 'decision', 'desk', 'deskDate', 'assigned']);
const common = new Set(['id', 'editor', 'article', 'submitted']);

export function schema(table) {
  const index = table.slice(0, 15).findIndex(row => row.some(v => fields.get(norm(v)) === 'id'));
  if (index < 0) throw Error('Expected an ID header within the first 15 rows.');
  const columns = Array.from(table[index], v => fields.get(norm(v)));
  const kind = columns.some(k => ['outcome', 'decision', 'desk', 'deskDate'].includes(k)) ? 'history' : 'snapshot';
  if (kind === 'snapshot' && columns.includes('revision') && !columns.includes('version')) {
    if (!columns.includes('stage') && !columns.includes('stageKey')) throw Error('Ambiguous revision table. Include outcome and decision_date for history.');
    columns[columns.indexOf('revision')] = 'version';
  }
  const required = kind === 'history' ? ['id', 'submitted', 'revision', 'outcome', 'decision'] : ['id', 'submitted'];
  if (kind === 'history' && columns.includes('desk') !== columns.includes('deskDate'))
    throw Error('Include both desk_rejected and desk_date.');
  for (const key of required) if (!columns.includes(key)) throw Error('Required field missing — ' + (key === 'decision' ? 'decision_date' : key));
  const mapped = columns.filter(Boolean);
  if (new Set(mapped).size < mapped.length) throw Error('Two columns map to the same field. Keep only one.');
  return { index, kind, columns };
}

export function ingest(table) {
  const { index, kind, columns } = schema(table);
  const groups = new Map();
  const audit = { rows: 0, blankId: 0, invalid: 0, duplicates: 0, extraColumns: 0 };
  const keys = Object.keys(aliases).filter(k => common.has(k) || eventFields.has(k) === (kind === 'history'));
  const mapped = keys.map(k => [k, columns.indexOf(k)]);
  audit.extraColumns = columns.filter(k => !keys.includes(k)).length;
  for (const cells of table.slice(index + 1)) {
    if (!cells.some(v => clean(v))) continue;
    if (cells.slice(columns.length).some(v => clean(v))) throw Error('A row extends beyond the header. Check commas and quotes.');
    audit.rows++;
    const row = { issues: [] };
    for (const [key, col] of mapped) {
      const v = cells[col], s = clean(v);
      if (dates.has(key)) row[key] = date(v);
      else if (counts.has(key)) row[key] = /^\d+$/.test(s) && Number.isSafeInteger(+s) ? +s : null;
      else row[key] = s;
      if (s && row[key] == null) { row.issues.push('Invalid ' + key); audit.invalid++; }
    }
    if (!row.id) { audit.blankId++; continue; }
    if (!groups.has(row.id)) groups.set(row.id, new Map());
    const group = groups.get(row.id), signature = JSON.stringify(row);
    if (group.has(signature)) audit.duplicates++;
    else group.set(signature, row);
  }
  return { kind, audit, groups: [...groups.values()].map(group => [...group.values()]) };
}
