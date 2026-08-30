'use strict';
const test = require('node:test');
const assert = require('node:assert/strict');
const { createEnv } = require('../test-helpers/env');
const { setValue, click, mount, flush } = require('../test-helpers/dom');

function makeSale(overrides) {
  return {
    transaction_id: 'TXN-' + Math.random().toString(36).slice(2, 8),
    sale_type: 'cash',
    items: [{ code: '1', name: 'Item', quantity: 1, unit_price: 10, discount_amount: 0, vat_amount: 0, subtotal: 10 }],
    subtotal: 10,
    discount: 0,
    tax: 0,
    total: 10,
    payment_method: 'Cash',
    cash_received: 10,
    change: 0,
    amount_paid: 10,
    balance_due: 0,
    customer_name: null,
    timestamp: new Date().toISOString(),
    ...overrides,
  };
}

test('Sales History: lists all sales with a Type badge', async () => {
  const win = createEnv().window;
  await win.db.sales.bulkAdd([makeSale({ sale_type: 'cash' }), makeSale({ sale_type: 'credit' })]);
  await mount(win, win.Sales);

  const body = win.document.getElementById('sales-table-body').textContent;
  assert.match(body, /Cash/);
  assert.match(body, /Credit/);
});

test('Sales History: Type filter narrows the list to credit sales only', async () => {
  const win = createEnv().window;
  await win.db.sales.bulkAdd([
    makeSale({ sale_type: 'cash', transaction_id: 'TXN-CASH-1' }),
    makeSale({ sale_type: 'credit', transaction_id: 'TXN-CREDIT-1' }),
  ]);
  await mount(win, win.Sales);

  win.document.getElementById('filter-type').value = 'credit';
  win.document.getElementById('filter-type').dispatchEvent(new win.Event('change'));

  const body = win.document.getElementById('sales-table-body').textContent;
  assert.match(body, /TXN-CREDIT-1/);
  assert.doesNotMatch(body, /TXN-CASH-1/);
});

test('Sales History: detail modal shows balance due for a credit sale', async () => {
  const win = createEnv().window;
  await win.db.sales.add(makeSale({ sale_type: 'credit', amount_paid: 4, balance_due: 6, total: 10 }));
  await mount(win, win.Sales);

  click(win, win.document.querySelector('#sales-table-body tr'));
  await flush();
  const detail = win.document.getElementById('sale-detail-body').textContent;
  assert.match(detail, /Balance Due/);
});
