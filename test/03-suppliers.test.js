'use strict';
const test = require('node:test');
const assert = require('node:assert/strict');
const { createEnv } = require('../test-helpers/env');
const { setValue, click, mount, flush } = require('../test-helpers/dom');

test('Suppliers: add creates a Dexie record and renders it', async () => {
  const win = createEnv().window;
  await mount(win, win.Suppliers);

  click(win, win.document.getElementById('btn-add-supplier'));
  setValue(win, win.document.getElementById('sf-name'), 'Acme Supply Co');
  setValue(win, win.document.getElementById('sf-phone'), '555-1000');
  setValue(win, win.document.getElementById('sf-email'), 'orders@acme.test');
  click(win, win.document.getElementById('btn-save-supplier'));
  await flush();

  const suppliers = await win.db.suppliers.toArray();
  assert.equal(suppliers.length, 1);
  assert.equal(suppliers[0].name, 'Acme Supply Co');
  assert.match(win.document.getElementById('suppliers-table-body').textContent, /Acme Supply Co/);
});

test('Suppliers: rejects a blank name', async () => {
  const win = createEnv().window;
  await mount(win, win.Suppliers);

  click(win, win.document.getElementById('btn-add-supplier'));
  setValue(win, win.document.getElementById('sf-name'), '   ');
  click(win, win.document.getElementById('btn-save-supplier'));
  await flush();

  assert.equal(await win.db.suppliers.count(), 0);
});

test('Suppliers: edit updates the existing record instead of creating a new one', async () => {
  const win = createEnv().window;
  await win.db.suppliers.add({ name: 'Old Name', phone: '', email: '', address: '', created_at: new Date().toISOString() });
  await mount(win, win.Suppliers);

  click(win, win.document.querySelector('.btn-edit-supplier'));
  setValue(win, win.document.getElementById('sf-name'), 'New Name');
  click(win, win.document.getElementById('btn-save-supplier'));
  await flush();

  const suppliers = await win.db.suppliers.toArray();
  assert.equal(suppliers.length, 1);
  assert.equal(suppliers[0].name, 'New Name');
});

test('Suppliers: delete removes the record', async () => {
  const win = createEnv().window;
  await win.db.suppliers.add({ name: 'Gone Soon', phone: '', email: '', address: '', created_at: new Date().toISOString() });
  await mount(win, win.Suppliers);

  click(win, win.document.querySelector('.btn-delete-supplier'));
  click(win, win.document.getElementById('confirm-modal-btn'));
  await flush();

  assert.equal(await win.db.suppliers.count(), 0);
});
