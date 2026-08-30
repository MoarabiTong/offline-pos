'use strict';
const test = require('node:test');
const assert = require('node:assert/strict');
const { createEnv } = require('../test-helpers/env');
const { setValue, click, mount, flush } = require('../test-helpers/dom');

test('Customers: add creates a Dexie record with zeroed balances', async () => {
  const win = createEnv().window;
  await mount(win, win.Customers);

  click(win, win.document.getElementById('btn-add-customer'));
  setValue(win, win.document.getElementById('cf-name'), 'Jane Doe');
  setValue(win, win.document.getElementById('cf-phone'), '555-2000');
  click(win, win.document.getElementById('btn-save-customer'));
  await flush();

  const customers = await win.db.customers.toArray();
  assert.equal(customers.length, 1);
  assert.equal(customers[0].name, 'Jane Doe');
  assert.equal(customers[0].total_spent, 0);
  assert.equal(customers[0].credit_balance, 0);
});

test('Customers: search filters the table by name/phone/email', async () => {
  const win = createEnv().window;
  await win.db.customers.bulkAdd([
    { name: 'Alice', phone: '111', email: 'a@x.com', total_spent: 0, credit_balance: 0, created_at: new Date().toISOString() },
    { name: 'Bob', phone: '222', email: 'b@x.com', total_spent: 0, credit_balance: 0, created_at: new Date().toISOString() },
  ]);
  await mount(win, win.Customers);

  setValue(win, win.document.getElementById('customer-search'), 'alice');
  const body = win.document.getElementById('customers-table-body').textContent;
  assert.match(body, /Alice/);
  assert.doesNotMatch(body, /Bob/);
});

test('Customers: detail view shows sales history and a Pay button for open balances', async () => {
  const win = createEnv().window;
  const customerId = await win.db.customers.add({ name: 'Carol', phone: '', email: '', total_spent: 50, credit_balance: 20, created_at: new Date().toISOString() });
  await win.db.sales.add({
    transaction_id: 'TXN-TEST-1',
    sale_type: 'credit',
    customer_id: customerId,
    items: [],
    subtotal: 50,
    discount: 0,
    tax: 0,
    total: 50,
    payment_method: 'Credit',
    amount_paid: 30,
    balance_due: 20,
    customer_name: 'Carol',
    timestamp: new Date().toISOString(),
  });
  await mount(win, win.Customers);

  click(win, win.document.querySelector('.btn-view-customer'));
  await flush();
  const detail = win.document.getElementById('customer-detail-body').textContent;
  assert.match(detail, /TXN-TEST-1/);
  assert.ok(win.document.querySelector('.btn-record-payment'));
});

test('Customers: recording a payment reduces balance_due and credit_balance', async () => {
  const win = createEnv().window;
  const customerId = await win.db.customers.add({ name: 'Dan', phone: '', email: '', total_spent: 100, credit_balance: 100, created_at: new Date().toISOString() });
  const saleId = await win.db.sales.add({
    transaction_id: 'TXN-TEST-2',
    sale_type: 'credit',
    customer_id: customerId,
    items: [],
    subtotal: 100,
    discount: 0,
    tax: 0,
    total: 100,
    payment_method: 'Credit',
    amount_paid: 0,
    balance_due: 100,
    customer_name: 'Dan',
    timestamp: new Date().toISOString(),
  });
  await mount(win, win.Customers);
  win.prompt = () => '40';

  click(win, win.document.querySelector('.btn-view-customer'));
  await flush();
  click(win, win.document.querySelector('.btn-record-payment'));
  await flush();

  const sale = await win.db.sales.get(saleId);
  const customer = await win.db.customers.get(customerId);
  assert.equal(sale.balance_due, 60);
  assert.equal(sale.amount_paid, 40);
  assert.equal(customer.credit_balance, 60);
  assert.equal(await win.db.credit_payments.count(), 1);
});

test('Customers: delete removes the record', async () => {
  const win = createEnv().window;
  await win.db.customers.add({ name: 'ToRemove', phone: '', email: '', total_spent: 0, credit_balance: 0, created_at: new Date().toISOString() });
  await mount(win, win.Customers);

  click(win, win.document.querySelector('.btn-delete-customer'));
  click(win, win.document.getElementById('confirm-modal-btn'));
  await flush();

  assert.equal(await win.db.customers.count(), 0);
});
