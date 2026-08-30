'use strict';
const test = require('node:test');
const assert = require('node:assert/strict');
const { createEnv } = require('../test-helpers/env');
const { setValue, click, pressEnter, mount, flush } = require('../test-helpers/dom');

async function seed(win, overrides = {}) {
  const id = await win.db.products.add({
    name: 'Test Widget',
    barcode: '1234567890',
    price: 19.99,
    cost: 10,
    stock_quantity: 50,
    category: '',
    supplier_id: null,
    description: 'A widget for testing',
    created_at: new Date().toISOString(),
    ...overrides,
  });
  return win.db.products.get(id);
}

test('Cash Sale: scanning a barcode adds it to the cart with the right columns', async () => {
  const win = createEnv().window;
  await seed(win);
  await mount(win, win.POS);

  const search = win.document.getElementById('pos-search');
  setValue(win, search, '1234567890');
  pressEnter(win, search);
  await flush();

  const rowText = win.document.getElementById('cart-items-body').textContent;
  assert.match(rowText, /1234567890/); // code
  assert.match(rowText, /Test Widget/); // description
  assert.match(rowText, /R19\.99|19\.99/); // price
  assert.match(win.document.getElementById('cart-total').textContent, /19\.99/);
});

test('Cash Sale: line discount recalculates the cart total live', async () => {
  const win = createEnv().window;
  await seed(win, { price: 100 });
  await mount(win, win.POS);

  const search = win.document.getElementById('pos-search');
  setValue(win, search, '1234567890');
  pressEnter(win, search);
  await flush();

  const discountValueInput = win.document.querySelector('.line-discount-value');
  setValue(win, discountValueInput, '10');
  await flush();

  assert.match(win.document.getElementById('cart-total').textContent, /90\.00/);
});

test('Cash Sale: completing a sale deducts stock and records a cash sale', async () => {
  const win = createEnv().window;
  const product = await seed(win, { stock_quantity: 5 });
  await mount(win, win.POS);

  const search = win.document.getElementById('pos-search');
  setValue(win, search, '1234567890');
  pressEnter(win, search);
  await flush();

  click(win, win.document.getElementById('btn-complete-sale'));
  await flush();
  setValue(win, win.document.getElementById('payment-cash-received'), '20');
  win.document.getElementById('payment-print-receipt').checked = false;
  click(win, win.document.getElementById('btn-confirm-payment'));
  await flush(80);

  const updatedProduct = await win.db.products.get(product.id);
  assert.equal(updatedProduct.stock_quantity, 4);

  const sales = await win.db.sales.toArray();
  assert.equal(sales.length, 1);
  assert.equal(sales[0].sale_type, 'cash');
  assert.equal(sales[0].balance_due, 0);
  assert.equal(sales[0].amount_paid, sales[0].total);
  assert.equal(sales[0].items[0].code, '1234567890');
  assert.equal(sales[0].items[0].cost_price, 10);

  assert.equal(await win.db.cart_items.count(), 0);
});

test('Cash Sale: refuses to sell more than available stock', async () => {
  const win = createEnv().window;
  await seed(win, { stock_quantity: 1 });
  await mount(win, win.POS);

  const search = win.document.getElementById('pos-search');
  setValue(win, search, '1234567890');
  pressEnter(win, search);
  await flush();
  setValue(win, search, '1234567890');
  pressEnter(win, search);
  await flush();

  const items = await win.db.cart_items.toArray();
  assert.equal(items[0].quantity, 1);
});

test('Cash Sale: entering a customer name on checkout creates/updates a customer record', async () => {
  const win = createEnv().window;
  await seed(win);
  await mount(win, win.POS);

  const search = win.document.getElementById('pos-search');
  setValue(win, search, '1234567890');
  pressEnter(win, search);
  await flush();

  click(win, win.document.getElementById('btn-complete-sale'));
  await flush();
  setValue(win, win.document.getElementById('payment-customer'), 'Walk-in Wendy');
  setValue(win, win.document.getElementById('payment-cash-received'), '50');
  win.document.getElementById('payment-print-receipt').checked = false;
  click(win, win.document.getElementById('btn-confirm-payment'));
  await flush(80);

  const customers = await win.db.customers.toArray();
  assert.equal(customers.length, 1);
  assert.equal(customers[0].name, 'Walk-in Wendy');
  assert.ok(customers[0].total_spent > 0);
});

test('Cash Sale: hold and recall preserves the cart', async () => {
  const win = createEnv().window;
  await seed(win);
  await mount(win, win.POS);

  const search = win.document.getElementById('pos-search');
  setValue(win, search, '1234567890');
  pressEnter(win, search);
  await flush();

  win.prompt = () => 'My Held Cart';
  click(win, win.document.getElementById('btn-hold-cart'));
  await flush();

  assert.equal(await win.db.cart_items.count(), 1); // still in the DB, under a new session
  assert.equal(win.document.getElementById('cart-items-body').textContent.trim(), 'Cart is empty');

  const heldLink = win.document.querySelector('#held-carts-menu a[data-held-id]');
  assert.ok(heldLink);
  click(win, heldLink);
  await flush();

  assert.match(win.document.getElementById('cart-items-body').textContent, /Test Widget/);
  assert.equal(await win.db.held_carts.count(), 0);
});
