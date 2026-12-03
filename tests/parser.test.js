import test from 'node:test';
import assert from 'node:assert/strict';
import { parseMessage, parseBatch, extractAmount } from '../src/lib/parser.js';
import { SOURCE } from '../src/config.js';

// This file tests the general vendor logic; the HDFC-only source rule has its own file.
SOURCE.enabled = false;

const b64 = (s) => Buffer.from(s, 'utf8').toString('base64url');
const msg = (id, { from, subject, body, date = 'Tue, 12 May 2026 10:30:00 +0530' }) => ({
  id,
  threadId: id,
  snippet: body.slice(0, 100),
  payload: {
    mimeType: 'text/plain',
    headers: [
      { name: 'From', value: from },
      { name: 'Subject', value: subject },
      { name: 'Date', value: date },
    ],
    body: { data: b64(body) },
  },
});

test('Indian number formats', () => {
  assert.equal(extractAmount('Rs. 1,234.56'), 1234.56);
  assert.equal(extractAmount('₹1,23,456.78 spent'), 123456.78);
  assert.equal(extractAmount('INR 500'), 500);
  assert.equal(extractAmount('Amount: 499.00'), 499);
});

test('Swiggy: grand total beats item total', () => {
  const e = parseMessage(
    msg('1', {
      from: 'Swiggy <noreply@swiggy.com>',
      subject: 'Your Swiggy order was delivered',
      body: 'Order ID 123456\nItem total ₹300\nDelivery ₹30\nGrand Total ₹350',
    }),
  );
  assert.equal(e.category, 'swiggy');
  assert.equal(e.amount, 350);
  assert.equal(e.merchant, 'Swiggy');
});

test('all six vendors are recognised, from any sender, by name', () => {
  for (const [name, id] of [['Zomato', 'zomato'], ['Swiggy', 'swiggy'], ['Amazon', 'amazon'], ['Blinkit', 'blinkit'], ['Flipkart', 'flipkart'], ['Zepto', 'zepto']]) {
    const e = parseMessage(
      msg(`v-${id}`, { from: 'alerts@hdfcbank.net', subject: 'Payment successful', body: `Rs. 249.00 paid to ${name} via UPI. Ref 998877` }),
    );
    assert.equal(e?.category, id, name);
    assert.equal(e.amount, 249);
  }
});

test('untracked vendors are dropped (credit/debit card alerts, Uber, etc.)', () => {
  assert.equal(
    parseMessage(msg('2', { from: 'HDFC Bank <alerts@hdfcbank.net>', subject: 'Transaction alert for your HDFC Bank Credit Card', body: 'Rs.1,23,456.78 is spent on your HDFC Bank Credit Card ending 1234 at MYNTRA on 12-05-2026.' })),
    null,
  );
  assert.equal(
    parseMessage(msg('3', { from: 'alerts@hdfcbank.net', subject: 'Alert: Account debited', body: 'Rs. 500.00 debited from a/c XX1234 to VPA ramesh@okaxis.' })),
    null,
  );
  assert.equal(parseMessage(msg('4', { from: 'noreply@uber.com', subject: 'Your Uber receipt', body: 'Total ₹210.00' })), null);
});

test('credits and refunds are not expenses', () => {
  assert.equal(
    parseMessage(msg('5', { from: 'alerts@hdfcbank.net', subject: 'Credit alert', body: 'Rs. 25,000.00 credited to a/c XX1234 from VPA swiggy@okhdfc.' })),
    null,
  );
  assert.equal(
    parseMessage(msg('6', { from: 'noreply@swiggy.com', subject: 'Refund processed', body: 'Refund of ₹180.00 for order #123456 has been credited to your account.' })),
    null,
  );
});

test('AWS invoices are not Amazon shopping', () => {
  assert.equal(
    parseMessage(msg('7', { from: 'no-reply-aws@amazon.com', subject: 'Your invoice is available', body: 'Amazon Web Services invoice. Total amount: ₹4,500.00' })),
    null,
  );
});

test('Amazon: same order in "ordered" + "shipped" mails dedupes to one expense', () => {
  const orderBody = (what) => `${what}\nOrder # 407-1234567-1234567\nOrder Total: ₹1,299.00`;
  const all = [
    msg('a1', { from: 'auto-confirm@amazon.in', subject: 'Your Amazon.in order has been placed', body: orderBody('Thanks for your order.'), date: 'Mon, 11 May 2026 09:00:00 +0530' }),
    msg('a2', { from: 'shipment-tracking@amazon.in', subject: 'Your Amazon.in order has shipped', body: orderBody('Shipped.'), date: 'Tue, 12 May 2026 09:00:00 +0530' }),
  ];
  const { expenses } = parseBatch(all);
  assert.equal(expenses.length, 2); // parser emits both...
  assert.equal(expenses[0].orderKey, 'amazon:407-1234567-1234567');
  assert.equal(expenses[0].orderKey, expenses[1].orderKey); // ...with the same key, so the sync merge keeps one
});

test('promotional and OTP mails are skipped', () => {
  assert.equal(parseMessage(msg('8', { from: 'offers@swiggy.in', subject: 'Flat 50% OFF on your next order!', body: 'Use code SAVE50. Get ₹100 off.' })), null);
  assert.equal(parseMessage(msg('9', { from: 'x@zomato.com', subject: 'OTP for login', body: 'OTP 123456 for payment of Rs 500' })), null);
  assert.equal(parseMessage(msg('10', { from: 'x@zomato.com', subject: 'Weekly newsletter', body: 'Tasty things' })), null);
});
