import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { activeCategories, lookupCategory } from '../lib/categories.js';
import { resolveRange } from '../lib/dates.js';
import AccountFilter from './AccountFilter.jsx';
import AccountSync from './AccountSync.jsx';
import Banner from './Banner.jsx';
import CategoryChips from './CategoryChips.jsx';
import ExpenseList from './ExpenseList.jsx';
import FilterBar from './FilterBar.jsx';
import Header from './Header.jsx';
import Hero from './Hero.jsx';
import SkippedEmails from './SkippedEmails.jsx';

export default function Dashboard({ auth }) {
  const { accounts, status, getToken } = auth;
  const multi = accounts.length > 1;

  // One <AccountSync> per account reports its state here; everything below merges them.
  const [slices, setSlices] = useState({}); // email -> useExpenses() result
  const report = useCallback((email, ex) => setSlices((s) => ({ ...s, [email]: ex })), []);
  const unreport = useCallback(
    (email) =>
      setSlices((s) => {
        const { [email]: _gone, ...rest } = s;
        return rest;
      }),
    [],
  );
  const slicesRef = useRef(slices);
  slicesRef.current = slices;
  const live = accounts.map((a) => slices[a.email]).filter(Boolean); // only accounts still signed in

  const [account, setAccount] = useState('all');
  const [preset, setPreset] = useState('1m');
  const [custom, setCustom] = useState({ from: '', to: '' });
  const [query, setQuery] = useState('');
  const [hidden, setHidden] = useState(() => new Set());
  const [sort, setSort] = useState({ key: 'date', dir: 'desc' });

  // If the selected account was removed, fall back to all.
  useEffect(() => {
    if (account !== 'all' && !accounts.some((a) => a.email === account)) setAccount('all');
  }, [accounts, account]);

  const range = useMemo(() => resolveRange(preset, custom), [preset, custom]);

  // Date filter reaches further back than what an account has synced -> fetch just the missing slice.
  const coverKey = accounts.map((a) => slices[a.email]?.coveredFrom ?? 'x').join();
  useEffect(() => {
    if (range.pending) return;
    Object.values(slicesRef.current).forEach((s) => s.ensureRange(range.from));
  }, [range.from, range.pending, coverKey]);

  // Merge every account's records, tagging each with the account it came from.
  const all = useMemo(
    () => accounts.flatMap((a) => (slices[a.email]?.expenses ?? []).map((e) => ({ ...e, account: a.email }))),
    [accounts, slices],
  );
  const allSkipped = useMemo(
    () =>
      accounts
        .flatMap((a) => (slices[a.email]?.skipped ?? []).map((s) => ({ ...s, account: a.email })))
        .sort((x, y) => y.date - x.date)
        .slice(0, 300),
    [accounts, slices],
  );

  // Account + date + search apply to everything; category chips only narrow the list/summary.
  const base = useMemo(() => {
    const q = query.trim().toLowerCase().replace(/,/g, '');
    return all.filter(
      (e) =>
        (account === 'all' || e.account === account) &&
        !lookupCategory(e.category).ignore &&
        (range.from == null || e.date >= range.from) &&
        (range.to == null || e.date <= range.to) &&
        (!q || e.merchant.toLowerCase().includes(q) || String(e.amount).includes(q)),
    );
  }, [all, account, range, query]);

  const counts = useMemo(() => {
    const c = {};
    base.forEach((e) => (c[e.category] = (c[e.category] || 0) + 1));
    return c;
  }, [base]);

  const visible = useMemo(() => {
    const rows = base.filter((e) => !hidden.has(e.category));
    const dir = sort.dir === 'desc' ? -1 : 1;
    return rows.sort((a, b) => (a[sort.key] - b[sort.key]) * dir);
  }, [base, hidden, sort]);

  const { total, byCategory } = useMemo(() => {
    const map = new Map();
    let sum = 0;
    visible.forEach((e) => {
      sum += e.amount;
      map.set(e.category, (map.get(e.category) || 0) + e.amount);
    });
    const list = [...map].map(([id, t]) => ({ ...lookupCategory(id), total: t })).sort((a, b) => b.total - a.total);
    return { total: sum, byCategory: list };
  }, [visible]);

  const toggle = (id) =>
    setHidden((prev) => {
      const next = new Set(prev);
      next.has(id) ? next.delete(id) : next.add(id);
      return next;
    });

  // ---- aggregate sync status for the header ----
  const loading = live.some((s) => s.loading);
  const progress = live.reduce(
    (p, s) => (s.progress ? { done: p.done + s.progress.done, total: p.total + s.progress.total } : p),
    { done: 0, total: 0 },
  );
  const stamps = live.map((s) => s.lastSynced);
  const lastSynced = stamps.length && stamps.every(Boolean) ? Math.min(...stamps) : null; // oldest = least fresh
  const refreshAll = () => live.forEach((s) => s.refresh());

  const firstLoad = loading && all.length === 0;
  const expiredAccounts = accounts.filter((a) => a.expired);
  const errors = accounts.filter((a) => slices[a.email]?.error);

  return (
    <div className="min-h-screen">
      {accounts.map((a) => (
        <AccountSync key={a.email} account={a} getToken={getToken} report={report} unreport={unreport} />
      ))}

      <Header
        sync={{ loading, progress, found: all.length, lastSynced }}
        onRefresh={refreshAll}
        menu={{
          accounts,
          busy: status === 'signingIn',
          onAdd: () => auth.addAccount(),
          onReconnect: auth.reconnect,
          onRemove: auth.removeAccount,
          onSignOutAll: auth.signOutAll,
        }}
      />
      <main className="mx-auto max-w-5xl space-y-5 px-4 py-6">
        {expiredAccounts.map((a) => (
          <Banner key={a.email} tone="warn" action="Reconnect" onAction={() => auth.reconnect(a.email)}>
            {a.email}: your Google session expired or access was revoked. Showing cached data. Reconnect to sync.
          </Banner>
        ))}
        {auth.error && (
          <Banner tone="error" onDismiss={auth.clearError}>
            {auth.error}
          </Banner>
        )}
        {errors.map((a) => (
          <Banner key={a.email} tone="error" action="Retry" onAction={slices[a.email].refresh} onDismiss={slices[a.email].dismissError}>
            {multi ? `${a.email}: ` : ''}
            {slices[a.email].error}
          </Banner>
        ))}

        {multi && <AccountFilter accounts={accounts} value={account} onChange={setAccount} />}
        <FilterBar preset={preset} onPreset={setPreset} custom={custom} onCustom={setCustom} rangeError={range.error} />
        <Hero data={byCategory} total={total} count={visible.length} loading={firstLoad} animate={!loading} />
        <ExpenseList
          rows={visible}
          loading={loading}
          hasAnyData={all.length > 0}
          multiAccount={multi}
          query={query}
          onQuery={setQuery}
          sort={sort}
          onSort={setSort}
          chips={<CategoryChips categories={activeCategories} counts={counts} hidden={hidden} onToggle={toggle} />}
        />
        <SkippedEmails skipped={allSkipped} multiAccount={multi} />
      </main>
    </div>
  );
}
