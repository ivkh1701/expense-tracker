// Default config: only HDFC Bank debit alerts that name a tracked vendor become expenses.
import test from 'node:test';
import assert from 'node:assert/strict';
import { parseMessage } from '../src/lib/parser.js';
import { SOURCE } from '../src/config.js';
import { buildQuery } from '../src/lib/gmail.js';

const b64 = (s) => Buffer.from(s, 'utf8').toString('base64url');
const msg = (id, { from, subject, body }) => ({
  id,
  threadId: id,
  snippet: body.slice(0, 100),
  payload: {
    mimeType: 'text/plain',
    headers: [
      { name: 'From', value: from },
      { name: 'Subject', value: subject },
      { name: 'Date', value: 'Tue, 12 May 2026 10:30:00 +0530' },
    ],
    body: { data: b64(body) },
  },
});
const HDFC = 'HDFC Bank InstaAlerts <alerts@hdfcbank.net>';

test('source rule is on by default', () => assert.equal(SOURCE.enabled, true));

test('HDFC debit alert to each tracked vendor is counted at the debited amount', () => {
  for (const [handle, id] of [
    ['swiggy@icici', 'swiggy'], ['zomato@hdfcbank', 'zomato'], ['ZEPTO MARKETPLACE', 'zepto'],
    ['BLINKIT', 'blinkit'], ['AMAZON PAY INDIA', 'amazon'], ['flipkart@axisbank', 'flipkart'],
  ]) {
    const e = parseMessage(
      msg(id, {
        from: HDFC,
        subject: 'You have done a UPI txn. Check details!',
        body: `Dear Customer, Rs.1,234.50 has been debited from account 1234 to VPA ${handle} on 12-05-26. Your UPI transaction reference number is 1234567890.`,
      }),
    );
    assert.equal(e?.category, id, handle);
    assert.equal(e.amount, 1234.5);
  }
});

test("the vendor's own order email is ignored (only the bank debit counts)", () => {
  const e = parseMessage(
    msg('o1', { from: 'Swiggy <noreply@swiggy.com>', subject: 'Your Swiggy order was delivered', body: 'Order ID 123456\nGrand Total ₹350' }),
  );
  assert.equal(e, null);
});

test('a bank debit to anyone else is an "Other" expense', () => {
  const e = parseMessage(msg('o2', { from: HDFC, subject: 'UPI txn', body: 'Rs.500.00 has been debited from account 1234 to VPA ramesh@okaxis on 12-05-26.' }));
  assert.equal(e.category, 'other');
  assert.equal(e.amount, 500);
  assert.equal(e.merchant, 'ramesh');

  // any bank, and "deducted" wording, and no merchant at all -> falls back to the bank's name
  const d = parseMessage(msg('o3', { from: 'Canara Bank <alerts@canarabank.com>', subject: 'Alert', body: 'Rs 1,250.00 has been deducted from your account XX1234 on 12-05-26.' }));
  assert.equal(d.category, 'other');
  assert.equal(d.amount, 1250);
  assert.equal(d.merchant, 'Canara Bank');
});

test('credits and credit-card alerts are still ignored', () => {
  assert.equal(parseMessage(msg('d1', { from: HDFC, subject: 'Credit alert', body: 'Rs. 900.00 credited to a/c XX1234 from VPA ramesh@okaxis.' })), null);
  assert.equal(parseMessage(msg('d2', { from: HDFC, subject: 'Credit alert', body: 'Rs. 500.00 credited to a/c XX1234 from VPA swiggy@icici.' })), null);
  assert.equal(
    parseMessage(msg('d3', { from: HDFC, subject: 'Transaction alert', body: 'Rs. 500.00 is debited from your HDFC Bank Credit Card ending 1234 towards SWIGGY on 12-05-2026.' })),
    null,
  );
  // same text from a sender that isn't a bank
  assert.equal(parseMessage(msg('d4', { from: 'alerts@randomshop.com', subject: 'UPI txn', body: 'Rs.500.00 debited from account 1234 to VPA swiggy@icici.' })), null);
});

test('other Indian banks work too (ICICI, SBI, Axis, Kotak "Sent Rs")', () => {
  const cases = [
    ['ICICI Bank <alerts@icicibank.com>', 'ICICI Bank Acct XX123 debited for Rs 450.00 on 12-May-26; SWIGGY credited. UPI:1234.', 450, 'swiggy'],
    ['SBI <alerts@sbi.co.in>', 'Dear UPI user A/C X1234 debited by 899.0 on date 12May26 trf to ZOMATO Refno 1234.', 899, 'zomato'],
    ['Axis Bank <alerts@axisbank.com>', 'INR 120.00 was debited from your A/c no. XX1234. UPI/P2M/1234/BLINKIT', 120, 'blinkit'],
    ['Kotak Bank <alerts@kotak.com>', 'Sent Rs.75.00 from Kotak Bank AC X1234 to zepto@ybl on 12-05-26. UPI Ref 1234.', 75, 'zepto'],
  ];
  for (const [from, body, amount, id] of cases) {
    const e = parseMessage(msg(`b-${id}`, { from, subject: 'Transaction alert', body }));
    assert.equal(e?.category, id, from);
    assert.equal(e.amount, amount, from);
  }
});

test('a non-bank sender mentioning "debited" is still ignored', () => {
  assert.equal(parseMessage(msg('n1', { from: 'newsletter@randomsite.com', subject: 'Payment', body: 'Rs.500.00 debited to swiggy.' })), null);
});

test('Gmail query covers all configured banks and the debit phrases', () => {
  const q = buildQuery(1700000000000, null);
  assert.match(q, /from:\(hdfcbank OR icicibank OR sbi/);
  assert.match(q, /\("debited" OR "deducted" OR "sent rs"\)/);
  assert.match(q, /after:1700000000/);
  assert.doesNotMatch(q, /swiggy/);
});
