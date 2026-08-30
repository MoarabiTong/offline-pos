'use strict';
const test = require('node:test');
const assert = require('node:assert/strict');
const { createEnv } = require('../test-helpers/env');
const { setValue, click, mount } = require('../test-helpers/dom');

test('Dashboard: shows today\'s totals, product counts and low-stock count', async () => {
  const win = createEnv().window;
  await win.db.products.bulkAdd([
    { name: 'Low', barcode: '', price: 1, cost: 0, stock_quantity: 1, created_at: new Date().toISOString() },
    { name: 'Ok', barcode: '', price: 1, cost: 0, stock_quantity: 100, created_at: new Date().toISOString() },
  ]);
  await win.db.sales.add({
    transaction_id: 'T1', sale_type: 'cash', items: [], subtotal: 10, discount: 0, tax: 0, total: 10,
    payment_method: 'Cash', timestamp: new Date().toISOString(),
  });
  await mount(win, win.Dashboard);

  assert.equal(win.document.getElementById('stat-total-products').textContent, '2');
  assert.equal(win.document.getElementById('stat-today-count').textContent, '1');
  assert.match(win.document.getElementById('stat-today-sales').textContent, /10\.00/);
  assert.equal(win.document.getElementById('stat-low-stock').textContent, '1'); // default threshold is 5
});

test('Settings: saving persists values and updates the currency symbol', async () => {
  const win = createEnv().window;
  await win.ensureDefaultSettings();
  await mount(win, win.Settings);

  setValue(win, win.document.getElementById('s-store-name'), 'My Shop');
  setValue(win, win.document.getElementById('s-tax-rate'), '15');
  setValue(win, win.document.getElementById('s-currency-symbol'), 'R');
  click(win, win.document.getElementById('btn-save-settings'));
  await new Promise((r) => setTimeout(r, 30));

  const settings = await win.getAllSettings();
  assert.equal(settings.store_name, 'My Shop');
  assert.equal(settings.tax_rate, 15);
  assert.equal(settings.currency_symbol, 'R');
});
