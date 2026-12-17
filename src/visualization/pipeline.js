import { group, quantile, summary, review, bottlenecks, bands } from '../analytics/snapshot.js';
import { el, div, title, panel, txt, button, link, table, stat, fmt, pct, bars, matrix, boxPlots, ageRing, empty, icon } from './ui.js';

const taskAges = [[0,8,'0–7 days'],[8,15,'8–14 days'],[15,31,'15–30 days'],[31,61,'31–60 days'],[61,91,'61–90 days'],[91,Infinity,'91+ days']];
const histogram = (rows,key,open) => {
  const dated = rows.filter(m => m[key] != null);
  return bars(taskAges.map(([a,b,name])=>[name,dated.filter(m=>m[key]>=a && m[key]<b)]),dated.length,open);
};

export function quality(result,open) {
  const { audit: a, items, excluded } = result;
  const flags = items.filter(m => m.issues.length);
  const quality = panel('Data checks','Entire snapshot before filters',
    txt(`${fmt(a.rows)} input rows · ${a.blankId} missing IDs · ${a.duplicates} identical records · ${a.superseded} older versions · ${a.merged} concurrent task groups · ${a.conflicts} conflicts · ${a.invalid} invalid fields.`),
    div('links',link(fmt(flags.length) + ' manuscripts with flags',flags,open),
      link(excluded.length + ' exclusions',excluded,(rows,h)=>open(rows,h,'excluded'))),
    txt('Missing dates and reviewer counts remain unknown. Review conflicting rows before interpreting the results.'));
  return quality;
}

export function overview(rows, result, open, go) {
  const s = summary(rows);
  const missing = rows.filter(m=>m.age == null);
  const stats = div('stats',
    stat('Open manuscripts',fmt(rows.length),'Unique submission IDs','file','mint',rows,open),
    stat('Median age',s.median == null ? '—' : fmt(s.median) + ' mo',fmt(s.dated.length) + ' with submission dates','clock','blue',s.dated,open),
    stat('Aged 6+ months',fmt(s.aged.length),pct(s.aged.length,s.dated.length) + ' of dated manuscripts','hour','amber',s.aged,open),
    stat('Overdue items',fmt(s.delayed.length),'Revision or report overdue','alert','rose',s.delayed,open));
  const stage = el('section','panel',title('Manuscripts by stage','Current stage of each open manuscript',
    button(['Workload',icon('arrow')],()=>go('workload'),'link')),
    bars(group(rows,'stage'),rows.length,open,'stages'));
  const age = el('section','panel',title('Manuscript age','Calendar months since submission',
    button(['Aging',icon('arrow')],()=>go('aging'),'link')),ageRing(rows,open),
    div('caption',missing.length ? link(missing.length + ' missing submission dates',missing,open) : 'All submission dates available'));
  const groups = [
    ['Overdue reviewer reports',rows.filter(m=>m.reportsLate)],
    ['Past revision deadline',rows.filter(m=>m.revisionLate)],
    ['Current task open over 30 days',rows.filter(m=>m.taskDays>30)],
    ['No assigned editor',rows.filter(m=>m.editor === 'Unassigned')]
  ];
  const attention = el('section','panel',title('Needs attention','Signals can overlap across manuscripts.',
    button(['Bottlenecks',icon('arrow')],()=>go('bottlenecks'),'link')),div('attention',groups.map(([name,list])=>
      button([el('b','',list.length),el('span','',name),icon('arrow')],()=>open(list,name),'signal'))));
  return [stats,div('grid',stage,age),attention,quality(result,open)];
}

export function aging(rows, open) {
  const revision = rows.filter(m=>m.revision);
  const due = [['Overdue', revision.filter(m=>m.revisionLate)],['Due today or later',revision.filter(m=>m.due != null && !m.revisionLate)],
    ['No deadline',revision.filter(m=>m.due == null)]];
  return [div('grid',panel('Manuscript age','Dated submissions only',ageRing(rows,open)),
    panel('Time in current task','Oldest known start among concurrent tasks',histogram(rows,'taskDays',open))),
    panel('Age by current stage','Cell counts are unique manuscript IDs.',matrix(rows,'stage','band',open)),
    panel('Task age by current stage','Days since task start. The whiskers show the full range.',boxPlots(rows,'stage',open)),
    panel('Revision deadlines','Manuscripts currently with authors',bars(due,revision.length,open))];
}

