import { useEffect, useRef } from 'react';
import { useExpenses } from '../hooks/useExpenses.js';

/**
 * Renders nothing. One of these per signed-in account runs that account's cache + Gmail sync
 * (hooks can't be called in a loop) and reports its state up to the Dashboard, which merges all accounts.
 */
export default function AccountSync({ account, getToken, report, unreport }) {
  const ex = useExpenses(account, (force) => getToken(account.email, force));

  useEffect(() => {
    report(account.email, ex);
    // refresh/ensureRange are stable; the data fields below are what actually change
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [account.email, ex.expenses, ex.skipped, ex.loading, ex.progress, ex.error, ex.lastSynced, ex.coveredFrom]);

  useEffect(() => () => unreport(account.email), [account.email, unreport]);

  // Reconnected after an expired session -> catch up automatically.
  const wasExpired = useRef(account.expired);
  useEffect(() => {
    if (wasExpired.current && !account.expired) ex.refresh();
    wasExpired.current = account.expired;
  }, [account.expired, ex.refresh]);

  return null;
}
