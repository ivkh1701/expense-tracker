import { formatDateTime } from '../lib/format.js';
import AccountMenu from './AccountMenu.jsx';

const Mark = () => (
  <svg viewBox="0 0 32 32" className="h-8 w-8" aria-hidden="true">
    <defs>
      <linearGradient id="mk" x1="0" y1="0" x2="1" y2="1">
        <stop offset="0" stopColor="#38d5ff" />
        <stop offset="1" stopColor="#8b7bff" />
      </linearGradient>
    </defs>
    <circle cx="16" cy="16" r="12" fill="none" stroke="url(#mk)" strokeWidth="4" strokeDasharray="52 24" strokeLinecap="round" transform="rotate(-70 16 16)" />
    <circle cx="16" cy="16" r="3" fill="url(#mk)" />
  </svg>
);

export default function Header({ sync, onRefresh, menu }) {
  const { loading, progress, found, lastSynced } = sync;
  return (
    // Phones: not sticky (a 2-row sticky bar eats too much of a small screen). `relative` also keeps the
    // account popup anchored to the header there. sm and up: one row, sticky.
    <header className="relative z-10 border-b border-edge bg-void/70 backdrop-blur-xl sm:sticky sm:top-0">
      <div className="mx-auto flex max-w-5xl flex-wrap items-center gap-x-4 gap-y-2 px-4 py-3">
        <div className="mr-auto flex items-center gap-2.5">
          <Mark />
          <span className="font-display text-base font-semibold tracking-tight">Expense Tracker</span>
        </div>

        {/* Phones: row 1 = brand + accounts, row 2 = sync status (basis-full). sm+: brand | status | accounts. */}
        <div className="order-3 flex basis-full items-center gap-2.5 text-xs text-dim sm:order-2 sm:basis-auto">
          <span
            aria-hidden
            className={`live-dot h-2 w-2 rounded-full ${loading ? 'bg-ion' : 'bg-emerald-400/70'}`}
            style={loading ? { animation: 'pulse-dot 1s ease-in-out infinite', boxShadow: '0 0 8px #38d5ff' } : undefined}
          />
          <span aria-live="polite">
            {loading
              ? progress?.total
                ? `Syncing ${progress.done} of ${progress.total} emails · ${found} expenses found`
                : 'Syncing…'
              : lastSynced
                ? `Last synced: ${formatDateTime(lastSynced)}`
                : 'Not synced yet'}
          </span>
          <button
            onClick={onRefresh}
            disabled={loading}
            className="rounded-lg border border-edge px-3 py-1.5 font-medium sm:px-2.5 sm:py-1 text-ink transition hover:bg-white/5 disabled:opacity-40"
          >
            Refresh
          </button>
        </div>

        <div className="order-2 sm:order-3">
          <AccountMenu {...menu} />
        </div>
      </div>
    </header>
  );
}
