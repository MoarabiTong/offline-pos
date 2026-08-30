'use strict';
const test = require('node:test');
const assert = require('node:assert/strict');
const { createEnv } = require('../test-helpers/env');
const { setValue, click, pressEnter, mount, flush } = require('../test-helpers/dom');

async function seedProduct(win, overrides = {}) {
  const id = await win.db.products.add({
    name: 'Test Widget',
    barcode: '1234567890',
    price: 100,
    cost: 40,
    stock_quantity: 20,
    category: '',
    supplier_id: null,
    description: 'A widget',
    created_at: new Date().toISOString(),
    ...overrides,
  });
  return win.db.products.get(id);
}

async function addToCartByScan(win) {
  const search = win.document.getElementById('credit-search');
  setValue(win, search, '1234567890');
  pressEnter(win, search);
  await flush();
}

test('Credit Sale: refuses to complete without a selected customer', async () => {
  const win = createEnv().window;
  await seedProduct(win);
  await mount(win, win.Credit);
  await addToCartByScan(win);

  click(win, win.document.getElementById('btn-complete-credit-sale'));
  await flush();

  assert.equal(await win.db.sales.count(), 0);
});

test('Credit Sale: "+ New" creates a customer inline and selects them', async () => {
  const win = createEnv().window;
  await mount(win, win.Credit);

  click(win, win.document.getElementById('btn-new-customer'));
  setValue(win, win.document.getElementById('nc-name'), 'Jane Doe');
  setValue(win, win.document.getElementById('nc-phone'), '555-2000');
  click(win, win.document.getElementById('btn-save-new-customer'));
  await flush();

  const customers = await win.db.customers.toArray();
  assert.equal(customers.length, 1);
  assert.equal(win.document.getElementById('credit-customer-select').value, String(customers[0].id));
});

test('Credit Sale: partial payment sets balance_due and increases customer credit_balance', async () => {
  const win = createEnv().window;
  const product = await seedProduct(win, { stock_quantity: 10 });
  const customerId = await win.db.customers.add({ name: 'Jane Doe', phone: '', email: '', total_spent: 0, credit_balance: 0, created_at: new Date().toISOString() });
  await mount(win, win.Credit);
  win.document.getElementById('credit-customer-select').value = String(customerId);
  win.document.getElementById('credit-customer-select').dispatchEvent(new win.Event('change'));

  await addToCartByScan(win);

  click(win, win.document.getElementById('btn-complete-credit-sale'));
  await flush();
  setValue(win, win.document.getElementById('credit-amount-paid'), '30');
  click(win, win.document.getElementById('btn-confirm-credit-sale'));
  await flush(80);

  const sales = await win.db.sales.toArray();
  assert.equal(sales.length, 1);
  assert.equal(sales[0].sale_type, 'credit');
  assert.equal(sales[0].amount_paid, 30);
  assert.equal(sales[0].balance_due, 70);

  const customer = await win.db.customers.get(customerId);
  assert.equal(customer.credit_balance, 70);
  assert.equal(customer.total_spent, 100);

  const updatedProduct = await win.db.products.get(product.id);
  assert.equal(updatedProduct.stock_quantity, 9);
});

test('Credit Sale: Record Payment reduces the open-credit list balance', async () => {
  const win = createEnv().window;
  await seedProduct(win);
  const customerId = await win.db.customers.add({ name: 'Jane Doe', phone: '', email: '', total_spent: 0, credit_balance: 0, created_at: new Date().toISOString() });
  await mount(win, win.Credit);
  win.document.getElementById('credit-customer-select').value = String(customerId);
  win.document.getElementById('credit-customer-select').dispatchEvent(new win.Event('change'));
  await addToCartByScan(win);
  click(win, win.document.getElementById('btn-complete-credit-sale'));
  await flush();
  click(win, win.document.getElementById('btn-confirm-credit-sale')); // pay 0 now
  await flush(80);

  let openRows = win.document.getElementById('open-credit-body').textContent;
  assert.match(openRows, /Jane Doe/);

  win.prompt = () => '100';
  click(win, win.document.querySelector('.btn-record-payment'));
  await flush(50);

  const sale = (await win.db.sales.toArray())[0];
  assert.equal(sale.balance_due, 0);
  const customer = await win.db.customers.get(customerId);
  assert.equal(customer.credit_balance, 0);

  openRows = win.document.getElementById('open-credit-body').textContent;
  assert.doesNotMatch(openRows, /Jane Doe/);
});
