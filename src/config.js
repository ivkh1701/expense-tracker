// =============================================================================
//  EXPENSE TRACKER — CONFIG  (the only file you normally need to edit)
// =============================================================================
//  1. Paste your Google OAuth Client ID below (or set VITE_GOOGLE_CLIENT_ID in .env)
//  2. Add / edit vendors in VENDORS
//  3. Tune the regexes in AMOUNT_PATTERNS / MERCHANT_PATTERNS if a bank format is missed
//
//  All regexes are written as plain strings and compiled case-insensitively by
//  src/lib/parser.js. String.raw is used so you don't have to double-escape "\".
// =============================================================================

export const CONFIG = {
  // ---- PASTE YOUR CLIENT ID HERE -------------------------------------------
  clientId:
    import.meta.env?.VITE_GOOGLE_CLIENT_ID ||
    'PASTE_YOUR_CLIENT_ID_HERE.apps.googleusercontent.com',

  // Minimum scopes: read-only Gmail + identity for the header.
  scopes: [
    'https://www.googleapis.com/auth/gmail.readonly',
    'https://www.googleapis.com/auth/userinfo.email',
    'https://www.googleapis.com/auth/userinfo.profile',
  ],

  initialFetchDays: 180, // first login fetches this far back
  fetchConcurrency: 5, // max parallel users.messages.get calls
  chunkSize: 10, // messages fetched -> parsed -> shown per chunk; small = counts update live (~1s)
  persistEveryChunks: 5, // localStorage is rewritten every N chunks (and at the end), not every chunk
  maxMessages: 2000, // safety cap per sync (relevant for "All time")
  allTimeFrom: '2012-01-01', // "All time" never reaches further back than this
};

// -----------------------------------------------------------------------------
//  VENDORS — the ONLY things tracked. An email must match one of these (and have an
//  amount) to appear; everything else is dropped (and listed under "Skipped emails").
//
//  id        stable key (stored in cache — don't rename once you have data)
//  label     shown in UI
//  color     chart / badge colour
//  merchant  name shown in the list
//  senders   substrings matched against the From header (name or address).
//            A match here is enough to claim the email. Also used in the Gmail search.
//  keywords  regex sources tested against subject + body. A match claims the email, so a bank or
//            UPI mail saying "paid to Blinkit" counts even though Blinkit didn't send it.
//  exclude   regex sources — if any match, this vendor does NOT claim the email.
//  search    Gmail search terms (not used for matching): phrases are quoted words OR-ed into the query.
//
//  To add BigBasket, paste one more entry below:
//    { id: 'bigbasket', label: 'BigBasket', color: '#84c225', merchant: 'BigBasket',
//      senders: ['bigbasket'], keywords: [String.raw`bigbasket`], search: { phrases: ['bigbasket'] } },
//  That's it — the Gmail query, parser, chips and chart all pick it up.
// -----------------------------------------------------------------------------
export const VENDORS = [
  {
    id: 'swiggy', label: 'Swiggy', color: '#ff8a3d', merchant: 'Swiggy',
    // "Bundl Technologies" is Swiggy's legal name — it's what some UPI / bank alerts show.
    senders: ['swiggy'], keywords: [String.raw`swiggy`, String.raw`instamart`, String.raw`bundl\s+tech`], search: { phrases: ['swiggy'] },
  },
  {
    id: 'zomato', label: 'Zomato', color: '#ff4d5e', merchant: 'Zomato',
    senders: ['zomato'], keywords: [String.raw`zomato`], search: { phrases: ['zomato'] },
  },
  {
    id: 'zepto', label: 'Zepto', color: '#b57cff', merchant: 'Zepto',
    senders: ['zepto'], keywords: [String.raw`zepto`], search: { phrases: ['zepto'] },
  },
  {
    id: 'blinkit', label: 'Blinkit', color: '#ffd23f', merchant: 'Blinkit',
    // "Blink Commerce" is Blinkit's legal name (shows up in some bank alerts).
    senders: ['blinkit', 'grofers'], keywords: [String.raw`blink\s?it`, String.raw`grofers`, String.raw`blink\s+commerce`],
    search: { phrases: ['blinkit', 'grofers'] },
  },
  {
    id: 'amazon', label: 'Amazon', color: '#2dd4bf', merchant: 'Amazon',
    senders: ['amazon'], keywords: [String.raw`amazon`],
    exclude: [String.raw`amazon\s+web\s+services`, String.raw`\baws\b`], // AWS invoices aren't shopping
    search: { phrases: ['amazon'] },
  },
  {
    id: 'flipkart', label: 'Flipkart', color: '#5b8cff', merchant: 'Flipkart',
    senders: ['flipkart'], keywords: [String.raw`flipkart`], search: { phrases: ['flipkart'] },
  },
  // Catch-all for bank debits that name none of the vendors above (only used while SOURCE.enabled).
  // Remove this entry to show only the six vendors again.
  { id: 'other', label: 'Other', color: '#94a3b8', merchant: null, senders: [], keywords: [], fallback: true },
];

