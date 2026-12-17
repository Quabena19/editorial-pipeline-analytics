import { parseCSV, limits } from './csv.js';
import { readWorkbook } from './xlsx.js';
import { ingest } from './schema.js';

export async function importFile(file) {
  if (!file || !file.size || file.size > limits.bytes) throw Error('Select a nonempty CSV or XLSX up to 5 MiB.');
  if (!/\.(csv|xlsx)$/i.test(file.name)) throw Error('Use .csv or .xlsx.');
  const bytes = await file.arrayBuffer();
  const rows = /\.csv$/i.test(file.name)
    ? parseCSV(new TextDecoder('utf-8', { fatal: true }).decode(bytes))
    : await readWorkbook(bytes);
  const model = ingest(rows);
  if (!model.groups.length) throw Error('No records with a nonblank manuscript ID.');
  return model;
}
