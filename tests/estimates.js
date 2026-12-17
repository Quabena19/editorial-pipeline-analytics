// Machine-readable output for the independent R reference check.
import { readFileSync } from 'node:fs';
import { parseCSV } from '../src/data/csv.js';
import { ingest } from '../src/data/schema.js';
import { date } from '../src/data/dates.js';
import { cohort, aalenJohansen } from '../src/analytics/history.js';

const data = ingest(parseCSV(readFileSync('data/synthetic/history.csv','utf8')));
console.log('origin,exclude,t,n,s,accepted,rejected');
for (const [origin, exclude] of [['submitted',0],['assigned',0],['assigned',1]]) {
  const {items} = cohort(data,{origin,excludeAtAssignment:!!exclude,cutoff:date('2025-12-31')});
  for (const {t,n,s,f1,f2} of aalenJohansen(items)) console.log([origin,exclude,t,n,s,f1,f2].join(','));
}
