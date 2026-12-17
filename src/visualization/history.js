import { group } from '../analytics/snapshot.js';
import { aalenJohansen, atDay, horizons, lowRisk } from '../analytics/history.js';
import { el, div, title, panel, txt, link, table, input, select, stat, fmt, pct, svg, empty } from './ui.js';

const colors = { f1: '#08766e', f2: '#c36b37' };
function label(x, y, string, anchor = 'middle') {
  const t = svg('text', {x, y, 'text-anchor':anchor, fill:'#586a76','font-size':13});
  t.textContent = string;
  return t;
}

function curves(steps, showReject) {
  if (!steps.length) return empty();
  const wrap = div('curves');
  const chart = svg('svg', { viewBox:'0 0 740 316', role:'img', 'aria-label':'Step curves of cumulative incidence by follow-up day. Values are in the horizon table.' });
  const end = steps.at(-1).t;
  const interval = [1,3,7,15,30,60,90,120,180,365].find(d => d * 7 >= end) ?? Math.ceil(end / 6);
  const xmax = Math.max(interval, Math.ceil(end / interval) * interval);
  const x = d => 55 + 658 * d / xmax, y = f => 264 - 242 * f;
  for (let k = 0; k <= 5; k++) {
    chart.append(svg('path',{d:`M55 ${y(k/5)}H713`, stroke:'#dce5e7','stroke-dasharray':k ? '4 4':'0'}),
      label(42,y(k/5)+4,k*20+'%','end'));
  }
  for (let t = 0; t <= xmax; t += interval) chart.append(label(x(t),285,t));
  chart.append(label(385,310,'Days since origin'));
  for (const key of showReject ? ['f2','f1'] : ['f1']) {
    let d = 'M55 264';
    for (const point of steps) d += `H${x(point.t)}V${y(point[key])}`;
    chart.append(svg('path',{d,fill:'none',stroke:colors[key],'stroke-width':3,'stroke-linejoin':'round',
      'stroke-dasharray':key === 'f2' ? '7 3' : 'none'}));
    chart.append(svg('circle',{cx:x(end),cy:y(steps.at(-1)[key]),r:4,fill:colors[key]}));
  }
  const marker = svg('path',{d:'',stroke:'#66858b','stroke-dasharray':'4 3'});
  chart.append(marker);
  const slider = input('range','Inspect follow-up day');
  slider.min = 0;
  slider.max = end;
  const info = div('readout');
  info.setAttribute('aria-live','polite');
  function inspect(day) {
    const t = Math.max(0, Math.min(day, end)), a = atDay(steps,t);
    slider.value = t;
    marker.setAttribute('d',`M${x(t)} 12V264`);
    info.replaceChildren(el('strong','','Day ' + t),el('span','teal','Accepted ' + pct(a.f1)),
      el('span','orange','Rejected ' + pct(a.f2)),el('span','',fmt(a.n) + ' at risk' + (a.n < lowRisk ? ' · sparse' : '')));
  }
  chart.onpointermove = e => {
    const rect = chart.getBoundingClientRect();
    inspect(Math.round(((e.clientX - rect.left) / rect.width * 740 - 55) / 658 * xmax));
  };
  slider.oninput = () => inspect(+slider.value);
  inspect(Math.min(180,end));
  wrap.append(div('curve-scroll', chart),slider,info);
  return wrap;
}

