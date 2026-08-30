'use strict';
const test = require('node:test');
const assert = require('node:assert/strict');
const { createEnv } = require('../test-helpers/env');
const { setValue, click, mount, flush } = require('../test-helpers/dom');

test('Stock List: add product creates a row and a Dexie record', async () => {
  const win = createEnv().window;
  await mount(win, win.StockList);

  click(win, win.document.getElementById('btn-add-product'));
  setValue(win, win.document.getElementById('pf-name'), 'Cola 500ml');
  setValue(win, win.document.getElementById('pf-barcode'), '600001');
  setValue(win, win.document.getElementById('pf-price'), '15.50');
  setValue(win, win.document.getElementById('pf-cost'), '9');
  setValue(win, win.document.getElementById('pf-stock'), '40');
  click(win, win.document.getElementById('btn-save-product'));
  await flush();

  const products = await win.db.products.toArray();
  assert.equal(products.length, 1);
  assert.equal(products[0].name, 'Cola 500ml');
  assert.equal(products[0].price, 15.5);
  assert.equal(products[0].cost, 9);
  assert.equal(products[0].stock_quantity, 40);

  const rowText = win.document.getElementById('products-table-body').textContent;
  assert.match(rowText, /Cola 500ml/);
  assert.match(rowText, /600001/);
});

test('Stock List: rejects a duplicate barcode', async () => {
  const win = createEnv().window;
  await win.db.products.add({ name: 'Existing', barcode: 'DUP1', price: 5, cost: 2, stock_quantity: 5, created_at: new Date().toISOString() });
  await mount(win, win.StockList);

  click(win, win.document.getElementById('btn-add-product'));
  setValue(win, win.document.getElementById('pf-name'), 'New Item');
  setValue(win, win.document.getElementById('pf-barcode'), 'DUP1');
  setValue(win, win.document.getElementById('pf-price'), '10');
  setValue(win, win.document.getElementById('pf-stock'), '1');
  click(win, win.document.getElementById('btn-save-product'));
  await flush();

  assert.equal(await win.db.products.count(), 1);
});

test('Stock List: links a product to a supplier', async () => {
  const win = createEnv().window;
  const supplierId = await win.db.suppliers.add({ name: 'Acme Supply', phone: '', email: '', address: '', created_at: new Date().toISOString() });
  await mount(win, win.StockList);

  click(win, win.document.getElementById('btn-add-product'));
  setValue(win, win.document.getElementById('pf-name'), 'Sponsored Widget');
  setValue(win, win.document.getElementById('pf-price'), '20');
  setValue(win, win.document.getElementById('pf-stock'), '5');
  win.document.getElementById('pf-supplier').value = String(supplierId);
  click(win, win.document.getElementById('btn-save-product'));
  await flush();

  const [product] = await win.db.products.toArray();
  assert.equal(product.supplier_id, supplierId);
  assert.match(win.document.getElementById('products-table-body').textContent, /Acme Supply/);
});

test('Stock List: delete removes the product', async () => {
  const win = createEnv().window;
  const id = await win.db.products.add({ name: 'ToDelete', barcode: '', price: 1, cost: 0, stock_quantity: 1, created_at: new Date().toISOString() });
  win.confirm = () => true;
  await mount(win, win.StockList);

  const delBtn = win.document.querySelector(`.btn-delete-product[data-id="${id}"]`);
  click(win, delBtn);
  // Utils.confirmDialog resolves via the bootstrap Modal stub's confirm button click.
  click(win, win.document.getElementById('confirm-modal-btn'));
  await flush();

  assert.equal(await win.db.products.count(), 0);
});
