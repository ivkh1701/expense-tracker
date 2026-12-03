import { useCallback, useEffect, useRef, useState } from 'react';
import { CONFIG } from '../config.js';
import { getMessage, listMessageIds, mapLimit } from '../lib/gmail.js';
import { parseMessages } from '../lib/parseClient.js';
import { loadCache, saveCache } from '../lib/storage.js';
import { ALL_TIME_FROM, DAY } from '../lib/dates.js';
import { AuthError } from '../lib/auth.js';

const EMPTY = { expenses: [], skipped: [], coveredFrom: null, lastSynced: null };

/**
 * Owns the expense data for one Google account:
 *   - hydrates from localStorage, then does an incremental sync (already-seen message IDs are skipped)
 *   - `coveredFrom` = oldest date we've fetched back to; ensureRange() fetches only the missing older slice
 *   - fetch (max 5 parallel) -> parse in worker -> merge -> persist, chunk by chunk
 */
export function useExpenses(user, getToken) {
  const email = user?.email ?? null;
  const [data, setData] = useState(EMPTY);
  const [loading, setLoading] = useState(false);
  const [progress, setProgress] = useState(null);
  const [error, setError] = useState(null);

  const emailRef = useRef(email);
  emailRef.current = email;
  const getTokenRef = useRef(getToken);
  getTokenRef.current = getToken;
  const dataRef = useRef(EMPTY);
  const seenRef = useRef(new Set()); // every message ID already processed (kept or skipped)
  const busyRef = useRef(false);
  const pendingRef = useRef(null);
  const attemptedFromRef = useRef(Infinity);

  // persist=false updates the screen only; the cache is written less often (see persistEveryChunks).
  const commit = (next, owner, persist = true) => {
    if (emailRef.current !== owner) return; // account switched mid-sync
    dataRef.current = next;
    setData(next);
    if (persist) saveCache(owner, { ...next, seen: [...seenRef.current] });
  };

  const runSync = useCallback(async function run(from, to = null) {
    const owner = emailRef.current;
    if (!owner) return;
    if (busyRef.current) {
      // Queue; keep the widest request.
      if (!pendingRef.current || from < pendingRef.current.from) pendingRef.current = { from, to };
      return;
    }
    busyRef.current = true;
    setLoading(true);
    setError(null);
    let failed = 0;
    try {
      const token = (force) => getTokenRef.current(force);
      const ids = await listMessageIds({ from, to, getToken: token });
      const fresh = ids.filter((id) => !seenRef.current.has(id));
      setProgress({ done: 0, total: fresh.length });
      let done = 0;

      for (let i = 0; i < fresh.length; i += CONFIG.chunkSize) {
        const raws = [];
        await mapLimit(fresh.slice(i, i + CONFIG.chunkSize), CONFIG.fetchConcurrency, async (id) => {
          try {
            raws.push(await getMessage(id, token));
          } catch (e) {
            if (e.fatal || e instanceof AuthError) throw e;
            failed++; // transient per-message failure: not marked seen, retried on next refresh
          }
          setProgress({ done: ++done, total: fresh.length });
        });
        const { expenses: parsed, skipped } = await parseMessages(raws);
        raws.forEach((r) => seenRef.current.add(r.id));
        // Dedupe: same order (e.g. Amazon "placed" + "shipped" + "delivered" mails) counts once.
        // Keyed by order number when we found one, else by message id; the earliest email wins.
        const byKey = new Map();
        for (const e of [...dataRef.current.expenses, ...parsed]) {
          const k = e.orderKey || e.id;
          const prev = byKey.get(k);
          if (!prev || e.date < prev.date) byKey.set(k, e);
        }
        const skippedAll = [...skipped, ...dataRef.current.skipped]
          .sort((a, b) => b.date - a.date)
          .slice(0, 300); // newest 300 is plenty for diagnosing
        const chunkNo = i / CONFIG.chunkSize + 1;
        commit(
          { ...dataRef.current, expenses: [...byKey.values()], skipped: skippedAll },
          owner,
          chunkNo % CONFIG.persistEveryChunks === 0, // crash/close mid-sync loses at most a few chunks
        );
      }

      const prev = dataRef.current;
      commit(
        {
          ...prev,
          coveredFrom: Math.min(prev.coveredFrom ?? Infinity, from),
          lastSynced: to === null ? Date.now() : prev.lastSynced,
        },
        owner,
      );
      if (failed) setError(`${failed} email(s) could not be fetched. Press Refresh to retry them.`);
    } catch (e) {
      attemptedFromRef.current = Infinity; // allow a retry of this range
      if (!(e instanceof AuthError && e.code === 'session_expired')) {
        setError(e.message || 'Something went wrong talking to Gmail.');
      }
    } finally {
      // Whatever happened (success, error, auth expiry), flush what we have to the cache.
      if (emailRef.current === owner) saveCache(owner, { ...dataRef.current, seen: [...seenRef.current] });
      busyRef.current = false;
      setLoading(false);
      setProgress(null);
      const p = pendingRef.current;
      pendingRef.current = null;
      if (p && p.from < (dataRef.current.coveredFrom ?? Infinity)) run(p.from, p.to);
    }
  }, []);

  // Load cache for this account, then sync (first login: last N days; otherwise incremental).
  useEffect(() => {
    setError(null);
    attemptedFromRef.current = Infinity;
    pendingRef.current = null;
    if (!email) {
      seenRef.current = new Set();
      dataRef.current = EMPTY;
      setData(EMPTY);
      return;
    }
    const c = loadCache(email);
    seenRef.current = new Set(c?.seen ?? []);
    const next = c
      ? {
          expenses: c.expenses ?? [],
          skipped: c.skipped ?? [],
          coveredFrom: c.coveredFrom ?? null,
          lastSynced: c.lastSynced ?? null,
        }
      : EMPTY;
    dataRef.current = next;
    setData(next);
    runSync(next.coveredFrom ?? Date.now() - CONFIG.initialFetchDays * DAY);
  }, [email, runSync]);

  /** Manual refresh: re-list the whole covered range; only unseen message IDs are downloaded. */
  const refresh = useCallback(
    () => runSync(dataRef.current.coveredFrom ?? Date.now() - CONFIG.initialFetchDays * DAY),
    [runSync],
  );

  /** Called when the date filter changes: fetch only if it reaches further back than we've synced. */
  const ensureRange = useCallback(
    (from) => {
      const target = from ?? ALL_TIME_FROM;
      const covered = dataRef.current.coveredFrom;
      if (covered == null) return; // initial sync still running; re-checked when it finishes
      if (target < Math.min(covered, attemptedFromRef.current)) {
        attemptedFromRef.current = target;
        runSync(target, covered + DAY);
      }
    },
    [runSync],
  );

  return {
    expenses: data.expenses,
    skipped: data.skipped,
    coveredFrom: data.coveredFrom,
    lastSynced: data.lastSynced,
    loading,
    progress,
    error,
    dismissError: () => setError(null),
    refresh,
    ensureRange,
  };
}
