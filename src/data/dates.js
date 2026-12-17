// UTC day numbers keep arithmetic independent of summer time and browser locale.
const DAY = 86_400_000;

export function date(value) {
  if (typeof value === 'number') {
    // Excel's 1900 system includes a fictitious 29 February. Reject serial 60.
    if (!Number.isFinite(value) || value < 1 || value >= 2958466 || Math.floor(value) === 60) return null;
    return Math.floor(value) - (value < 60 ? 25568 : 25569);
  }
  const s = String(value ?? '').trim();
  if (!/^\d{4}-\d{2}-\d{2}$/.test(s)) return null;
  const day = Date.parse(s + 'T00:00:00Z') / DAY;
  return Number.isInteger(day) && iso(day) === s ? day : null;
}

export const iso = d => d == null ? '' : new Date(d * DAY).toISOString().slice(0, 10);

export function addMonths(day, months) {
  const dt = new Date(day * DAY);
  const y = dt.getUTCFullYear(), m = dt.getUTCMonth() + months;
  const last = new Date(Date.UTC(y, m + 1, 0)).getUTCDate();
  return Date.UTC(y, m, Math.min(last, dt.getUTCDate())) / DAY;
}

export function ageMonths(start, end) {
  if (start == null || end == null || end < start) return null;
  const a = new Date(start * DAY), b = new Date(end * DAY);
  let n = 12 * (b.getUTCFullYear() - a.getUTCFullYear()) + b.getUTCMonth() - a.getUTCMonth();
  if (addMonths(start, n) > end) n--;
  const left = addMonths(start, n);
  return n + (end - left) / (addMonths(start, n + 1) - left);
}
