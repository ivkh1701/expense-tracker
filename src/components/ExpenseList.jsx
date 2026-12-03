import { useEffect, useState } from 'react';
import { lookupCategory } from '../lib/categories.js';
import { formatDate, formatINR } from '../lib/format.js';
import { gmailUrl } from '../lib/gmail.js';

const PAGE = 50;
// Shared by header + rows so columns always line up on desktop.
const COLS = 'md:grid md:grid-cols-[104px_minmax(0,1fr)_150px_130px_100px] md:items-center md:gap-4';

function Skeleton() {
  return (
    <ul aria-busy="true" aria-label="Loading expenses">
      {Array.from({ length: 6 }, (_, i) => (
        <li key={i} className="flex items-center gap-4 border-t border-edge px-5 py-4">
          <div className="skeleton h-4 w-20" />
          <div className="skeleton h-4 flex-1" />
          <div className="skeleton h-4 w-16" />
        </li>
      ))}
    </ul>
  );
}

/** `chips` = the category filter, rendered in the panel toolbar so list + filters read as one unit. */
export default function ExpenseList({ rows, loading, multiAccount, query, onQuery, sort, onSort, hasAnyData, chips }) {
  const [shown, setShown] = useState(PAGE);
  useEffect(() => setShown(PAGE), [rows]);

  return (
    <section aria-label="Expenses" className="panel overflow-hidden">
      <div className="space-y-3 p-5">
        <div className="flex flex-wrap items-center gap-2">
          <h2 className="mr-auto font-display text-base font-semibold">
            Expenses <span className="font-sans text-sm font-normal text-dim">{rows.length}</span>
          </h2>
          <input
            type="search"
            value={query}
            onChange={(e) => onQuery(e.target.value)}
            placeholder="Search merchant or amount"
            aria-label="Search merchant or amount"
            className="field w-full sm:w-64"
          />
          <select
            value={sort.key}
            onChange={(e) => onSort({ ...sort, key: e.target.value })}
            aria-label="Sort by"
            className="field"
          >
            <option value="date">Sort by date</option>
            <option value="amount">Sort by amount</option>
          </select>
          <button
            onClick={() => onSort({ ...sort, dir: sort.dir === 'desc' ? 'asc' : 'desc' })}
            aria-label={`Sorted ${sort.dir === 'desc' ? 'descending' : 'ascending'}, click to reverse`}
            className="field hover:bg-white/10"
          >
            {sort.dir === 'desc' ? '↓ Newest' : '↑ Oldest'}
          </button>
        </div>
        {chips}
      </div>

      {loading && !hasAnyData ? (
        <Skeleton />
      ) : rows.length === 0 ? (
        <div className="border-t border-edge p-12 text-center text-sm text-dim">
          {hasAnyData
            ? 'No expenses match these filters. Widen the date range or turn a category back on.'
            : 'No expense emails found yet. They appear here as soon as the first sync finishes.'}
        </div>
      ) : (
        <>
          <div className={`hidden border-y border-edge bg-white/[0.03] px-5 py-2 text-xs text-dim ${COLS}`}>
            <span>Date</span>
            <span>Merchant</span>
            <span>Category</span>
            <span className="text-right">Amount</span>
            <span />
          </div>
          <ul>
            {rows.slice(0, shown).map((e) => {
              const v = lookupCategory(e.category);
              return (
                <li
                  key={e.id}
                  title={e.subject}
                  className={`group relative border-t border-edge px-5 py-3 transition hover:bg-white/[0.04] first:border-t-0 md:first:border-t ${COLS}`}
                >
                  <span
                    aria-hidden
                    className="absolute inset-y-2 left-0 w-0.5 rounded-full opacity-70 transition group-hover:opacity-100"
                    style={{ background: v.color, boxShadow: `0 0 10px ${v.color}` }}
                  />
                  {/* Mobile: line 1 = merchant + amount, line 2 = date + badge + link.
                      Desktop: md:contents dissolves the wrappers so every piece becomes a grid cell. */}
                  <div className="flex items-baseline justify-between gap-3 md:contents">
                    <span className="min-w-0 truncate font-medium md:order-2">
                      {e.merchant}
                      {multiAccount && <span className="block truncate text-xs font-normal text-dim">{e.account}</span>}
                    </span>
                    <span className="shrink-0 font-display font-semibold tabular-nums md:order-4 md:text-right">{formatINR(e.amount)}</span>
                  </div>
                  <div className="mt-1.5 flex items-center justify-between gap-3 md:contents">
                    <span className="flex items-center gap-2 md:contents">
                      <span className="text-xs text-dim md:order-1 md:text-sm">{formatDate(e.date)}</span>
                      <span className="md:order-3">
                        <span
                          className="inline-flex items-center gap-1.5 rounded-full px-2.5 py-0.5 text-xs font-medium"
                          style={{ background: `${v.color}1f`, color: v.color }}
                        >
                          <span className="h-1.5 w-1.5 rounded-full" style={{ background: v.color }} />
                          {v.label}
                        </span>
                      </span>
                    </span>
                    <a
                      href={gmailUrl(e.id, e.account)}
                      target="_blank"
                      rel="noopener noreferrer"
                      className="shrink-0 text-xs font-medium text-ion hover:underline md:order-5 md:text-right"
                    >
                      Open in Gmail ↗
                    </a>
                  </div>
                </li>
              );
            })}
          </ul>
          {rows.length > shown && (
            <button
              onClick={() => setShown((n) => n + PAGE)}
              className="w-full border-t border-edge p-3 text-sm font-medium text-ion transition hover:bg-white/5"
            >
              Show {Math.min(PAGE, rows.length - shown)} more ({rows.length - shown} left)
            </button>
          )}
        </>
      )}
    </section>
  );
}
