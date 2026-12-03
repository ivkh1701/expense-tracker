import { useCallback, useEffect, useRef, useState } from 'react';
import { AuthError, fetchUserInfo, requestToken, revokeToken } from '../lib/auth.js';

const SESSION_KEY = 'expense-tracker:sessions';

/**
 * Several Google accounts can be signed in at once.
 *   accounts: [{ email, name, picture, expired }]   (expired = needs Reconnect; cached data stays visible)
 *   status:   loading | idle | signingIn            (signingIn = a Google popup is open)
 * Access tokens live in memory + sessionStorage only (gone when the tab closes).
 */
export function useAuth() {
  const [accounts, setAccounts] = useState([]);
  const [status, setStatus] = useState('loading');
  const [error, setError] = useState(null);
  const accountsRef = useRef([]);
  const tokens = useRef({}); // email -> { accessToken, expiresAt }
  const refreshes = useRef({}); // email -> in-flight silent refresh (single-flight per account)
  const forceConsent = useRef(false);

  const persist = () =>
    sessionStorage.setItem(
      SESSION_KEY,
      JSON.stringify(accountsRef.current.map((a) => ({ ...a, ...tokens.current[a.email] }))),
    );
  const update = (fn) => {
    accountsRef.current = fn(accountsRef.current);
    setAccounts(accountsRef.current);
    persist();
  };
  const setExpired = (email, expired) =>
    update((list) => list.map((a) => (a.email === email ? { ...a, expired } : a)));

  const refresh = useCallback((email) => {
    if (!refreshes.current[email]) {
      refreshes.current[email] = requestToken({ prompt: 'none', loginHint: email })
        .then((tok) => {
          tokens.current[email] = tok;
          setExpired(email, false);
          return tok.accessToken;
        })
        .catch(() => {
          delete tokens.current[email];
          setExpired(email, true);
          throw new AuthError('session_expired', `${email}: session expired. Reconnect to keep syncing.`);
        })
        .finally(() => {
          delete refreshes.current[email];
        });
    }
    return refreshes.current[email];
  }, []);

  /** Passed to the Gmail client for one account. force=true after a 401. */
  const getToken = useCallback(
    async (email, force = false) => {
      const t = tokens.current[email];
      if (!force && t && t.expiresAt > Date.now()) return t.accessToken;
      return refresh(email);
    },
    [refresh],
  );

  // Restore this tab's accounts; silently refresh the ones whose token has run out.
  useEffect(() => {
    let saved = [];
    try {
      saved = JSON.parse(sessionStorage.getItem(SESSION_KEY) || '[]');
    } catch {
      /* corrupt -> start clean */
    }
    const list = saved
      .filter((a) => a?.email)
      .map(({ email, name, picture, accessToken, expiresAt }) => {
        const valid = accessToken && expiresAt > Date.now();
        if (valid) tokens.current[email] = { accessToken, expiresAt };
        return { email, name, picture, expired: !valid };
      });
    accountsRef.current = list;
    setAccounts(list);
    setStatus('idle');
    list.filter((a) => a.expired).forEach((a) => refresh(a.email).catch(() => {}));
  }, [refresh]);

  /** Add a new Google account, or (with hintEmail) reconnect an existing one. */
  const addAccount = useCallback(async (hintEmail) => {
    setError(null);
    setStatus('signingIn');
    try {
      // select_account always shows Google's chooser so you can pick a *different* account.
      // After a missing-scope failure, also force consent: Google may otherwise silently reuse the
      // earlier (Gmail-less) grant and we'd loop on the same error.
      const prompt = hintEmail ? (forceConsent.current ? 'consent' : '') : forceConsent.current ? 'select_account consent' : 'select_account';
      const tok = await requestToken({ prompt, loginHint: hintEmail });
      forceConsent.current = false;
      const info = await fetchUserInfo(tok.accessToken);
      tokens.current[info.email] = tok;
      const entry = { email: info.email, name: info.name, picture: info.picture, expired: false };
      update((list) =>
        list.some((a) => a.email === info.email) ? list.map((a) => (a.email === info.email ? entry : a)) : [...list, entry],
      );
    } catch (e) {
      if (e.code === 'missing_scope') forceConsent.current = true;
      setError(e.message);
    } finally {
      setStatus('idle');
    }
  }, []);

  const removeAccount = useCallback((email) => {
    if (tokens.current[email]) revokeToken(tokens.current[email].accessToken);
    delete tokens.current[email];
    update((list) => list.filter((a) => a.email !== email));
  }, []);

  const signOutAll = useCallback(() => {
    accountsRef.current.forEach((a) => tokens.current[a.email] && revokeToken(tokens.current[a.email].accessToken));
    tokens.current = {};
    update(() => []);
    setError(null);
  }, []);

  return {
    accounts,
    status,
    error,
    clearError: () => setError(null),
    addAccount,
    reconnect: addAccount, // reconnect(email)
    removeAccount,
    signOutAll,
    getToken,
  };
}
