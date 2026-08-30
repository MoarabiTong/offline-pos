'use strict';
const test = require('node:test');
const assert = require('node:assert/strict');
const { createEnv, installFakePosAPI } = require('../test-helpers/env');
const { click, mount, flush } = require('../test-helpers/dom');

test('Backup: collectAllData captures every table, including the new ones', async () => {
  const win = createEnv().window;
  await win.db.products.add({ name: 'P', barcode: '', price: 1, cost: 0, stock_quantity: 1, created_at: new Date().toISOString() });
  await win.db.suppliers.add({ name: 'S', phone: '', email: '', address: '', created_at: new Date().toISOString() });
  await win.db.customers.add({ name: 'C', phone: '', email: '', total_spent: 0, credit_balance: 0, created_at: new Date().toISOString() });

  const data = await win.Backup.collectAllData();
  assert.equal(data.tables.products.length, 1);
  assert.equal(data.tables.suppliers.length, 1);
  assert.equal(data.tables.customers.length, 1);
  assert.ok(Array.isArray(data.tables.sales_orders));
  assert.ok(Array.isArray(data.tables.credit_payments));
});

test('Backup: export then restore round-trips all data back into the database', async () => {
  const win = createEnv().window;
  const state = installFakePosAPI(win);

  await win.db.products.add({ name: 'RoundTrip Product', barcode: 'RT1', price: 5, cost: 2, stock_quantity: 7, created_at: new Date().toISOString() });
  await win.db.suppliers.add({ name: 'RoundTrip Supplier', phone: '', email: '', address: '', created_at: new Date().toISOString() });

  await win.Backup.exportManual();
  assert.ok(state.exportedBackup);

  // Wipe the database, then restore from the captured backup payload.
  await win.db.products.clear();
  await win.db.suppliers.clear();
  assert.equal(await win.db.products.count(), 0);

  state.queuedImportBackup = state.exportedBackup;
  const restorePromise = win.Backup.restore();
  await flush(); // let restore() reach Utils.confirmDialog() and show the modal
  click(win, win.document.getElementById('confirm-modal-btn'));
  await restorePromise;
  await flush(50);

  const products = await win.db.products.toArray();
  const suppliers = await win.db.suppliers.toArray();
  assert.equal(products.length, 1);
  assert.equal(products[0].name, 'RoundTrip Product');
  assert.equal(suppliers.length, 1);
  assert.equal(suppliers[0].name, 'RoundTrip Supplier');
});

test('Stock List: CSV export sends every product to posAPI.exportCsv', async () => {
  const win = createEnv().window;
  const state = installFakePosAPI(win);
  await win.db.products.add({ name: 'CSV Product', barcode: 'CSV1', price: 12, cost: 6, stock_quantity: 3, created_at: new Date().toISOString() });
  await mount(win, win.StockList);

  click(win, win.document.getElementById('btn-export-csv'));
  await flush();

  assert.ok(state.exportedCsv);
  assert.match(state.exportedCsv, /CSV Product/);
  assert.match(state.exportedCsv, /CSV1/);
});

test('Stock List: CSV import adds new products from parsed rows', async () => {
  const win = createEnv().window;
  const state = installFakePosAPI(win);
  state.queuedImportCsv = 'name,barcode,price,cost,stock_quantity,category,description\nImported Item,IMP1,9.99,4,25,Snacks,Tasty\n';
  await mount(win, win.StockList);

  click(win, win.document.getElementById('btn-import-csv'));
  await flush(50);

  const products = await win.db.products.toArray();
  assert.equal(products.length, 1);
  assert.equal(products[0].name, 'Imported Item');
  assert.equal(products[0].barcode, 'IMP1');
  assert.equal(products[0].price, 9.99);
  assert.equal(products[0].stock_quantity, 25);
});
