import { iso } from '../data/dates.js';
import { toCSV } from '../data/csv.js';
import { bands, group, quantile } from '../analytics/snapshot.js';

export const $ = id => document.getElementById(id);
export const fmt = v => v == null ? '—' : v.toLocaleString('en-US', { maximumFractionDigits: 1 });
export const pct = (a,b = 1) => b && a != null ? (100*a/b).toFixed(1) + '%' : '—';
export const dayText = day => day == null ? '—' :
  new Date(day * 86400000).toLocaleDateString('en-GB', {day:'numeric',month:'short',year:'numeric', timeZone:'UTC'});

export function el(tag, className, ...children) {
  const node = document.createElement(tag);
  if (className) node.className = className;
  node.append(...children.flat().filter(v => v != null && v !== false));
  return node;
}
export const div = (cls, ...children) => el('div', cls, ...children);
export const txt = (...content) => el('p', 'note', ...content);
export const title = (heading, note, action) => div('panel-head', div('', el('h2','',heading), note && txt(note)), action);
export const panel = (heading, note, ...content) => el('section', 'panel', title(heading, note), ...content);
export function button(label, click, cls = 'btn', symbol) {
  const b = el('button', cls, symbol && icon(symbol), label);
  b.type = 'button';
  b.addEventListener('click', click);
  return b;
}
export function input(type, label, value = '') {
  const node = el('input');
  node.type = type;
  node.setAttribute('aria-label', label);
  node.autocomplete = 'off';
  node.value = value;
  return node;
}

export function select(label, choices, current, change) {
  const node = el('select');
  node.setAttribute('aria-label', label);
  for (const item of choices) {
    const [value, name] = Array.isArray(item) ? item : [item, item];
    node.add(new Option(name, value, false, value === current));
  }
  if (change) node.onchange = () => change(node.value);
  return node;
}

const paths = {
  overview:'M3 3h7v7H3zM14 3h7v7h-7zM3 14h7v7H3zM14 14h7v7h-7z',
  clock:'M21 12a9 9 0 1 1-18 0 9 9 0 1 1 18 0M12 7v5l3 2',
  people:'M15 21v-2a5 5 0 0 0-5-5H7a5 5 0 0 0-5 5v2M12 7a3.5 3.5 0 1 1-7 0 3.5 3.5 0 1 1 7 0M16 4a3.5 3.5 0 0 1 0 7M18 14q4 1 4 6',
  review:'M5 3h10l4 4v14H5zM14 3v5h5M8.5 14l2.5 2.5 4.5-5',
  alert:'M11 4a1.2 1.2 0 0 1 2 0l9 15a1.2 1.2 0 0 1-1 2H3a1.2 1.2 0 0 1-1-2zM12 10v4M12 17h.01',
  trend:'M3 3v18h18M4 17h5v-5h5V7h6V4',
  search:'M18 10.5a7.5 7.5 0 1 1-15 0 7.5 7.5 0 1 1 15 0M16 16l5 5',
  upload:'M3 15v5h18v-5M12 15V3m-5 5 5-5 5 5',
  file:'M6 3h9l4 4v12H6zM14 3v5h5M9 11h7M9 15h5M3 7v15h13',
  filter:'M3 6h4m4 0h10M3 12h10m4 0h4M3 18h6m4 0h8M7 4h4v4H7zM13 10h4v4h-4zM9 16h4v4H9z',
  table:'M3 4h18v16H3zM3 9h18M3 14.5h18M9 9v11',
  hour:'M5 3h14M5 21h14M7 3v4l5 5-5 5v4M17 3v4l-5 5 5 5v4',
  lock:'M6 10h12a1 1 0 0 1 1 1v9H5v-9a1 1 0 0 1 1-1M8 10V7a4 4 0 0 1 8 0v3M12 14v2',
  close:'M6 6l12 12M18 6 6 18', arrow:'M5 12h14m-6-6 6 6-6 6', down:'M4 16v4h16v-4M12 3v12m-5-5 5 5 5-5',
  accept:'M21 12a9 9 0 1 1-18 0 9 9 0 1 1 18 0M8 12l3 3 5-6',
  reject:'M21 12a9 9 0 1 1-18 0 9 9 0 1 1 18 0M9 9l6 6M15 9l-6 6',
  back:'M3 5v6h6M3 11a9 9 0 1 1 2 7'
};

export function svg(name, attributes) {
  const node = document.createElementNS('http://www.w3.org/2000/svg', name);
  for (const [key, value] of Object.entries(attributes)) node.setAttribute(key, value);
  return node;
}

