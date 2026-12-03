import { CONFIG } from '../config.js';

export const DAY = 86400000;
export const ALL_TIME_FROM = new Date(CONFIG.allTimeFrom).getTime();

export const PRESETS = [
  { id: '7d', label: 'Last 7 days' },
  { id: '1m', label: 'Last 1 month' },
  { id: '2m', label: 'Last 2 months' },
  { id: '3m', label: 'Last 3 months' },
  { id: '6m', label: 'Last 6 months' },
  { id: 'custom', label: 'Custom range' },
  { id: 'all', label: 'All time' },
];

const startOfDay = (d) => new Date(d.getFullYear(), d.getMonth(), d.getDate()).getTime();
// <input type="date"> gives "YYYY-MM-DD"; parse as LOCAL midnight (new Date(str) would be UTC).
const parseInputDate = (s) => {
  if (!s) return null;
  const [y, m, d] = s.split('-').map(Number);
  return new Date(y, m - 1, d).getTime();
};

/**
 * @returns {{from: number|null, to: number|null, pending: boolean, error: string|null}}
 *   from/to are ms bounds (null = unbounded). `pending` = custom range not usable yet,
 *   so callers must neither filter by it nor trigger a Gmail fetch.
 */
export function resolveRange(preset, custom) {
  const now = new Date();
  const ok = (from, to = null) => ({ from, to, pending: false, error: null });
  switch (preset) {
    case '7d':
      return ok(startOfDay(now) - 7 * DAY);
    case '1m':
    case '2m':
    case '3m':
    case '6m': {
      const d = new Date(now);
      d.setMonth(d.getMonth() - Number(preset[0]));
      return ok(startOfDay(d));
    }
    case 'all':
      return ok(null);
    case 'custom': {
      const from = parseInputDate(custom.from);
      const toStart = parseInputDate(custom.to);
      const to = toStart == null ? null : toStart + DAY - 1; // inclusive end of day
      const pending = { from: null, to: null, pending: true };
      // Typing a year digit-by-digit emits e.g. 0002-01-01; don't fetch "since the year 2".
      if (from == null || from < ALL_TIME_FROM) return { ...pending, error: null };
      if (to != null && to < from) return { ...pending, error: '"From" must be before "To".' };
      return ok(from, to);
    }
    default:
      return ok(null);
  }
}