export function workload(rows,open) {
  return [panel('Editor workload by stage','Select a cell to inspect its manuscripts.',matrix(rows,'editor','stage',open)),
    panel('Age of open manuscripts by editor','Counts reflect the current queue.',matrix(rows,'editor','band',open)),
    div('grid equal',panel('Open tasks','A manuscript can appear under several tasks.',bars(group(rows,'task'),rows.length,open)),
      panel('Recommendation approvers','Includes records without an approver.',bars(group(rows,'approver'),rows.length,open)))];
}

export function peerReview(rows,open) {
  const s = review(rows);
  const invalid = rows.filter(m=>m.reviewIssue);
  const list = s.invited;
  const stats = div('stats',
    stat('Invitations',fmt(s.invites),fmt(list.length) + ' manuscripts invited','file','mint',list,open),
    stat('Accepted invitations',fmt(s.accepted),pct(s.accepted,s.invites) + ' of invitations','accept','mint',list.filter(m=>m.accepted),open),
    stat('Declined invitations',fmt(s.declined),fmt(s.pending) + ' without response','reject','amber',list.filter(m=>m.declined),open),
    stat('Reports received',fmt(s.reports),pct(s.reports,s.accepted) + ' of acceptances','review','blue',list.filter(m=>m.reports),open));
  const progress = [['1+ invitation',list],['1+ accepted',list.filter(m=>m.accepted)],['2+ accepted',list.filter(m=>m.accepted>=2)],
    ['1+ report',list.filter(m=>m.reports)],['2+ reports',list.filter(m=>m.reports>=2)]];
  const waiting = list.filter(m=>m.inReview && m.accepted < 2);
  const types = group(list,'article').map(([name,items])=>{
    const r = review(items);
    return [link(name,items,open),items.length,r.invites,r.accepted,r.declined,r.pending,r.reports,pct(r.accepted,r.invites)];
  });
  const reporting = group(list.filter(m=>m.accepted),'stage').map(([name,items])=>[name,...[0,1,2,3].map(i=>{
    const selected = items.filter(m=>Math.min(3,m.reports) === i);
    return link(selected.length,selected,open,name + ' · reports ' + i + (i === 3 ? '+' : ''));
  })]);
  return [stats,div('notice','Latest version only. ',link(invalid.length + ' incomplete or inconsistent manuscripts',invalid,open),
    ' excluded from all pooled reviewer metrics. Select a count to see contributing manuscripts.'),
    div('grid equal',panel('Review progress','Share of manuscripts with invitations',bars(progress,list.length,open)),
      panel('Days since latest invitation','In review with fewer than two acceptances and a known invitation date',histogram(waiting,'inviteDays',open))),
    panel('Reviewer responses by article type','Acceptance is pooled across invitations.',table(['Type','Manuscripts','Invited','Accepted','Declined','No response','Reports','Acceptance'],types)),
    panel('Reports received by stage','Manuscripts with at least one accepting reviewer.',table(['Stage','0','1','2','3+'],reporting))];
}

export function signals(rows,open) {
  const s = summary(rows);
  const data = bottlenecks(rows).map(b=>[
    link(b.stage,b.list,open),b.list.length,fmt(quantile(b.list.map(m=>m.age))),pct(b.aged.length,b.dated.length),
    fmt(b.taskMedian),b.taskN,link(b.delayed.length,b.delayed,open,b.stage + ' · overdue'),
    b.signals.length ? el('span','warning',b.signals.join(' · ')) : '—'
  ]);
  return panel('Potential bottlenecks','Current workload and task ages can suggest where to investigate.',
    table(['Stage','N','Age (mo), median','Aged 6+ mo','Task days, median','Task dates','Overdue','Signals'],data),
    txt(`Selection medians and shares · ${fmt(s.taskMedian)} task days · ${pct(s.aged.length,s.dated.length)} aged at least six months.`),
    txt('A stage with at least five manuscripts is flagged at 1.5× the overall median task age or 1.5× the overall older share with at least three older manuscripts. Each calculation uses known dates. These are screening rules, not measures of historical stage duration or causal effects.'));
}