export function historyView(result, rows, opt, render, open) {
  const { excluded, audit, items } = result;
  const steps = aalenJohansen(rows);
  const byCode = code => rows.filter(m => m.e === code);
  const accepted = byCode(1), rejected = byCode(2), censored = byCode(0);
  const desk = rejected.filter(m => m.desk);
  const stats = div('stats',
    stat('Eligible manuscripts',fmt(rows.length),fmt(items.length) + ' before subgroup filters','file','mint',rows,open),
    stat('Accepted',fmt(accepted.length),'Observed decisions','accept','mint',accepted,open),
    stat('Rejected',fmt(rejected.length),desk.length + ' desk rejections','reject','amber',rejected,open),
    stat('Right censored',fmt(censored.length),'Event-free at cutoff','hour','blue',censored,open));
  const toggle = input('checkbox','Show rejection curve');
  toggle.checked = opt.reject;
  toggle.onchange = () => { opt.reject = toggle.checked; render(); };
  const chart = el('section','panel',title('Cumulative incidence', 'Aalen–Johansen estimates',el('label','check',toggle,'Show rejection curve')),
    curves(steps,opt.reject));
  const hz = horizons.map(h => {
    const a = atDay(steps,h);
    if (!a) return [h,'—','—','—'];
    const risk = rows.filter(m => m.t >= h);
    return [h,link(fmt(a.n)+(a.n < lowRisk ? ' *':''),risk,open,'At risk on day ' + h),pct(a.f1),pct(a.f2)];
  });
  const estimates = panel('Follow-up estimates','Risk set immediately before each day',
    table(['Day','At risk','Accepted','Rejected'],hz),
    txt('An asterisk marks fewer than 10 at risk. A dash indicates insufficient follow-up.'),
    div('rule'),txt('Desk and other rejections compete with acceptance. Hiding a curve leaves the risk sets unchanged.'));
  const editors = group(rows,'editor');
  const editorTable = table(['Last recorded editor','N','Accepted','Rejected','Censored','Day 180 at risk','Day 180 accepted','Day 180 rejected'],
    editors.map(([name,list]) => {
      const a = atDay(aalenJohansen(list),180);
      return [link(name,list,open),list.length,...[1,2,0].map(e=>list.filter(m=>m.e===e).length),
        a ? a.n + (a.n < lowRisk ? ' *':'') : '—',pct(a?.f1),pct(a?.f2)];
    }));
  const workload = panel('Decision history by editor','Select an editor in the filters for their curve. Groups use the last recorded editor and may reflect reassignment or case mix.',editorTable);
  const reasons = group(excluded, 'reason');
  const flow = panel('Cohort accounting','Before subgroup filters · each ID contributes at most one endpoint.',
    txt(`${fmt(audit.rows)} source rows · ${audit.blankId} blank IDs · ${audit.duplicates} duplicate rows · ${audit.invalid} invalid fields · ${fmt(items.length + excluded.length)} unique IDs · ${excluded.length} exclusions · ${fmt(items.length)} eligible.`),
    reasons.length ? table(['Exclusion','Manuscripts'],reasons.map(([reason,list])=>[reason,
      link(list.length,list,(r,h)=>open(r,h,'excluded'),reason)])) : null,
    txt(items.filter(m => m.changed).length + ' eligible manuscripts changed editor. Counts above describe observed endpoints. Estimated probabilities account for censoring.'));
  return [stats,div('grid history',chart,estimates),workload,flow];
}

export function historyFilters(result, opt, render) {
  const origin = select('Time origin',[['submitted','Initial submission'],['assigned','First editor assignment']],opt.origin,value => {
    opt.origin = value; opt.editor = ''; opt.article = ''; opt.volume = ''; render();
  });
  const controls = div('filters',el('label','inline','Origin',origin));
  if (opt.origin === 'assigned') {
    const checkbox = input('checkbox','Exclude desk decisions at assignment');
    checkbox.checked = opt.exclude;
    checkbox.onchange = () => { opt.exclude = checkbox.checked; render(); };
    controls.append(el('label','check',checkbox,'Exclude desk decisions at assignment'));
  }
  const volumes = new Map(group(result.items,'editor').map(([k,v])=>[k,k === 'Unassigned' ? '' : v.length > 15 ? 'high' : v.length > 10 ? 'mid' : 'low']));
  controls.append(select('Editor volume',[['','All volumes'],['low','1–10 manuscripts'],['mid','11–15 manuscripts'],['high','16+ manuscripts']],
    opt.volume,value=>{ opt.volume = value; opt.editor = ''; render(); }));
  const base = result.items.filter(m=>!opt.volume || volumes.get(m.editor) === opt.volume);
  for (const [key,name] of [['editor','editors'],['article','article types']]) {
    const values = [...new Set(base.map(m=>m[key]))].sort();
    if (!values.includes(opt[key])) opt[key] = '';
    controls.append(select('History ' + key,[['','All ' + name],...values],opt[key], value=>{opt[key]=value;render();}));
  }
  const rows = base.filter(m => (!opt.editor || m.editor === opt.editor) && (!opt.article || m.article === opt.article));
  return { controls, rows };
}