// -----------------------------------------------------------------------------
//  SOURCE — which emails are allowed to become expenses at all.
//  With enabled: true, ONLY bank debit alerts count: the email must come from one of `senders`,
//  say "debited" (requireKeywords), not be a credit-card alert (exclude), AND name one of the
//  VENDORS above (e.g. "debited ... to VPA swiggy@icici"). The vendors' own order emails are ignored,
//  so each purchase is counted once, at the amount that actually left your account.
//  Set enabled: false to go back to "any email from / about a tracked vendor".
// -----------------------------------------------------------------------------
export const SOURCE = {
  enabled: true,
  // Substrings of the From header (also the tokens of the Gmail `from:` search). Add your bank here
  // if its alerts are missing: open one alert in Gmail, "Show original", and copy a part of the From domain.
  senders: [
    'hdfcbank', 'icicibank', 'sbi', 'axisbank', 'kotak', 'pnb', 'bankofbaroda', 'canarabank',
    'unionbankofindia', 'idfcfirstbank', 'yesbank', 'indusind', 'federalbank', 'bandhanbank',
    'rblbank', 'aubank', 'indianbank', 'bankofindia', 'centralbank', 'idbibank', 'southindianbank',
    'kvb', 'ucobank', 'citibank', 'hsbc', 'sc.com', 'paytmbank', 'airtel',
  ],
  // Most banks say "debited"; Kotak UPI alerts say "Sent Rs.500 from Kotak Bank AC ...".
  requireKeywords: [String.raw`\b(?:debited|deducted)\b`, String.raw`\bsent\s+(?:rs\.?|inr|₹)`],
  // Gmail phrases OR-ed together next to the sender list (keep in step with requireKeywords).
  searchPhrases: ['debited', 'deducted', 'sent rs'],
  exclude: [String.raw`credit\s*card`],
  skipReason: 'Not a bank debit alert for a tracked vendor',
};

// -----------------------------------------------------------------------------
//  INCOMING MONEY — credits and refunds are NOT expenses, so they're dropped.
//  patterns    regexes tested on subject + first 1500 chars of body. A match = money came in.
//  overrides   if one of these ALSO matches, it's an outgoing payment that merely mentions a credit
//              (e.g. "debited from your a/c ... beneficiary credited") and is treated as normal.
// -----------------------------------------------------------------------------
export const RECEIVED = {
  patterns: [
    String.raw`\bcredited\b`,
    String.raw`\b(?:money|payment|amount)\s+received`,
    String.raw`\breceived\s+from\b`,
    String.raw`\brefund(?:ed)?\b`,
    String.raw`\breversal\b`,
  ],
  overrides: [String.raw`\bdebited\b`, String.raw`\bdeducted\b`, String.raw`\bspent\b`, String.raw`\bwithdrawn\b`],
};

