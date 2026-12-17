import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { parseCSV, toCSV } from '../src/data/csv.js';
import { date, iso, ageMonths, addMonths } from '../src/data/dates.js';
import { simulate, AS_OF } from '../src/data/demo.js';
import { ingest } from '../src/data/schema.js';
import { snapshot, review, summary, quantile, group, bottlenecks, band } from '../src/analytics/snapshot.js';
import { cohort, aalenJohansen, atDay } from '../src/analytics/history.js';
import { filterRows, parseQuery } from '../src/query/rules.js';

const cutoff = date(AS_OF);
const snap = csv => snapshot(ingest(parseCSV(csv)), cutoff);
const head = 'id,revision,submitted,assigned,editor,outcome,decision_date,desk_rejected,desk_date\n';
const events = (csv, options) => cohort(ingest(parseCSV(head + csv)), { cutoff, ...options });
const close = (x, y) => assert.ok(Math.abs(x - y) < 1e-12, x + ' vs ' + y);
const demo = simulate();
const records = snap(toCSV(demo.snapshot)).items;

test('CSV accepts BOM, CRLF, quotes and embedded lines', () => {
  assert.deepEqual(parseCSV('\uFEFFa,b\r\n"c, d","line\n""two"""\r\n,4'), [['a','b'], ['c, d','line\n"two"'], ['','4']]);
  assert.deepEqual(parseCSV(''), []);
  for (const text of ['"open', 'a"b', '"ok"x', 'a\0', 'x'.repeat(4097), ','.repeat(80)]) assert.throws(() => parseCSV(text));
});
test('spreadsheet export neutralizes active cells', () => {
  const values = ['=1+1',' +a','-9','@sum','\tcmd','"quote",comma'];
  assert.deepEqual(parseCSV(toCSV([values]))[0], values.map((v, i) => i === 5 ? v : "'" + v));
});
test('schema validates requirements, aliases, widths and ignores unmapped data', () => {
  for (const text of ['', 'id,task', 'id,submitted,submission id', 'id,submitted,outcome', 'id,submitted\na,b,c',
    'id,submitted,revision,outcome,decision_date,desk_date']) assert.throws(() => ingest(parseCSV(text)));
  const x = snap('Summary\nSubmission ID,Initial submitted date,Current version,Pipeline stage (UI label),unused\nA,2025-07-14,1,Review,secret\n,2025-01-01,,,' );
  assert.equal(x.audit.blankId, 1);
  assert.equal(x.items[0].stage, 'Review');
  assert.ok(!JSON.stringify(x).includes('secret'));
});
test('date parsing handles Excel serials, invalid dates, day arithmetic and end-of-month clamping', () => {
  assert.equal(iso(date(25569)), '1970-01-01');
  assert.equal(iso(date(59)), '1900-02-28');
  for (const bad of [60, '2025-02-29', '12/01/25', '', undefined]) assert.equal(date(bad), null);
  const d = date('2024-01-31');
  assert.equal(iso(addMonths(d, 1)), '2024-02-29');
  assert.equal(ageMonths(d, date('2024-02-29')), 1);
  close(ageMonths(d, date('2024-03-01')), 1 + 1 / 31);
  assert.equal(ageMonths(d, d - 1), null);
  assert.deepEqual([0,3,6,7,9,12,null].map(band), ['Under 3 mo','3–6 mo','6–7 mo','7–9 mo','9–12 mo','12+ mo','Unknown']);
});
test('deduplication separates exact repeats, superseded versions and concurrent tasks', () => {
  const x = snap('id,submitted,version,task,task_start\nA,2025-01-01,1.9,a,2025-02-01\nA,2025-01-01,1.10,b,2025-12-05\nA,2025-01-01,1.10,c,2025-12-01\nA,2025-01-01,1.10,c,2025-12-01');
  assert.equal(x.items.length, 1);
  assert.deepEqual(x.items[0].tasks, ['b','c']);
  assert.equal(x.items[0].taskDays, 30);
  assert.deepEqual([x.audit.duplicates,x.audit.superseded,x.audit.merged], [1,1,1]);
  assert.equal(group(x.items, 'task').length, 2);
});
test('conflicts retain recent activity and flag uncertainty, ambiguous versions are excluded', () => {
  const x = snap('id,submitted,version,stage,task,task_start\nA,2025-01-01,1,One,t,2025-03-04\nA,2025-01-01,1,Two,u,2025-11-11\nB,,1,,,\nB,,,,,');
  assert.equal(x.audit.conflicts, 1);
  assert.equal(x.items[0].stage, 'Two');
  assert.equal(x.excluded[0].reason, 'Ambiguous version');
});
test('missing and future dates do not become zero ages or negative intervals', () => {
  const x = snap('id,submitted,task,task_start\na,2026-01-01,,\nb,bad,t,2026-01-02\nc,2025-06-01,t,2025-05-01');
  assert.equal(x.items.length, 2);
  assert.equal(x.excluded.length, 1);
  assert.equal(summary(x.items).dated.length, 1);
  assert.equal(summary(x.items).taskN, 0);
  assert.equal(x.audit.invalid, 1);
  assert.equal(quantile([null,0,2,4,6], 0.25), 1.5);
});
test('pooled counts include only complete feasible tuples and retain genuine zeros', () => {
  const x = snap('id,submitted,invitations,reviewers_accepted,declined,reports\na,,5,2,1,1\nb,,2,2,2,1\nc,,4,3,0,\nd,,0,0,0,0\ne,,3,1,2,0\nf,,1,0,0,2');
  const r = review(x.items);
  assert.deepEqual([r.complete.length,r.invited.length,r.invites,r.accepted,r.declined,r.reports,r.pending],[3,2,8,3,3,1,2]);
});
test('bottleneck rules use the selected baseline, appropriate date denominators and minimum stage size', () => {
  const rows = Array.from({ length: 20 }, (_, i) => ({ stage: i < 5 ? 'A' : 'B', taskDays: i < 5 ? 80 : 10, age: i < 5 ? 7 : 1 }));
  assert.deepEqual(bottlenecks(rows)[0].signals,['Long tasks','Older backlog']);
  assert.deepEqual(bottlenecks(rows.slice(1))[0].signals,[]);
});
test('filters combine OR within sets and AND between fields, with explicit nulls and boundaries', () => {
  const rows = [{ age: null, tasks: ['x'] },{ age: 3, tasks: ['z','y'] },{ age: 6, tasks: ['x'] }];
  const tests = [{key:'age',op:'>=',value:3},{key:'age',op:'<',value:6}];
  assert.deepEqual(filterRows(rows, { sets: {task:['x','y']}, tests }), [rows[1]]);
  assert.equal(filterRows(rows,{tests:[tests[1]]}).length,1);
});
test('local queries interpret conditions and fail closed on unsupported requests', () => {
  const q = parseQuery('Group manuscripts older than 7 months by pipeline stage',records);
  assert.equal(q.group,'stage');
  assert.deepEqual(filterRows(records,q), records.filter(m => m.age >= 7));
  assert.equal(parseQuery('Heatmap of editors by age', records).split,'band');
  assert.equal(parseQuery('Show manuscripts that have received fewer than two reviewer reports', records).tests[0].value,2);
  const spec = parseQuery('stage = Awaiting reports and reports < 2 by editor', records);
  assert.deepEqual(filterRows(records,spec), records.filter(m => m.stage === 'Awaiting reports' && m.reports != null && m.reports < 2));
  for (const q of ['historical stage durations', 'age > 1 and nonsense', 'submitted before 2025-02-29', 'all by journal']) assert.throws(() => parseQuery(q,records));
});
test('version history collapses duplicates, orders revisions and tracks editor changes', () => {
  const x = events('A,2,2025-01-01,,B,Accepted,2025-03-02,No,\nA,1,2025-01-01,2025-01-11,A,Sent to revision,2025-02-01,No,\nA,2,2025-01-01,,B,Accepted,2025-03-02,No,');
  assert.deepEqual(x.items.map(m => [m.t,m.e,m.editor,m.changed,m.versions]), [[60,1,'B',true,2]]);
  assert.equal(x.audit.duplicates,1);
});
test('cutoff includes same-day events, censors later events and retains open interim outcomes', () => {
  const x = events('A,1,2025-12-31,,,Accepted,2025-12-31,,\nB,1,2025-12-01,,,Rejected,2026-01-01,,\nC,1,2025-01-01,,,Sent to revision,2025-10-01,,\nD,1,2025-01-01,,,Whoops,,,\nE,1,2026-02-01,,,Open,,,');
  assert.deepEqual(x.items.map(m => [m.e,m.t]), [[1,0],[0,30],[0,364],[0,364]]);
  assert.equal(x.excluded.length,1);
});
test('desk rejection uses earliest date and assignment-origin exclusion is optional', () => {
  const csv = 'A,1,2025-01-01,2025-01-02,A,,,Y,2025-01-02\nA,2,2025-01-01,,A,,,Y,2025-01-03\nB,1,2025-01-01,,,Cancel Reject,2025-01-30,N,';
  assert.deepEqual(events(csv).items.map(m => [m.e,m.t,m.desk]),[[2,1,true],[2,29,false]]);
  assert.equal(events(csv,{origin:'assigned'}).excluded.length,2);
  assert.equal(events(csv,{origin:'assigned',excludeAtAssignment:false}).items[0].t,0);
});
test('invalid decisions, missing dates, negative time and inconsistent revisions are audited', () => {
  const x = events('A,1,2025-01-01,,,Accepted,,,\nB,1,2025-01-01,,,Accepted,2024-01-01,,\nC,1,2025-01-01,,,Unknown,,,\nD,1,2025-01-01,,,Accepted,2025-04-01,Y,2025-02-01\nE,1,2025-01-01,,,Open,,,\nE,1,2025-01-01,,,Accepted,2025-02-01,,\nF,1,,2025-01-01,,Accepted,2025-02-01,,');
  assert.equal(x.items.length,0);
  assert.equal(x.excluded.length,6);
  assert.equal(x.excluded[0].reason,'Missing decision date');
});
test('a non-desk decision cannot precede its editor assignment', () => {
  const x = events('A,1,2025-01-01,2025-01-15,,Accepted,2025-01-10,,');
  assert.equal(x.excluded[0].reason,'Non-desk decision before assignment');
  assert.equal(x.items.length,0);
});
test('known competing risks with tied censoring, pre-event censoring and a later event', () => {
  const steps = aalenJohansen([{t:2,e:1},{t:0,e:0},{t:2,e:0},{t:3,e:1},{t:2,e:2},{t:4,e:0}]);
  assert.deepEqual(steps.map(s => [s.t,s.n,s.d1,s.d2,s.c]),[[0,6,0,0,1],[2,5,1,1,1],[3,2,1,0,0],[4,1,0,0,1]]);
  assert.deepEqual(atDay(steps,1),{n:5,f1:0,f2:0,s:1});
  close(atDay(steps,2).f1,1/5);
  close(atDay(steps,3).f1,1/5 + (3/5)/2);
  close(atDay(steps,4).f2,1/5);
  close(atDay(steps,4).s,0.3);
  assert.equal(atDay(steps,5), null);
});
test('empty, all-censored, one-cause and malformed inputs', () => {
  assert.equal(snap('id,submitted').items.length,0);
  assert.equal(summary([]).median,null);
  assert.deepEqual(aalenJohansen([]),[]);
  assert.equal(atDay([],0),null);
  assert.equal(atDay(aalenJohansen([{t:0,e:0}]),0).s,1);
  assert.equal(atDay(aalenJohansen([{t:1,e:2}]),1).f2,1);
  for (const entry of [{t:-1,e:0},{t:1,e:3},{t:NaN,e:0}]) assert.throws(() => aalenJohansen([entry]));
});
test('seeded files are byte reproducible, linked and conserve probability at every step', () => {
  for (const [kind,rows] of Object.entries(demo)) {
    assert.equal(readFileSync(new URL('../data/synthetic/' + kind + '.csv', import.meta.url),'utf8'),toCSV(rows));
    assert.deepEqual(parseCSV(toCSV(rows)),rows.map(r=>r.map(String)));
  }
  assert.notDeepEqual(simulate(1).snapshot,demo.snapshot);
  const x = cohort(ingest(parseCSV(toCSV(demo.history))),{cutoff});
  assert.equal(x.items.length,640);
  assert.deepEqual([0,1,2].map(e => x.items.filter(m=>m.e===e).length),[161,219,260]);
  assert.deepEqual(new Set(x.items.filter(m => !m.e).map(m => m.id)),new Set(records.map(m => m.id)));
  const steps = aalenJohansen(x.items);
  for (const [i,step] of steps.entries()) {
    close(step.f1 + step.f2 + step.s,1);
    if (i) assert.ok(step.f1 >= steps[i-1].f1 && step.f2 >= steps[i-1].f2 && step.n < steps[i-1].n);
  }
});
