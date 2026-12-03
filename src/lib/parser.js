// Pure parsing logic: raw Gmail message -> expense record (or null).
// No DOM / browser APIs, so it runs in the Web Worker, on the main thread, and in node tests.
import {
  VENDORS,
  RECEIVED,
  SOURCE,
  AMOUNT_PATTERNS,
  MERCHANT_PATTERNS,
  TRANSACTION_HINTS,
  PROMO_SUBJECT_PATTERNS,
  SKIP_SUBJECT_PATTERNS,
} from '../config.js';

const rx = (src, flags = 'i') => new RegExp(src, flags);
const rxList = (list, flags) => list.map((s) => rx(s, flags));

// Compile everything once per module load.
const vendors = VENDORS.map((v) => ({
  ...v,
  senderList: (v.senders || []).map((s) => s.toLowerCase()),
  keywordRes: rxList(v.keywords || []),
  excludeRes: rxList(v.exclude || []),
}));
const fallbackVendor = vendors.find((v) => v.fallback) ?? null;
const amountRes =rxList(AMOUNT_PATTERNS, 'gi'); // 'g' so matchAll can scan every occurrence
const merchantRes = rxList(MERCHANT_PATTERNS);
const hintRes = rxList(TRANSACTION_HINTS);
const promoRes = rxList(PROMO_SUBJECT_PATTERNS);
const skipRes = rxList(SKIP_SUBJECT_PATTERNS);
const recvRes = rxList(RECEIVED.patterns);
const recvOverrideRes = rxList(RECEIVED.overrides);
const sourceKeyRes = rxList(SOURCE.requireKeywords);
const sourceExcludeRes = rxList(SOURCE.exclude);

const anyMatch = (list, text) => list.some((r) => r.test(text));

// ---------------------------------------------------------------- body decoding

function b64urlToUtf8(data) {
  const bin = atob(data.replace(/-/g, '+').replace(/_/g, '/'));
  const bytes = Uint8Array.from(bin, (c) => c.charCodeAt(0));
  return new TextDecoder('utf-8').decode(bytes);
}

function collectParts(part, acc) {
  if (!part) return;
  const data = part.body?.data;
  if (data && part.mimeType === 'text/plain') acc.plain.push(b64urlToUtf8(data));
  else if (data && part.mimeType === 'text/html') acc.html.push(b64urlToUtf8(data));
  (part.parts || []).forEach((p) => collectParts(p, acc));
}