// -----------------------------------------------------------------------------
//  AMOUNT PATTERNS — tried in order, first pattern with a usable number wins.
//  Each pattern has ONE capture group: the number. Indian grouping (1,23,456.78)
//  is fine; commas are stripped before parseFloat.
// -----------------------------------------------------------------------------
const CUR = String.raw`(?:₹|\b(?:rs\.?|inr))\s*`; // ₹ | Rs | Rs. | INR
const NUM = String.raw`(\d[\d,]*(?:\.\d{1,2})?)`; // 1234 | 1,234.50 | 1,23,456.78

export const AMOUNT_PATTERNS = [
  // 1. Explicit totals — beats "Item total ₹300" in food-delivery receipts.
  String.raw`(?:grand\s*total|bill\s*total|order\s*total|total\s*(?:paid|amount|payable|bill)|amount\s*(?:paid|payable|debited|charged)|paid)[\s:\-–|]*${CUR}${NUM}`,
  // 2. Verb followed by currency: "debited with INR 500", "purchase of Rs. 99"
  String.raw`(?:spent|debited|deducted|credited|withdrawn|charged|refund(?:ed)?|payment\s+of|transaction\s+of|purchase\s+of)\s*(?:by|for|of|with|:|-)?\s*${CUR}${NUM}`,
  // 2b. SBI-style, no currency symbol at all: "debited by 899.0". Needs by/with/for/of right after
  //     "debited" so "debited from account 1234" can't match the account number.
  String.raw`\b(?:debited|deducted)\s+(?:by|with|for|of)\s+(?:${CUR})?${NUM}`,
  // 3. "Amount: 499.00" — currency symbol optional
  String.raw`\bamount\s*[:\-]\s*(?:${CUR})?${NUM}`,
  // 4. Any currency-prefixed number: "Rs.500 spent on...", "₹1234"
  String.raw`${CUR}${NUM}`,
];

// -----------------------------------------------------------------------------
//  MERCHANT PATTERNS — only used when a vendor has `merchant: null` (cards).
//  Capture group 1 = merchant name. First pattern that matches wins.
//  Falls back to the sender's display name.
// -----------------------------------------------------------------------------
const NAME = String.raw`([A-Za-z][A-Za-z0-9&.'*@\- ]{1,38}?)`;
const END = String.raw`(?=\s+on\s|\s+(?:via|using|ref|txn|upi|from)\b|[.,;]|\s*$)`;
export const MERCHANT_PATTERNS = [
  String.raw`\bto\s+VPA\s+${NAME}${END}`, // UPI: "to VPA swiggy@icici"
  String.raw`\b(?:towards|info:?)\s+${NAME}${END}`, // "towards NETFLIX"
  String.raw`\bat\s+${NAME}${END}`, // "...ending 1234 at AMAZON on 12-05-2026"
];

// -----------------------------------------------------------------------------
//  FILTERS — decide whether an email is a real transaction.
//  An email is KEPT only if it has an amount AND a transaction hint, AND is not
//  (promo subject without a transaction hint in the subject) AND not skipped.
// -----------------------------------------------------------------------------
export const TRANSACTION_HINTS = [
  String.raw`order\s*(?:id|no|#|number|summary|confirm|placed|delivered)`,
  String.raw`\b(?:invoice|receipt|bill|payment|paid|transaction|debited|deducted|credited|received|refund|refunded|spent|withdrawn|purchase)\b`,
  String.raw`\btotal\b`,
];
export const PROMO_SUBJECT_PATTERNS = [
  String.raw`\d+\s*%\s*off`,
  String.raw`\b(?:flat|upto|up\s+to)\b.*\boff\b`,
  String.raw`\b(?:coupon|offer|deal|sale|discount|voucher|win)\b`,
];
export const SKIP_SUBJECT_PATTERNS = [
  String.raw`\botp\b`,
  String.raw`one[\s-]*time\s*password`,
  String.raw`verification\s*code`,
];
