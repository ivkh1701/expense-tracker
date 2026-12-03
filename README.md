# Expense Tracker

A single-page app that reads your expense emails from Gmail for Swiggy, Zomato, Zepto, Blinkit, Amazon and Flipkart, extracts amount / merchant / date, and shows them by vendor with date filtering. Only these vendors are tracked, and only expenses (credits and refunds are dropped).

**Privacy:** 100% client-side. Gmail is called straight from your browser with a read-only token. Email bodies are parsed in a Web Worker and discarded; only the parsed record (merchant, amount, date, subject, 200-char snippet) is cached in `localStorage`. No backend, no third-party servers (apart from Google's own sign-in script and APIs).

Stack: React 18 + Vite, Tailwind CSS v4, Recharts, Google Identity Services.

## Project structure

```
expense-tracker/
├── .env.example            # VITE_GOOGLE_CLIENT_ID=
├── index.html
├── vite.config.js
├── tests/parser.test.js    # `npm test` — parser sanity checks
└── src/
    ├── config.js           # ★ Client ID + VENDORS + all regexes (edit this)
    ├── main.jsx / App.jsx / index.css
    ├── lib/
    │   ├── parser.js       # raw Gmail message -> expense (pure, runs in worker)
    │   ├── parseClient.js  # worker wrapper (+ inline fallback)
    │   ├── gmail.js        # list/get, query builder, retry/backoff, 5-way concurrency
    │   ├── auth.js         # GIS token flow + OAuth error messages
    │   ├── storage.js      # localStorage cache keyed by email
    │   ├── dates.js        # presets + custom range
    │   └── format.js       # ₹1,23,456.78 formatting (en-IN)
    ├── workers/parse.worker.js
    ├── hooks/useAuth.js    # sign-in, silent refresh, expiry/revocation
    ├── hooks/useExpenses.js# cache hydrate, incremental sync, on-demand range fetch
    └── components/         # SignIn, Header, FilterBar, SummaryCards, CategoryDonut,
                            # CategoryChips, ExpenseList, Banner, Dashboard
```

## Setup

### 1. Create a Google Cloud project
1. Go to <https://console.cloud.google.com/> → project picker → **New Project** → name it e.g. "Expense Tracker".

### 2. Enable the Gmail API
**APIs & Services → Library → Gmail API → Enable.**

### 3. Configure the OAuth consent screen
**APIs & Services → OAuth consent screen** (Google Auth Platform → Branding/Audience in newer consoles):
1. User type: **External**. Fill in app name and your email.
2. **Scopes** → add:
   - `.../auth/gmail.readonly`
   - `.../auth/userinfo.email`
   - `.../auth/userinfo.profile`
3. **Test users** → add your own Gmail address.

> The app stays in *Testing* mode, which is fine for personal use. `gmail.readonly` is a restricted scope, so publishing to everyone requires Google verification — you don't need that for yourself. In Testing mode Google may re-prompt consent periodically.

### 4. Create the OAuth Client ID
**APIs & Services → Credentials → Create credentials → OAuth client ID**
- Application type: **Web application**
- **Authorized JavaScript origins:** `http://localhost:5173` (and your production origin if you deploy, e.g. `https://you.github.io`). Origins only: no path, no trailing slash.
- No redirect URI is needed (token flow uses a popup).
- Copy the **Client ID** (`xxxx.apps.googleusercontent.com`).

### 5. Paste the Client ID
Either edit `src/config.js`:
```js
clientId: 'xxxx.apps.googleusercontent.com',
```
or `cp .env.example .env` and set `VITE_GOOGLE_CLIENT_ID=...`. Restart the dev server after changing `.env`.

### 6. Run
```bash
npm install
npm run dev      # http://localhost:5173
npm test         # parser tests
npm run build    # static files in dist/
```
Click **Sign in with Google**. First login fetches the last 180 days.

## How it behaves

- **Sync:** `users.messages.list` with a query built from `VENDORS`, then `users.messages.get` with at most 5 requests in flight (429/5xx are retried with backoff). Fetched in chunks of 50: fetch → parse in worker → merge → save, so the list fills progressively.
- **Dedup:** every processed message ID (kept *or* skipped) is remembered; Refresh and re-login only download unseen messages.
- **Date filter:** changing the preset re-filters client-side. Only if the range reaches back further than what's synced (e.g. All time, or a custom start date older than 6 months) does it fetch the missing older slice. "All time" is capped at 2000 messages per sync (`CONFIG.maxMessages`).
- **Auth:** GIS token flow gives a 1-hour access token and **no refresh token**. When it expires (or Gmail returns 401) the app silently requests a new one; if Google needs interaction or access was revoked, a **Reconnect** banner appears and your cached data stays visible. The token lives in `sessionStorage` (gone when the tab closes). Log out revokes the token but keeps the cached expenses on this device.
- **OAuth errors shown inline:** popup blocked, popup closed, access denied, missing Gmail scope (granular consent), bad Client ID / origin mismatch, blocked Google script, Gmail API not enabled.

## Multiple Gmail accounts

Click the account button in the header, then **+ Add Gmail account**. Each account signs in separately, syncs on its own, and is cached on its own; the dashboard merges them (totals, ring and list). When two or more are connected, an account filter appears above the date filter, and each row shows which account it came from.

- **Every account must be a Test user** (step 3 above) while the app is in Testing mode, otherwise Google blocks it with `access_denied`.
- Tokens last an hour. An account whose session runs out gets a **Reconnect** banner and keeps its cached data; other accounts keep syncing.
- **Remove** signs that account out and revokes its token. Its cached expenses stay in this browser's localStorage (clear them with the reset snippet below).
- Accounts are remembered per browser tab (sessionStorage), so a new tab asks you to sign in again.
- Gmail calls from all accounts share one request throttle (~12/s), so syncing two accounts at once takes about twice as long as one.

## Adding a vendor (e.g. BigBasket)

Everything lives in `src/config.js`. Add one entry to the `VENDORS` array (only vendors listed there are tracked):

```js
{ id: 'bigbasket', label: 'BigBasket', color: '#84c225', merchant: 'BigBasket',
  senders: ['bigbasket'], keywords: ['bigbasket'], search: { phrases: ['bigbasket'] } },
```

That's all: the Gmail search query, parser, category chip, chart colour and badge pick it up. Existing cached data is not re-parsed — press Refresh after clearing the cache (below) to re-evaluate old emails.

### How the regexes work

| Config | Purpose |
|---|---|
| `VENDORS[].senders` | Substrings of the **From** header. A match claims the email. Also used in the Gmail `from:(…)` search. |
| `VENDORS[].keywords` | Regex sources tested on subject + body (e.g. `credit\s*card`). A match claims the email. |
| `VENDORS[].exclude` | If any matches, the vendor does **not** claim the email (stops "debited from a/c" bank alerts being counted as credit card). |
| `VENDORS[].search` | Extra Gmail search terms only (`from`, `phrases`). |
| `AMOUNT_PATTERNS` | Tried in priority order: (1) explicit totals — "Grand Total ₹350" beats "Item total ₹300"; (2) verb + currency — "debited with INR 500"; (3) "Amount: 499.00"; (4) any `₹ / Rs. / INR` number. One capture group = the number; commas are stripped, so `₹1,23,456.78` → `123456.78`. |
| `MERCHANT_PATTERNS` | Only for vendors with `merchant: null`. Group 1 = merchant: `to VPA x`, `towards x`, `at x on …`. Falls back to the sender's display name. |
| `TRANSACTION_HINTS` | An email needs at least one of these (order id, receipt, debited, spent…) to count as a transaction. |
| `PROMO_SUBJECT_PATTERNS` | "50% off", "coupon", "offer"… skipped unless the subject also has a transaction hint. |
| `SKIP_SUBJECT_PATTERNS` | OTP / verification-code mails are always skipped. |

If a bank's alert isn't parsed, open the email, copy the sentence with the amount, and add a pattern to `AMOUNT_PATTERNS` / `MERCHANT_PATTERNS`, then add a case to `tests/parser.test.js` and run `npm test`.

### Reset the cache
In DevTools console: `Object.keys(localStorage).filter(k=>k.startsWith('expense-tracker:')).forEach(k=>localStorage.removeItem(k))`, then reload.

## Known limits

- Amounts are extracted heuristically; a few emails will pick the wrong number (e.g. a refund or a fee). Use **View email** to verify.
- Everything is treated as INR; foreign-currency card alerts ("USD 10") are not recognised.
- `localStorage` is ~5 MB; thousands of records fit, but if the browser refuses to save you'll just re-sync next time.
