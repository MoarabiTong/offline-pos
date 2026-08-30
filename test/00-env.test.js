'use strict';
const test = require('node:test');
const assert = require('node:assert/strict');
const { createEnv } = require('../test-helpers/env');

test('environment boots and app globals are defined', async () => {
  const dom = createEnv();
  const win = dom.window;
  assert.equal(typeof win.Dexie, 'function');
  assert.equal(typeof win.db, 'object');
  assert.equal(typeof win.POS, 'object');
  assert.equal(typeof win.Credit, 'object');
  assert.equal(typeof win.Customers, 'object');
  assert.equal(typeof win.Suppliers, 'object');
  assert.equal(typeof win.StockList, 'object');
  assert.equal(typeof win.SalesOrder, 'object');
  assert.equal(typeof win.SalesGraph, 'object');
  assert.equal(typeof win.Till, 'object');
  assert.equal(typeof win.Sales, 'object');
  assert.equal(typeof win.Settings, 'object');
  assert.equal(typeof win.Backup, 'object');
  assert.equal(typeof win.CartShared, 'object');

  await win.db.products.add({ name: 'Smoke Test Product', barcode: '000', price: 1, cost: 0.5, stock_quantity: 1 });
  const count = await win.db.products.count();
  assert.equal(count, 1);
});