export function icon(name) {
  const node = svg('svg', { class:'icon', viewBox:'0 0 24 24', 'aria-hidden':'true', fill:'none',
    stroke:'currentColor', 'stroke-width':1.8, 'stroke-linecap':'round', 'stroke-linejoin':'round' });
  node.append(svg('path', { d:paths[name] }));
  return node;
}

export function table(headings, body) {
  const tr = row => el('tr','',row.map(v=>el('td','',v ?? '—')));
  const columns = headings.map(h => el('th','',h));
  return div('scroll', el('table','',el('thead','', el('tr','',columns)), el('tbody','',body.map(tr))),
    !body.length && txt('No matching records.'));
}

export function dialog(heading, ...body) {
  const modal = $('modal');
  const close = button('', () => modal.close(), 'btn square', 'close');
  close.setAttribute('aria-label','Close');
  const h = el('h2','',heading);
  h.id = 'dialog-title';
  modal.className = '';
  modal.replaceChildren(div('dialog-head', h, close), ...body);
  modal.onclose = () => modal.replaceChildren();
  modal.showModal();
  return modal;
}

function download(rows, filename) {
  const url = URL.createObjectURL(new Blob([toCSV(rows)], {type:'text/csv;charset=utf-8'}));
  const a = el('a');
  a.href = url;
  a.download = filename;
  a.click();
  setTimeout(() => URL.revokeObjectURL(url), 2000);
}

export function recordBrowser(items, heading, context, kind) {
  const columns = kind === 'history' ?
    ['ID','Outcome at cutoff','Origin','End','Days','Editor','Article type','Versions','Editor changed'] :
    kind === 'excluded' ? ['ID','Reason'] :
    ['ID','Stage','Editor','Age (mo)','Task days','Open tasks','Version','Submitted','Article type','Invites','Accepted','Declined','Reports','Revision due','Last invite','Data flags'];
  const rows = items.map(m => kind === 'history' ?
    [m.id,m.status,iso(m.start),iso(m.end),m.t,m.editor,m.article,m.versions,m.changed ? 'Yes':'No'] :
    kind === 'excluded' ? [m.id,m.reason] :
    [m.id,m.stage,m.editor,m.age == null ? null : +m.age.toFixed(2),m.taskDays,m.tasks.join(' | '),m.version,
      iso(m.submitted),m.article,m.invites,m.accepted,m.declined,m.reports,iso(m.due),iso(m.lastInvite),m.issues.join(' | ')]);
  const search = input('search','Search records');
  search.placeholder = 'Find an ID, editor or value';
  const content = div(''), tools = div('record-tools');
  let page = 0, sort = -1, dir = 1;
  function render() {
    const matches = rows.filter(row => row.some(v => String(v ?? '').toLowerCase().includes(search.value.trim().toLowerCase())));
    if (sort >= 0) matches.sort((a,b) => dir * String(a[sort] ?? '').localeCompare(String(b[sort] ?? ''), 'en', {numeric:true}));
    const next = button('Next', () => { page++; render(); },'btn small');
    const prev = button('Previous', () => { page--; render(); },'btn small');
    const save = button('Export CSV', () => download([['Source',...columns],...matches.map(r => [context,...r])],
      (context.startsWith('Synthetic') ? 'synthetic' : 'local') + '-' + kind + '.csv'), 'btn small', 'down');
    save.disabled = !matches.length;
    prev.disabled = !page;
    next.disabled = (page + 1) * 25 >= matches.length;
    tools.replaceChildren(search, txt(fmt(matches.length) + ' records'), save);
    const heads = columns.map((col,i) => button(col + (i === sort ? (dir > 0 ? ' ↑' : ' ↓') : ''), () => {
      dir = i === sort ? -dir : 1; sort = i; page = 0; render();
    }, 'column'));
    content.replaceChildren(table(heads, matches.slice(page * 25, page * 25 + 25)),
      div('pagination', prev, txt('Page ' + (page + 1) + ' of ' + Math.max(1,Math.ceil(matches.length/25))), next));
  }
  search.oninput = () => { page = 0; render(); search.focus(); };
  render();
  const modal = dialog(heading, txt(context + ' · CSV includes all search matches. Treat exported files as separate copies.'), tools, content);
  modal.className = 'wide';
  search.focus();
}

export function link(label, rows, open, heading = label) {
  return button(label, () => open(rows, heading), 'link');
}

export function stat(label, value, detail, symbol, color, list, open) {
  const node = el(list ? 'button' : 'div', 'stat ' + color,
    div('stat-top', el('span','',label), div('badge',icon(symbol))), el('strong','',value), txt(detail));
  if (list) node.onclick = () => open(list, label);
  return node;
}

