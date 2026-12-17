import { simulate, AS_OF } from './data/demo.js';
import { ingest } from './data/schema.js';
import { importFile } from './data/import.js';
import { date, iso } from './data/dates.js';
import { snapshot, group } from './analytics/snapshot.js';
import { cohort } from './analytics/history.js';
import { filterRows, parseQuery, dimensions, numbers } from './query/rules.js';
import { $, el, div, button, select, input, txt, dialog, recordBrowser, fmt, dayText, icon, empty } from './visualization/ui.js';
import { overview, aging, workload, peerReview, signals, quality } from './visualization/pipeline.js';
import { historyView, historyFilters } from './visualization/history.js';
import { queryView } from './visualization/query.js';

const pages = {
  overview:['Overview','Pipeline overview','overview'], aging:['Aging','Manuscript aging','clock'],
  workload:['Workload','Editorial workload','people'], review:['Peer review','Peer review performance','review'],
  bottlenecks:['Bottlenecks','Editorial bottlenecks','alert'], history:['Decision times','Time to decision','trend'],
  query:['Custom queries','Custom queries','search']
};

let page, stores, demo, filters, historyOptions, query, current;
function reset() {
  filters = { sets:{}, tests:[] };
  query = { text:'', spec:parseQuery('all',[]) };
  historyOptions = { origin:'submitted', exclude:true, reject:true, editor:'', article:'', volume:'' };
}

function startDemo() {
  const simulated = simulate();
  demo = true;
  stores = Object.fromEntries(Object.entries(simulated).map(([key,table])=>[key,{ model:ingest(table),cutoff:date(AS_OF) }]));
  reset();
  go('overview');
}

function go(key) {
  page = key;
  render();
  window.scrollTo(0,0);
}

function importDialog() {
  const file = input('file','CSV or XLSX file');
  file.accept = '.csv,.xlsx';
  const cutoff = input('date','Data as of');
  cutoff.required = true;
  const synthetic = input('checkbox','These are synthetic data');
  const status = div('error');
  status.setAttribute('role','alert');
  const apply = button('Load data',async()=>{
    const when = date(cutoff.value);
    if (!file.files.length || when == null) {
      status.textContent = 'Choose a file and an explicit observation date.';
      return;
    }
    apply.disabled = true;
    status.textContent = 'Reading file locally…';
    try {
      const model = await importFile(file.files[0]);
      if (!modal.open || !modal.contains(apply)) return;
      const label = synthetic.checked || (model.groups.every(rows => /^SIM-\d{4}$/.test(rows[0].id)) &&
        JSON.stringify(model.groups) === JSON.stringify(ingest(simulate()[model.kind]).groups));
      if (demo) stores = {};
      stores[model.kind] = {model, cutoff:when, synthetic:label};
      demo = false;
      reset();
      modal.close();
      go(model.kind === 'history' ? 'history' : 'overview');
    } catch (err) {
      status.textContent = err instanceof RangeError ? 'Invalid file structure. Try a UTF-8 CSV.' : err.message;
      apply.disabled = false;
    }
  },'btn primary','upload');
  const modal = dialog('Import local data',
    txt('Choose a snapshot or revision history. Import one table at a time. The headers determine which analysis opens.'),
    el('label','field','CSV or Excel (.xlsx) · up to 5 MiB',file),
    el('label','field','Data as of',cutoff),txt('Use the snapshot date or the last day of complete decision follow-up.'),
    el('label','check',synthetic,'These are synthetic data'),
    div('notice',icon('lock'),'Files stay in browser memory. Use only approved, minimized extracts. The first import clears both demo tables. A later import replaces the matching table.'),
    status,div('actions',button('Cancel',()=>modal.close()),apply));
}

function open(rows,heading,kind = current.kind) {
  recordBrowser(rows,heading,current.context,kind);
}

function changeCutoff() {
  const store = stores[current.kind];
  const cutoff = input('date','Observation date',iso(store.cutoff));
  const modal = dialog('Observation date',txt(current.kind === 'history' ?
    'Use the last day of reliable follow-up. Later decisions are censored at this cutoff.' :
    'Use the actual snapshot date. Changing it recalculates ages and flags only. It cannot recreate earlier queues.'),
    el('label','field','Date',cutoff),button('Apply date',()=>{
      if (date(cutoff.value) == null) {cutoff.focus(); return;}
      store.cutoff = date(cutoff.value);
      reset();
      modal.close();
      render();
    },'btn primary'));
}

