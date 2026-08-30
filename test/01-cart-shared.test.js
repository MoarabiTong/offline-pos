'use strict';
const test = require('node:test');
const assert = require('node:assert/strict');
const { createEnv } = require('../test-helpers/env');

async function seedProduct(win, overrides = {}) {
  const id = await win.db.products.add({
    name: 'Widget',
    barcode: '1111',
    price: 100,
    cost: 40,
    stock_quantity: 10,
    category: '',
    supplier_id: null,
    description: 'A test widget',
    created_at: new Date().toISOString(),
    ...overrides,
  });
  return win.db.products.get(id);
}

test('CartShared: addToCart creates a cart line, repeat add increments quantity', async () => {
  const win = createEnv().window;
  const product = await seedProduct(win);
  const session = 'sess-1';

  assert.equal(await win.CartShared.addToCart(session, product), true);
  assert.equal(await win.CartShared.addToCart(session, product), true);

  const items = await win.db.cart_items.where({ session_id: session }).toArray();
  assert.equal(items.length, 1);
  assert.equal(items[0].quantity, 2);
});

test('CartShared: addToCart refuses out-of-stock products', async () => {
  const win = createEnv().window;
  const product = await seedProduct(win, { stock_quantity: 0 });
  const ok = await win.CartShared.addToCart('sess-1', product);
  assert.equal(ok, false);
  assert.equal(await win.db.cart_items.count(), 0);
});

test('CartShared: addToCart refuses adding past available stock', async () => {
  const win = createEnv().window;
  const product = await seedProduct(win, { stock_quantity: 1 });
  assert.equal(await win.CartShared.addToCart('sess-1', product), true);
  assert.equal(await win.CartShared.addToCart('sess-1', product), false);
  const items = await win.db.cart_items.where({ session_id: 'sess-1' }).toArray();
  assert.equal(items[0].quantity, 1);
});

test('CartShared: adjustQty removes the line when it drops to zero', async () => {
  const win = createEnv().window;
  const product = await seedProduct(win);
  await win.CartShared.addToCart('sess-1', product);
  const item = (await win.db.cart_items.toArray())[0];
  await win.CartShared.adjustQty(item.id, -1, product);
  assert.equal(await win.db.cart_items.count(), 0);
});

test('CartShared: computeTotals applies line discount, cart discount and VAT correctly', async () => {
  const win = createEnv().window;
  const product = await seedProduct(win, { price: 100 });
  await win.CartShared.addToCart('sess-1', product);
  const item = (await win.db.cart_items.toArray())[0];
  await win.CartShared.updateLineDiscount(item.id, 'fixed', 10); // -10 line discount

  const items = await win.CartShared.getCartWithProducts('sess-1', [product]);
  const totals = win.CartShared.computeTotals(items, { taxRate: 15, cartDiscount: { type: 'fixed', value: 5 } });

  // subtotal 100, line discount 10, cart discount 5 => taxable 85, tax 15% = 12.75, total 97.75
  assert.equal(totals.subtotal, 100);
  assert.equal(totals.lineDiscountTotal, 10);
  assert.equal(totals.cartDiscountAmt, 5);
  assert.equal(totals.discountAmt, 15);
  assert.ok(Math.abs(totals.tax - 12.75) < 0.001);
  assert.ok(Math.abs(totals.total - 97.75) < 0.001);
});

test('CartShared: computeTotals caps discounts so totals never go negative', async () => {
  const win = createEnv().window;
  const product = await seedProduct(win, { price: 10 });
  await win.CartShared.addToCart('sess-1', product);
  const item = (await win.db.cart_items.toArray())[0];
  await win.CartShared.updateLineDiscount(item.id, 'fixed', 1000); // way over the line total

  const items = await win.CartShared.getCartWithProducts('sess-1', [product]);
  const totals = win.CartShared.computeTotals(items, { taxRate: 0, cartDiscount: { type: 'fixed', value: 1000 } });
  assert.equal(totals.total, 0);
  assert.ok(totals.discountAmt <= totals.subtotal);
});

test('CartShared: buildSaleItems snapshots code, description, cost price and VAT per line', async () => {
  const win = createEnv().window;
  const product = await seedProduct(win, { price: 50, cost: 20, barcode: 'ABC123', description: 'Nice widget' });
  await win.CartShared.addToCart('sess-1', product);
  const items = await win.CartShared.getCartWithProducts('sess-1', [product]);
  const [saleItem] = win.CartShared.buildSaleItems(items, 10);

  assert.equal(saleItem.code, 'ABC123');
  assert.equal(saleItem.description, 'Nice widget');
  assert.equal(saleItem.cost_price, 20);
  assert.equal(saleItem.unit_price, 50);
  assert.ok(Math.abs(saleItem.vat_amount - 5) < 0.001); // 50 * 10%
  assert.equal(saleItem.subtotal, 50);
});
