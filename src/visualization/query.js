import { iso } from '../data/dates.js';
import { group, bands } from '../analytics/snapshot.js';
import { parseQuery, filterRows, dimensions, numbers } from '../query/rules.js';
import { button, el, input, select, div, panel, txt, link, bars, matrix, boxPlots, empty } from './ui.js';
import { signals, peerReview } from './pipeline.js';

const segmentColors = ['#08766e','#499f9a','#a3d3c1','#c69742','#cb714a','#99495f','#62608a','#4676a2'];

function stacked(rows, field, split, open) {
  const levels = split === 'band' ? [...bands, 'Unknown'] : group(rows, split).map(([v]) => v);
  if (split === 'task' || levels.length > segmentColors.length)
    return empty('Choose a mutually exclusive split with at most eight categories.');
  const groups = group(rows,field);
  const max = Math.max(...groups.map(([,l])=>l.length));
  const legend = div('stack-legend',levels.map((name,i)=>{
    const mark = el('i','swatch');
    mark.style.backgroundColor = segmentColors[i];
    return div('inline',mark,name);
  }));
  const charts = groups.map(([name,list])=>{
    const track = div('stack-track');
    track.style.width = (100 * list.length / max) + '%';
    for (const [value,subset] of group(list,split)) {
      const b = button('',()=>open(subset,name + ' · ' + value),'segment');
      b.title = name + ' · ' + value + ' · ' + subset.length;
      b.setAttribute('aria-label',b.title);
      b.style.backgroundColor = segmentColors[levels.indexOf(value)];
      b.style.width = 100 * subset.length / list.length + '%';
      track.append(b);
    }
    return div('stack-line',link(name,list,open),track,el('b','',list.length));
  });
  return panel('Manuscripts by ' + dimensions[field].toLowerCase(),'Bar length shows group size. Select a segment for records.',legend,...charts);
}

const examples = ['Age >= 6 by stage','Overdue reports by editor','Heatmap of editors by age',
  'Reports < 2 and invitations > 0 by article type','Task duration by stage box plot','Missing age'];

export function queryView(rows, open, state, render) {
  const field = input('search','Analytical query',state.text);
  field.maxLength = 400;
  field.placeholder = 'Try “Show me papers older than 7 months”';
  const message = div('error');
  message.setAttribute('role','alert');
  function execute(q) {
    try {
      const spec = parseQuery(q,rows);
      state.spec = spec;
      state.text = q;
      render();
    } catch (err) {
      message.textContent = err.message + ' The results below still reflect the last successful query.';
      field.focus();
    }
  }
  field.onkeydown = e => { if (e.key === 'Enter') execute(field.value); };
  const choices = [['','None'],...Object.entries(dimensions)];
  const spec = state.spec;
  const builder = div('filters',el('label','inline','Group',select('Group',choices,spec.group,k=>{spec.group=k;render();})),
    el('label','inline','Split',select('Split',choices,spec.split,k=>{spec.split=k;render();})),
    select('View',[['counts','Counts or heatmap'],['stacked','Stacked bars'],['age','Age histogram'],['duration','Task histogram'],['task distribution','Task distribution'],['bottlenecks','Bottlenecks'],['review activity','Review activity']],
      spec.view,k=>{spec.view=k;render();}),button('Clear',()=>execute('all'),'link'));
  const docs = el('details','',el('summary','','Supported rules'),
    txt('Use all or join conditions with “and”. End with “by stage” or “by editor and age band”.'),
    txt('Compare age in months, task days, days since invite, invitations, reviewers accepted, reports, declined or submitted using <, <=, =, >= or >. Use YYYY-MM-DD for dates.'),
    txt('Match a category exactly, for example “stage = Awaiting reports”. Flags include unassigned, in review, in revision, overdue revisions, overdue reports, outstanding reports, conflicts and missing age.'));
  const controls = panel('Query the snapshot','Rules run locally on the current selection. Only recognized conditions are applied.',
    div('queryline',field,button('Run query',()=>execute(field.value),'btn primary','search')),message,
    div('examples',examples.map(q=>button(q,()=>execute(q),'chip'))),docs,builder);
  const list = filterRows(rows,spec);
  const conditions = [...spec.tests.map(t=>t.flag || [numbers[t.key],t.op,t.key === 'submitted' ? iso(t.value) : t.value].join(' ')),
    ...Object.entries(spec.sets).map(([k,v])=>dimensions[k] + ' = ' + v.join(' or '))];
  const info = div('notice',link(list.length + ' of ' + rows.length + ' manuscripts',list,open),' · ',
    conditions.join(' and ') || 'All selected records',spec.group === 'task' || spec.split === 'task' ? ' · Concurrent tasks can overlap.' : '');
  let output;
  if (!list.length) output = empty();
  else if (spec.view === 'stacked') output = stacked(list,spec.group || 'stage',spec.split || 'band',open);
  else if (spec.view === 'age' || spec.view === 'duration') {
    const age = spec.view === 'age';
    const valid = list.filter(m => (age ? m.age : m.taskDays) != null);
    const groups = age ? bands.map(name=>[name,valid.filter(m=>m.band === name)]) :
      [[0,8],[8,15],[15,31],[31,61],[61,91],[91,Infinity]].map(([a,b])=>[
        a + (Number.isFinite(b) ? '–' + (b-1) : '+') + ' days',valid.filter(m=>m.taskDays >= a && m.taskDays < b)]);
    output = panel(age ? 'Manuscript age' : 'Current task age','Dated records only',bars(groups,valid.length,open));
  }
  else if (spec.view === 'bottlenecks') output = signals(list,open);
  else if (spec.view === 'review activity') output = peerReview(list,open);
  else if (spec.view === 'task distribution') output = panel('Task age distribution','Days · full range and quartiles',boxPlots(list,spec.group || 'stage',open));
  else if (spec.group && spec.split) output = panel(dimensions[spec.group] + ' by ' + dimensions[spec.split].toLowerCase(),
    'Select a cell to inspect the subset.',matrix(list,spec.group,spec.split,open));
  else {
    const key = spec.group || spec.split || 'stage';
    output = panel('Manuscripts by ' + dimensions[key].toLowerCase(),'Share of query matches',bars(group(list,key),list.length,open));
  }
  return [controls,info,output].flat();
}
