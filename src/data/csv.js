export const limits = { bytes: 5 * 1024 * 1024, rows: 25000, cols: 80, cells: 500000, field: 4096 };

export function parseCSV(text) {
  if (text.length > limits.bytes || text.includes('\0')) throw Error('Use a UTF-8 CSV up to 5 MiB.');
  text = text.replace(/^\uFEFF/, '');
  const rows = [];
  let row = [], field = '', quoted = false, closed = false, cells = 0;
  function finishField() {
    if (row.length >= limits.cols || ++cells > limits.cells || field.length > limits.field)
      throw Error('Too many columns or cells, or a field longer than 4,096 characters.');
    row.push(field);
    field = '';
    closed = false;
  }
  for (let i = 0; i < text.length; i++) {
    const c = text[i];
    if (quoted) {
      if (c !== '"') field += c;
      else if (text[i + 1] === '"') { field += '"'; i++; }
      else { quoted = false; closed = true; }
    } else if (c === ',') finishField();
    else if (c === '\n' || c === '\r') {
      finishField();
      if (row.some(v => v.trim())) rows.push(row);
      if (rows.length > limits.rows) throw Error('More than 25,000 rows.');
      row = [];
      if (c === '\r' && text[i + 1] === '\n') i++;
    } else if (c === '"' && !field && !closed) quoted = true;
    else if (c === '"' || closed) throw Error('Malformed CSV quotation. Check the delimiter and quotes.');
    else field += c;
  }
  if (quoted) throw Error('Unclosed CSV quotation.');
  if (row.length || field || closed) {
    finishField();
    if (row.some(v => v.trim())) rows.push(row);
  }
  if (rows.length > limits.rows) throw Error('More than 25,000 rows.');
  return rows;
}

// Quoting alone does not prevent a spreadsheet from interpreting formulas.
function escapeCell(value) {
  let s = String(value ?? '');
  if (/^[\s\u0000-\u001f]*[=+@\-＝＋＠－]/u.test(s) || /^[\t\r\n]/.test(s)) s = "'" + s;
  return /[",\r\n]/.test(s) ? '"' + s.replaceAll('"', '""') + '"' : s;
}

export const toCSV = table => table.map(r => r.map(escapeCell).join(',')).join('\n') + '\n';