function htmlToText(html) {
  return html
    .replace(/<(style|script|head)[\s\S]*?<\/\1>/gi, ' ')
    .replace(/<(br|\/p|\/div|\/tr|\/li|\/h\d)\s*\/?>/gi, '\n')
    .replace(/<[^>]+>/g, ' ')
    .replace(/&nbsp;/gi, ' ')
    .replace(/&amp;/gi, '&')
    .replace(/&lt;/gi, '<')
    .replace(/&gt;/gi, '>')
    .replace(/&quot;/gi, '"')
    .replace(/&#x([0-9a-f]+);/gi, (_, h) => String.fromCodePoint(parseInt(h, 16)))
    .replace(/&#(\d+);/g, (_, d) => String.fromCodePoint(Number(d)));
}

function extractText(payload) {
  const acc = { plain: [], html: [] };
  collectParts(payload, acc);
  const text = acc.plain.length ? acc.plain.join('\n') : htmlToText(acc.html.join('\n'));
  return text.replace(/[ \t ]+/g, ' ').replace(/\n\s*\n+/g, '\n').slice(0, 60000);
}

const header = (payload, name) =>
  payload?.headers?.find((h) => h.name.toLowerCase() === name)?.value ?? '';

// ---------------------------------------------------------------- amount

function toNumber(raw) {
  const n = parseFloat(String(raw).replace(/,/g, ''));
  return Number.isFinite(n) && n > 0 && n < 1e8 ? n : null;
}

/** Walk AMOUNT_PATTERNS in priority order; first usable number wins. */
export function extractAmount(text) {
  for (const re of amountRes) {
    for (const m of text.matchAll(re)) {
      const n = toNumber(m[1]);
      if (n !== null) return n;
    }
  }
  return null;
}

// ---------------------------------------------------------------- merchant

const MONTHS = { jan: 0, feb: 1, mar: 2, apr: 3, may: 4, jun: 5, jul: 6, aug: 7, sep: 8, oct: 9, nov: 10, dec: 11 };

function cleanMerchant(name) {
  let s = name.replace(/@[a-z]+$/i, '').replace(/[\s.\-*]+$/g, '').replace(/\s+/g, ' ').trim();
  if (s && s === s.toUpperCase()) s = s.toLowerCase().replace(/\b\w/g, (c) => c.toUpperCase()); // AMAZON PAY -> Amazon Pay
  return s;
}

function senderName(from) {
  const display = from.match(/^\s*"?([^"<]+?)"?\s*</)?.[1];
  if (display) return display.trim();
  const domain = from.match(/@([\w-]+)/)?.[1];
  return domain || 'Unknown';
}

function extractMerchant(vendor, from, subject, text) {
  if (vendor.merchant) return vendor.merchant;
  for (const re of merchantRes) {
    const m = text.match(re) || subject.match(re);
    const name = m && cleanMerchant(m[1]);
    if (name && name.length >= 2) return name;
  }
  return senderName(from);
}

// ---------------------------------------------------------------- date

/** Fallback when the Date header is missing: "12-05-2026", "12/05/26", "12 May 2026". */
function dateFromBody(text) {
  let m = text.match(/\b(\d{1,2})[-\/. ]([a-z]{3})[a-z]*[-\/., ]+(\d{2,4})\b/i);
  if (m && MONTHS[m[2].toLowerCase()] !== undefined) return mk(m[3], MONTHS[m[2].toLowerCase()], m[1]);
  m = text.match(/\b(\d{1,2})[-\/](\d{1,2})[-\/](\d{2,4})\b/); // Indian order: dd-mm-yyyy
  if (m) return mk(m[3], Number(m[2]) - 1, m[1]);
  return null;
}
function mk(y, mo, d) {
  const year = y.length === 2 ? 2000 + Number(y) : Number(y);
  const t = new Date(year, mo, Number(d)).getTime();
  return Number.isFinite(t) ? t : null;
}

// ---------------------------------------------------------------- classification

function classify(from, subject, text) {
  const fromLc = from.toLowerCase();
  const hay = `${subject}\n${text}`;
  for (const v of vendors) {
    if (v.fallback) continue;
    if (anyMatch(v.excludeRes, hay)) continue;
    if (v.senderList.some((s) => fromLc.includes(s)) || anyMatch(v.keywordRes, hay)) return v;
  }
  return null; // not a tracked vendor
}

/**
 * Order number for dedupe. Amazon: 407-1234567-1234567 (3-7-7 digits). Others: "Order ID: ABC123456".
 * Needs 6+ chars with at least one digit so words like "order summary" never match.
 */
const ORDER_ID_RES = [/\b(\d{3}-\d{7}-\d{7})\b/, /\border\s*(?:id|no\.?|number|#)\s*[:#-]?\s*([A-Z0-9][A-Z0-9-]{5,24})\b/i];
function extractOrderId(text) {
  for (const re of ORDER_ID_RES) {
    const id = text.match(re)?.[1];
    if (id && /\d/.test(id)) return id.toUpperCase();
  }
  return null;
}

// ---------------------------------------------------------------- public API

/** Returns { expense } or { skip: 'reason' } so the UI can explain why an email is missing. */
export function evaluate(raw) {
  const payload = raw.payload;
  const from = header(payload, 'from');
  const subject = header(payload, 'subject');
  if (anyMatch(skipRes, subject)) return { skip: 'OTP / verification mail' };

  const text = extractText(payload);
  const snippet = raw.snippet || text.slice(0, 160);

  // Must look like a transaction. Promo subjects need a transaction hint in the subject itself.
  const hintHay = `${subject}\n${snippet}\n${text.slice(0, 4000)}`;
  if (!anyMatch(hintRes, hintHay)) return { skip: 'No transaction keyword (see TRANSACTION_HINTS)' };
  if (anyMatch(promoRes, subject) && !anyMatch(hintRes, subject)) return { skip: 'Looks promotional' };

  const amount = extractAmount(`${subject}\n${text}`);
  if (amount === null) return { skip: 'No ₹ amount found (see AMOUNT_PATTERNS)' };

  // Money coming IN (credit / refund) is not an expense. Checked on the top of the mail only.
  const head = `${subject}\n${text.slice(0, 1500)}`;
  if (anyMatch(recvRes, head) && !anyMatch(recvOverrideRes, head)) return { skip: 'Money received (not an expense)' };

  // Source rule (see SOURCE in config.js): only HDFC debit alerts count when enabled.
  if (SOURCE.enabled) {
    const fromLc = from.toLowerCase();
    const fromBank = SOURCE.senders.some((s) => fromLc.includes(s));
    if (!fromBank || !anyMatch(sourceKeyRes, head) || anyMatch(sourceExcludeRes, head)) {
      return { skip: SOURCE.skipReason };
    }
  }

  // A bank debit that names none of the tracked vendors still counts, as "Other" (see VENDORS).
  // Only while SOURCE is on: that's what guarantees it really is a bank debit alert.
  const vendor = classify(from, subject, text) ?? (SOURCE.enabled ? fallbackVendor : null);
  if (!vendor) return { skip: 'Not one of your tracked vendors (see VENDORS)' };
  if (vendor.ignore) return { skip: `Ignored category: ${vendor.label}` };

  const date =
    Date.parse(header(payload, 'date')) || dateFromBody(text) || Number(raw.internalDate) || Date.now();
  const orderId = extractOrderId(`${subject}\n${text}`);
  return {
    expense: {
      id: raw.id,
      threadId: raw.threadId,
      date,
      amount,
      merchant: extractMerchant(vendor, from, subject, text),
      category: vendor.id,
      // Same order = one expense, even if Amazon/Flipkart email "placed", "shipped" and "delivered".
      orderKey: orderId ? `${vendor.id}:${orderId}` : null,
      subject,
      snippet: snippet.slice(0, 200),
    },
  };
}

export const parseMessage = (raw) => evaluate(raw).expense ?? null;

export function parseBatch(messages) {
  const expenses = [];
  const skipped = [];
  for (const m of messages) {
    try {
      const r = evaluate(m);
      if (r.expense) expenses.push(r.expense);
      else {
        skipped.push({
          id: m.id,
          date: Number(m.internalDate) || 0,
          subject: header(m.payload, 'subject').slice(0, 120),
          from: header(m.payload, 'from').slice(0, 80),
          reason: r.skip,
        });
      }
    } catch {
      skipped.push({ id: m.id, date: 0, subject: '(unreadable)', from: '', reason: 'Parser error' });
    }
  }
  return { expenses, skipped };
}