function moreFilters(rows) {
  const sets = {}, tests = [];
  const categories = div('form-grid');
  for (const [key,name] of Object.entries(dimensions)) {
    const control = select(name,group(rows,key).map(([v])=>v).sort());
    control.multiple = true;
    control.size = 4;
    for (const option of control.options) option.selected = filters.sets[key]?.includes(option.value) || false;
    sets[key] = control;
    categories.append(el('label','field',name,control));
  }
  const ranges = div('form-grid');
  for (const key of ['age','submitted','taskDays','invites','accepted','reports']) {
    const type = key === 'submitted' ? 'date' : 'number';
    const pair = div('range');
    for (const op of ['>=',key === 'age' ? '<' : '<=']) {
      const value = filters.tests.find(t => t.key === key && t.op === op)?.value;
      const control = input(type,numbers[key] + ' ' + op,type === 'date' ? iso(value) : value ?? '');
      if (type === 'number') {control.min = 0; control.step = key === 'age' ? 'any' : '1';}
      control.placeholder = op === '>=' ? 'Min' : op === '<' ? 'Under' : 'Max';
      pair.append(control);
      tests.push({key,op,control});
    }
    ranges.append(div('field',numbers[key],pair));
  }
  const modal = dialog('Snapshot filters',txt('Select any number of values within each field. Leave fields blank for all. The upper age bound is exclusive.'),
    categories,ranges,div('actions',button('Clear filters',()=>{filters = {sets:{},tests:[]};modal.close();render();}),
      button('Apply filters',()=>{
        if (tests.some(t=>!t.control.reportValidity())) return;
        filters.sets = Object.fromEntries(Object.entries(sets).map(([k,c])=>[k,[...c.selectedOptions].map(o=>o.value)]));
        filters.tests = tests.filter(t=>t.control.value).map(({key,op,control})=>({
          key, op, value:key === 'submitted' ? date(control.value) : Number(control.value)
        }));
        modal.close();render();
      },'btn primary')));
  modal.className = 'medium';
}

function snapshotFilters(rows, filtered) {
  const controls = div('filters',div('filter-label',icon('filter'),'Filters'));
  for (const [key,name] of [['stage','stages'],['editor','editors'],['article','article types']]) {
    const choices = group(rows,key).map(([v])=>v);
    if (key !== 'stage') choices.sort();
    const selected = filters.sets[key] || [];
    const options = [['','All ' + name], ...choices];
    if (selected.length > 1) options.push(['',selected.length + ' ' + name]);
    const control = select(dimensions[key],options,selected[0],value=>{
      filters.sets[key] = value ? [value] : [];
      render();
    });
    if (selected.length > 1) control.selectedIndex = options.length - 1;
    controls.append(control);
  }
  const count = filters.tests.length + Object.values(filters.sets).filter(a=>a.length).length;
  controls.append(button('More filters' + (count ? ' (' + count + ')' : ''),()=>moreFilters(rows),'btn small'));
  if (count) controls.append(button('Reset',()=>{filters = {sets:{},tests:[]};render();},'link'));
  controls.append(el('span','total',fmt(filtered.length) + ' of ' + fmt(rows.length) + ' manuscripts'));
  return controls;
}

function render() {
  const isHistory = page === 'history';
  const kind = isHistory ? 'history' : 'snapshot';
  const store = stores[kind];
  const synthetic = demo || store?.synthetic;
  const text = demo ? 'Synthetic demo' : synthetic ? 'Synthetic import' : 'Local data';
  const context = text + ' · ' + kind + ' · ' + iso(store.cutoff) + (isHistory ? ' · origin ' + historyOptions.origin : '');
  current = {kind,context};
  $('tools').replaceChildren(el('span','source' + (synthetic ? '' : ' local'),el('i',''),text));
  if (!demo) $('tools').append(button('Reset demo',startDemo,'btn small','back'));
  $('tools').append(button('Import data',importDialog,'btn','upload'));
  $('nav').replaceChildren(...Object.entries(pages).map(([key,[name,,symbol]])=>{
    const b = button(name,()=>go(key),'tab',symbol);
    if (page === key) b.setAttribute('aria-current','page');
    if (!stores[key === 'history' ? 'history' : 'snapshot']) {
      b.disabled = true;
      b.title = 'Import the matching dataset to enable this analysis';
    }
    return b;
  }));
  const [ , heading ] = pages[page];
  const dateLabel = (isHistory ? 'Follow-up through ' : 'As of ') + dayText(store.cutoff);
  const dateControl = button(dateLabel,changeCutoff,'date');
  dateControl.title = 'Change observation date';
  let controls, rows, content;
  if (isHistory) {
    const opt = historyOptions;
    const result = cohort(store.model,{ cutoff:store.cutoff, origin:opt.origin, excludeAtAssignment:opt.exclude });
    ({controls,rows} = historyFilters(result,opt,render));
    content = historyView(result,rows,opt,render,open);
  } else {
    const result = snapshot(store.model,store.cutoff);
    rows = filterRows(result.items,filters);
    controls = snapshotFilters(result.items,rows);
    const views = {
      overview:()=>overview(rows,result,open,go), aging:()=>aging(rows,open), workload:()=>workload(rows,open),
      review:()=>peerReview(rows,open), bottlenecks:()=>[signals(rows,open)], query:()=>queryView(rows,open,query,render)
    };
    content = rows.length ? views[page]() : [empty(),quality(result,open)];
  }
  const shown = page === 'query' ? filterRows(rows,query.spec) : rows;
  const intro = div('intro',div('',div('kicker',isHistory ? 'Longitudinal analysis' : 'Current snapshot'),el('h1','',heading)),
    div('actions',dateControl,button('View records',()=>open(shown,heading),'btn primary','table')));
  const warning = !demo && !stores[isHistory ? 'snapshot' : 'history'] ?
    div('notice','Only the ' + kind + ' is loaded. Import the ' + (isHistory ? 'snapshot' : 'revision history') + ' to enable the other views.') : null;
  $('main').replaceChildren(...[intro,warning,controls,...content].filter(Boolean));
  $('foot').replaceChildren(div('inline',icon('lock'),'Local processing only'),
    el('span','',synthetic ? 'All displayed data and results are synthetic.' : 'Local import · Results describe the supplied data.'));
}

startDemo();
