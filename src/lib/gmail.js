// Thin Gmail REST client. `getToken(force)` is injected so this module knows nothing about OAuth.
import { CONFIG, SOURCE, VENDORS } from '../config.js';

const BASE = 'https://gmail.googleapis.com/gmail/v1/users/me';
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

export class GmailError extends Error {
  constructor(status, message, fatal = false) {
    super(message);
    this.name = 'GmailError';
    this.status = status;
    this.fatal = fatal; // fatal = retrying other messages is pointless (auth / API disabled)
  }
}

async function errorFrom(res) {
  let reason = '';
  let message = `Gmail API error (HTTP ${res.status})`;
  try {
    const body = await res.json();
    message = body.error?.message || message;
    reason = body.error?.errors?.[0]?.reason || body.error?.status || '';
  } catch {
    /* non-JSON body */
  }
  return { message, reason };
}

// Gmail quota: 6000 units/min/user; messages.get and messages.list cost 5 units each (=1200 calls/min).
// Space calls ~85ms apart (~700/min) so a big first sync stays comfortably under it.
const MIN_GAP_MS = 85;
const BACKOFF_MS = [2000, 5000, 15000, 30000, 60000]; // quota window is a minute, so back off long
let nextSlot = 0; // shared across all parallel workers
let pausedUntil = 0; // set when Gmail says "slow down"; every worker honours it

async function throttle() {
  const now = Date.now();
  const slot = Math.max(now, nextSlot, pausedUntil);
  nextSlot = slot + MIN_GAP_MS;
  if (slot > now) await sleep(slot - now);
}

async function gmailFetch(path, getToken) {
  let token = await getToken(false);
  let refreshed = false;
  for (let attempt = 0; attempt <= BACKOFF_MS.length; attempt++) {
    await throttle();
    const res = await fetch(BASE + path, { headers: { Authorization: `Bearer ${token}` } });
    if (res.ok) return res.json();

    if (res.status === 401 && !refreshed) {
      refreshed = true;
      token = await getToken(true); // expired or revoked -> silent refresh, else AuthError
      continue;
    }
    const { message, reason } = await errorFrom(res);
    const rateLimited = res.status === 429 || (res.status === 403 && /rateLimit/i.test(reason));
    if ((rateLimited || res.status >= 500) && attempt < BACKOFF_MS.length) {
      const wait = BACKOFF_MS[attempt] + Math.random() * 500;
      pausedUntil = Math.max(pausedUntil, Date.now() + wait); // pause ALL workers, not just this one
      continue; // throttle() at the top of the loop does the waiting
    }
    if (rateLimited) break; // retries exhausted -> friendly 429 message below
    if (res.status === 401) throw new GmailError(401, 'Gmail rejected your session. Please reconnect.', true);
    if (res.status === 403) {
      const hint = /has not been used|disabled/i.test(message)
        ? 'The Gmail API is not enabled for your Google Cloud project (README step 2).'
        : 'Gmail denied access. Make sure you granted read-only Gmail access and are listed as a test user.';
      throw new GmailError(403, `${hint} (${message})`, true);
    }
    throw new GmailError(res.status, message);
  }
  throw new GmailError(429, 'Gmail is rate-limiting requests. Try again in a minute.');
}

/** Build the Gmail search from VENDORS so adding a vendor in config.js updates the query too. */
export function buildQuery(fromMs, toMs) {
  if (SOURCE.enabled) {
    const phrases = SOURCE.searchPhrases.map((p) => `"${p}"`).join(' OR ');
    return withDates(`from:(${SOURCE.senders.join(' OR ')}) (${phrases})`, fromMs, toMs);
  }
  const active = VENDORS.filter((v) => !v.ignore);
  const froms = [...new Set(active.flatMap((v) => [...(v.senders || []), ...(v.search?.from || [])]))];
  const phrases = [...new Set(active.flatMap((v) => v.search?.phrases || []))];
  const terms = [`from:(${froms.join(' OR ')})`, ...phrases.map((p) => `"${p}"`)];
  return withDates(`(${terms.join(' OR ')})`, fromMs, toMs);
}

function withDates(q, fromMs, toMs) {
  const parts = [q];
  if (fromMs != null) parts.push(`after:${Math.floor(fromMs / 1000)}`);
  if (toMs != null) parts.push(`before:${Math.ceil(toMs / 1000)}`);
  return parts.join(' ');
}

export async function listMessageIds({ from, to, getToken }) {
  const q = buildQuery(from, to);
  const ids = [];
  let pageToken = '';
  do {
    const params = new URLSearchParams({ q, maxResults: '500' });
    if (pageToken) params.set('pageToken', pageToken);
    const data = await gmailFetch(`/messages?${params}`, getToken);
    (data.messages || []).forEach((m) => ids.push(m.id));
    pageToken = data.nextPageToken || '';
  } while (pageToken && ids.length < CONFIG.maxMessages);
  return ids.slice(0, CONFIG.maxMessages);
}

export const getMessage = (id, getToken) => gmailFetch(`/messages/${id}?format=full`, getToken);

/** Run `fn` over `items` with at most `limit` in flight. */
export async function mapLimit(items, limit, fn) {
  let next = 0;
  const worker = async () => {
    while (next < items.length) {
      const i = next++;
      await fn(items[i], i);
    }
  };
  await Promise.all(Array.from({ length: Math.min(limit, items.length) }, worker));
}

export const gmailUrl = (messageId, email) =>
  `https://mail.google.com/mail/?authuser=${encodeURIComponent(email)}#all/${messageId}`;
