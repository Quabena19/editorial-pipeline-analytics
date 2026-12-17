import { writeFileSync, mkdirSync } from 'node:fs';
import { simulate, SEED } from '../src/data/demo.js';
import { toCSV } from '../src/data/csv.js';

const seed = Number(process.argv[2] ?? SEED);
if (!Number.isInteger(seed) || seed < 0 || seed > 0xffffffff) throw Error('Expected an unsigned 32-bit seed.');
const dir = new URL('../data/synthetic/', import.meta.url);
mkdirSync(dir, { recursive: true });
for (const [key, rows] of Object.entries(simulate(seed))) {
  writeFileSync(new URL(key + '.csv', dir), toCSV(rows));
  console.log('Synthetic', key, rows.length - 1, 'rows, seed', seed);
}
