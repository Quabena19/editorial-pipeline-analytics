import { limits } from './csv.js';
import { schema } from './schema.js';

// Narrow, read-only OOXML reader. Nothing is extracted to disk or added to the live DOM.
const decode = bytes => new TextDecoder('utf-8', { fatal: true }).decode(bytes);
function requireValid(ok, message = 'Invalid or unsupported XLSX. Export a values-only CSV.') {
  if (!ok) throw Error(message);
}

const crcTable = Array.from({ length: 256 }, (_, i) => {
  for (let j = 0; j < 8; j++) i = (i >>> 1) ^ (i & 1 ? 0xedb88320 : 0);
  return i >>> 0;
});

function crc32(bytes) {
  let crc = -1;
  for (const byte of bytes) crc = (crc >>> 8) ^ crcTable[(crc ^ byte) & 255];
  return (crc ^ -1) >>> 0;
}

async function inflate(data, expected) {
  const stream = new Blob([data]).stream().pipeThrough(new DecompressionStream('deflate-raw'));
  const output = new Uint8Array(expected);
  let offset = 0;
  const reader = stream.getReader();
  while (true) {
    const { value, done } = await reader.read();
    if (done) break;
    if (offset + value.length > expected) {
      await reader.cancel();
      throw Error('XLSX part exceeds its declared length.');
    }
    output.set(value, offset);
    offset += value.length;
  }
  requireValid(offset === expected);
  return output;
}

function archive(buffer) {
  const data = new DataView(buffer);
  const u16 = offset => data.getUint16(offset, true), u32 = offset => data.getUint32(offset, true);
  let eocd = buffer.byteLength - 22;
  const floor = Math.max(0, eocd - 65535);
  while (eocd >= floor && u32(eocd) !== 0x06054b50) eocd--;
  requireValid(eocd >= floor && u32(eocd + 4) === 0);
  const count = u16(eocd + 10);
  requireValid(count > 0 && count <= 256, 'Workbook must contain 1–256 ZIP entries.');
  let p = u32(eocd + 16), size = 0;
  const files = new Map();
  for (let i = 0; i < count; i++) {
    requireValid(p + 46 <= eocd && u32(p) === 0x02014b50);
    const method = u16(p + 10), length = u32(p + 24), compressed = u32(p + 20);
    const name = decode(new Uint8Array(buffer, p + 46, u16(p + 28)));
    requireValid(!(u16(p + 8) & 1) && (method === 0 || method === 8));
    requireValid(!/\.\.|\\|^\/|vbaProject|externalLinks|embeddings/i.test(name) && !files.has(name),
      'Remove macros, embedded files and external links, or use CSV.');
    size += length;
    requireValid(size <= 24 * 1024 * 1024 && length <= 12 * 1024 * 1024, 'Expanded workbook exceeds the size limit.');
    const local = u32(p + 42);
    requireValid(local + 30 <= eocd && u32(local) === 0x04034b50);
    const start = local + 30 + u16(local + 26) + u16(local + 28);
    requireValid(start + compressed <= eocd);
    files.set(name, { method, length, start, compressed, crc: u32(p + 16) });
    p += 46 + u16(p + 28) + u16(p + 30) + u16(p + 32);
  }
  async function xml(name) {
    const part = files.get(name);
    requireValid(part);
    const raw = new Uint8Array(buffer, part.start, part.compressed);
    const bytes = part.method ? await inflate(raw, part.length) : raw;
    requireValid(bytes.length === part.length && crc32(bytes) === part.crc);
    const source = decode(bytes);
    requireValid(!/<!\s*(DOCTYPE|ENTITY)|<\?xml-stylesheet/i.test(source));
    const doc = new DOMParser().parseFromString(source, 'application/xml');
    requireValid(!doc.querySelector('parsererror'));
    return doc;
  }
  return { files, xml };
}

const tags = (root, tag) => root.getElementsByTagNameNS('*', tag);
const richText = node => Array.from(tags(node, 't'), t => t.textContent).join('');

function worksheet(doc, strings) {
  requireValid(!tags(doc, 'f').length, 'Formula cells are unsupported. Paste values into a new workbook.');
  const rows = [];
  let total = 0;
  for (const row of tags(doc, 'row')) {
    const cells = [];
    for (const c of tags(row, 'c')) {
      const ref = /^([A-Z]{1,3})\d+$/.exec(c.getAttribute('r'));
      requireValid(ref);
      const col = [...ref[1]].reduce((n, ch) => 26 * n + ch.charCodeAt(0) - 64, 0) - 1;
      requireValid(col < limits.cols && ++total <= limits.cells && cells[col] === undefined, 'Invalid or oversized worksheet.');
      const type = c.getAttribute('t') || 'n';
      let value = tags(c, 'v')[0]?.textContent ?? '';
      if (type === 's') {
        requireValid(/^\d+$/.test(value) && strings[+value] !== undefined);
        value = strings[+value];
      } else if (type === 'inlineStr') value = richText(c);
      else if (type === 'n' && value !== '') { value = Number(value); requireValid(Number.isFinite(value)); }
      else if (type === 'd') value = value.split('T')[0];
      else requireValid(['str', 'b', 'n'].includes(type), 'Remove cell errors or export values as CSV.');
      requireValid(String(value).length <= limits.field, 'Workbook cell exceeds 4,096 characters.');
      cells[col] = value;
    }
    if (cells.length) rows.push(Array.from(cells, v => v ?? ''));
    requireValid(rows.length <= limits.rows, 'More than 25,000 worksheet rows.');
  }
  return rows;
}

export async function readWorkbook(buffer) {
  requireValid(buffer.byteLength <= limits.bytes, 'Use an XLSX up to 5 MiB.');
  const { files, xml } = archive(buffer);
  const book = await xml('xl/workbook.xml');
  requireValid(!/^(1|true)$/i.test(tags(book, 'workbookPr')[0]?.getAttribute('date1904')),
    'Use the 1900 workbook date system or export ISO dates as CSV.');
  const strings = files.has('xl/sharedStrings.xml') ?
    Array.from(tags(await xml('xl/sharedStrings.xml'), 'si'), richText) : [];
  const sheets = [...files.keys()].filter(name => /^xl\/worksheets\/sheet\d+\.xml$/.test(name));
  requireValid(sheets.length && sheets.length <= 12, 'Use a workbook with 1–12 worksheets.');
  let result;
  for (const name of sheets) {
    const table = worksheet(await xml(name), strings);
    if (!table.slice(0, 15).some(r => r.some(s => /^(submission|manuscript)?id$/i.test(String(s).replace(/[^a-z0-9]/gi, ''))))) continue;
    schema(table);
    requireValid(!result, 'Multiple data sheets found. Import one data sheet per file.');
    result = table;
  }
  requireValid(result, 'No worksheet with an ID header found.');
  return result;
}
