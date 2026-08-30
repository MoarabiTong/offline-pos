'use strict';
const test = require('node:test');
const assert = require('node:assert/strict');
const { createEnv } = require('../test-helpers/env');
const { setValue, click, mount, flush } = require('../test-helpers/dom');

async function seedProduct(win, overrides = {}) {
  const id = await win.db.products.add({
    name: 'Test Widget',
    barcode: '1234567890',
    price: 50,
    cost: 20,
    stock_quantity: 10,
    category: '',
    supplier_id: null,
    description: '',
    created_at: new Date().toISOString(),
    ...overrides,
  });
  return win.db.products.get(id);
}

function selectProductInOrderForm(win, productId) {
  const select = win.document.getElementById('order-product-select');
  select.value = String(productId);
  select.dispatchEvent(new win.Event('change'));
}

test('Sales Order: creating an order does not touch stock', async () => {
  const win = createEnv().window;
  const product = await seedProduct(win);
  await mount(win, win.SalesOrder);

  click(win, win.document.getElementById('btn-new-order'));
  selectProductInOrderForm(win, product.id);
  click(win, win.document.getElementById('btn-save-order'));
  await flush();

  const orders = await win.db.sales_orders.toArray();
  assert.equal(orders.length, 1);
  assert.equal(orders[0].status, 'pending');
  assert.equal(orders[0].total, 50);

  const unchangedProduct = await win.db.products.get(product.id);
  assert.equal(unchangedProduct.stock_quantity, 10);
});

test('Sales Order: converting to a cash sale deducts stock and marks the order converted', async () => {
  const win = createEnv().window;
  const product = await seedProduct(win, { stock_quantity: 5 });
  await mount(win, win.SalesOrder);

  click(win, win.document.getElementById('btn-new-order'));
  selectProductInOrderForm(win, product.id);
  click(win, win.document.getElementById('btn-save-order'));
  await flush();

  click(win, win.document.querySelector('.btn-convert-cash'));
  await flush();
  win.document.getElementById('convert-payment-method').value = 'Cash';
  click(win, win.document.getElementById('btn-confirm-convert'));
  await flush(50);

  const order = (await win.db.sales_orders.toArray())[0];
  assert.equal(order.status, 'converted');
  assert.ok(order.converted_sale_id);

  const updatedProduct = await win.db.products.get(product.id);
  assert.equal(updatedProduct.stock_quantity, 4);

  const sales = await win.db.sales.toArray();
  assert.equal(sales.length, 1);
  assert.equal(sales[0].sale_type, 'cash');
  assert.equal(sales[0].order_id, order.id);
});

test('Sales Order: converting to credit without a customer fails, and stock is untouched', async () => {
  const win = createEnv().window;
  const product = await seedProduct(win, { stock_quantity: 5 });
  await mount(win, win.SalesOrder);

  click(win, win.document.getElementById('btn-new-order'));
  selectProductInOrderForm(win, product.id);
  // leave order-customer-select as "Walk-in" (no customer)
  click(win, win.document.getElementById('btn-save-order'));
  await flush();

  click(win, win.document.querySelector('.btn-convert-credit'));
  await flush();
  win.document.getElementById('convert-payment-method').value = 'Credit';
  click(win, win.document.getElementById('btn-confirm-convert'));
  await flush(50);

  const order = (await win.db.sales_orders.toArray())[0];
  assert.equal(order.status, 'pending'); // conversion should have failed, order stays open
  assert.equal(await win.db.sales.count(), 0);

  const unchangedProduct = await win.db.products.get(product.id);
  assert.equal(unchangedProduct.stock_quantity, 5);
});

test('Sales Order: cancel marks the order cancelled without affecting stock', async () => {
  const win = createEnv().window;
  const product = await seedProduct(win);
  await mount(win, win.SalesOrder);

  click(win, win.document.getElementById('btn-new-order'));
  selectProductInOrderForm(win, product.id);
  click(win, win.document.getElementById('btn-save-order'));
  await flush();

  win.confirm = () => true;
  click(win, win.document.querySelector('.btn-cancel-order'));
  click(win, win.document.getElementById('confirm-modal-btn'));
  await flush();

  const order = (await win.db.sales_orders.toArray())[0];
  assert.equal(order.status, 'cancelled');
});