export function bars(pairs, total, open, cls = '') {
  if (!total || !pairs.length) return empty();
  const max = Math.max(1,...pairs.map(p => p[1].length));
  return div('bars ' + cls, pairs.map(([name,list]) => {
    const fill = div('fill');
    fill.style.width = 100 * list.length / max + '%';
    const label = el('span','bar-label',name);
    label.title = name;
    return button([label,div('track',fill),el('b','',fmt(list.length)),el('span','fraction',pct(list.length,total))],
      () => open(list,name), 'bar-row');
  }));
}

export function empty(message = 'No manuscripts match this selection.') {
  return div('empty', icon('search'), message);
}

const palette = ['#08766e','#4eafa0','#93cfc0','#f0c36f','#df885a','#ad5263'];
export function ageRing(items, open) {
  const valid = items.filter(m => m.age != null);
  if (!valid.length) return empty('No valid submission dates.');
  const chart = svg('svg',{ viewBox:'0 0 200 200', 'aria-hidden':'true' });
  let offset = 0;
  const legend = bands.map((name,i) => {
    const list = valid.filter(m => m.band === name);
    const share = list.length / valid.length * 100;
    if (share) {
      const arc = svg('circle', {cx:100,cy:100,r:84,fill:'none',stroke:palette[i],'stroke-width':25,
        pathLength:100, 'stroke-dasharray': Math.max(share * 0.8, share - (share === 100 ? 0 : 0.52)) + ' 100',
        'stroke-dashoffset':-offset,transform:'rotate(-90 100 100)'});
      arc.addEventListener('click', () => open(list,name));
      chart.append(arc);
    }
    offset += share;
    const dot = el('i','swatch');
    dot.style.backgroundColor = palette[i];
    return button([dot,el('span','',name),el('b','',list.length),el('span','fraction',pct(list.length,valid.length))],
      () => open(list,name),'legend-row');
  });
  return div('age-ring',div('ring',chart, div('ring-value',el('strong','',valid.length),el('span','','Dated records'))),div('legend',legend));
}

export function matrix(rows, rowKey, colKey, open) {
  const rowGroups = group(rows, rowKey);
  const columns = colKey === 'band' ? [...bands,'Unknown'] : group(rows, colKey).map(p => p[0]);
  if (rowGroups.length * columns.length > 2500 || columns.length > 60)
    return empty('Too many groups for a readable matrix. Narrow the filters.');
  const cells = rowGroups.map(([name,list]) => [name, list, new Map(group(list,colKey))]);
  const max = Math.max(1, ...cells.flatMap(([, ,map]) => [...map.values()].map(r => r.length)));
  const result = table([rowKey, ...columns, 'Total'], cells.map(([name,list,map]) =>
    [link(name,list,open), ...columns.map(key => {
      const subset = map.get(key) || [];
      if (!subset.length) return '·';
      const b = link(subset.length,subset,open,name + ' · ' + key);
      b.className = 'cell';
      b.style.backgroundColor = 'rgba(0, 140, 127,' + (0.05 + 0.42 * subset.length / max) + ')';
      return b;
    }),fmt(list.length)]));
  result.classList.add('matrix');
  return result;
}

export function boxPlots(rows, key, open) {
  const maximum = Math.max(1,...rows.map(m=> m.taskDays ?? 0));
  const body = group(rows,key).map(([name,rows]) => {
    const list = rows.filter(m=>m.taskDays != null);
    const values = list.map(m=>m.taskDays);
    const [min,q1,mid,q3,max] = [0,0.25,0.5,0.75,1].map(q=>quantile(values,q));
    if (!values.length) return [name,0,'—','—','—','—'];
    const x = n => 4 + n / maximum * 250;
    const chart = svg('svg',{viewBox:'0 0 258 23',class:'boxplot','aria-label':'Range ' + min + ' to ' + max + ' days'});
    chart.append(svg('path',{d:`M${x(min)} 11H${x(max)} M${x(min)} 6v10M${x(max)} 6v10`,stroke:'#769197'}),
      svg('rect',{x:x(q1),y:3,width:Math.max(1,x(q3)-x(q1)),height:16,fill:'#9edccf'}),
      svg('path',{d:`M${x(mid)} 1v20`,stroke:'#00594e','stroke-width':2}));
    return [link(name,list,open),list.length,chart,fmt(q1),fmt(mid),fmt(q3)];
  });
  return table(['Group','Dated','Range and quartiles','Q1','Median','Q3'],body);
}
