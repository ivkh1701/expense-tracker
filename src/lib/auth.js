// Google Identity Services (GIS) token flow — runs entirely in the browser, no backend.
// Implicit flow means: access token only (1 h), no refresh token. "Refresh" = silently
// re-requesting a token with prompt:'none'; if Google needs interaction we surface a
// "Reconnect" button instead (a click is a user gesture, so popups aren't blocked).
import { CONFIG } from '../config.js';

export class AuthError extends Error {
  constructor(code, message) {
    super(message);
    this.name = 'AuthError';
    this.code = code;
  }
}

// Map GIS / OAuth error codes to messages a human can act on.
const MESSAGES = {
  popup_failed_to_open: 'The sign-in popup was blocked by your browser. Allow popups for this site and try again.',
  popup_closed: 'The sign-in window was closed before sign-in finished.',
  access_denied: 'Access denied. This app needs read-only Gmail access to find your expense emails.',
  missing_scope: 'Gmail permission was not granted. Sign in again and keep the "View your email messages" box ticked.',
  interaction_required: 'Google needs you to sign in again.',
  consent_required: 'Google needs you to re-approve access.',
  login_required: 'Google needs you to sign in again.',
  invalid_client: 'The OAuth Client ID is invalid. Check the value in src/config.js or .env.',
  invalid_request: 'Google rejected the request. Check that this site\'s origin is listed under "Authorized JavaScript origins" for your Client ID.',
  idpiframe_initialization_failed: 'Google sign-in could not start (third-party cookies or origin mismatch).',
  script_blocked: 'Could not load Google sign-in. Check your connection or disable any ad-blocker for this site.',
};

function toAuthError(code, detail) {
  const message = MESSAGES[code] || `Sign-in failed (${code || 'unknown error'})${detail ? `: ${detail}` : ''}.`;
  return new AuthError(code || 'unknown', message);
}

export const isClientIdConfigured = () => !CONFIG.clientId.startsWith('PASTE_YOUR_CLIENT_ID');

let gisPromise = null;
function loadGis() {
  if (!gisPromise) {
    gisPromise = new Promise((resolve, reject) => {
      if (window.google?.accounts?.oauth2) return resolve();
      const s = document.createElement('script');
      s.src = 'https://accounts.google.com/gsi/client';
      s.async = true;
      s.onload = () => resolve();
      s.onerror = () => {
        gisPromise = null; // allow retry
        reject(toAuthError('script_blocked'));
      };
      document.head.appendChild(s);
    });
  }
  return gisPromise;
}

/**
 * Request an access token.
 * @param {{prompt?: ''|'none'|'consent'|'select_account', loginHint?: string}} opts
 * @returns {Promise<{accessToken: string, expiresAt: number}>}
 */
export async function requestToken({ prompt = '', loginHint } = {}) {
  if (!isClientIdConfigured()) throw new AuthError('no_client_id', 'No Google Client ID configured. See README step 5.');
  await loadGis();
  const oauth2 = window.google.accounts.oauth2;
  return new Promise((resolve, reject) => {
    const client = oauth2.initTokenClient({
      client_id: CONFIG.clientId,
      scope: CONFIG.scopes.join(' '),
      prompt,
      login_hint: loginHint,
      callback: (resp) => {
        if (resp.error) return reject(toAuthError(resp.error, resp.error_description));
        // Users can untick the Gmail checkbox on the consent screen (granular consent).
        if (!oauth2.hasGrantedAllScopes(resp, ...CONFIG.scopes)) return reject(toAuthError('missing_scope'));
        resolve({ accessToken: resp.access_token, expiresAt: Date.now() + (Number(resp.expires_in) - 60) * 1000 });
      },
      // Fires for popup blocked / popup closed / non-OAuth failures.
      error_callback: (err) => reject(toAuthError(err?.type, err?.message)),
    });
    client.requestAccessToken();
  });
}

export async function fetchUserInfo(accessToken) {
  const res = await fetch('https://www.googleapis.com/oauth2/v3/userinfo', {
    headers: { Authorization: `Bearer ${accessToken}` },
  });
  if (!res.ok) throw new AuthError('userinfo_failed', `Could not load your Google profile (HTTP ${res.status}).`);
  const { email, name, picture } = await res.json();
  return { email, name: name || email, picture };
}

export function revokeToken(accessToken) {
  try {
    window.google?.accounts?.oauth2?.revoke(accessToken, () => {});
  } catch {
    /* best effort */
  }
}
