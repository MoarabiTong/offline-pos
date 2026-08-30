'use strict';
const fs = require('fs');
const path = require('path');
const { JSDOM } = require('jsdom');
const FDBFactory = require('fake-indexeddb/lib/FDBFactory');
const FDBKeyRange = require('fake-indexeddb/lib/FDBKeyRange');

const SRC_JS = path.join(__dirname, '..', 'src', 'js');

// Same load order as src/index.html.
const SCRIPT_ORDER = [
  'db.js',
  'utils.js',
  'dashboard.js',
  'cart-shared.js',
  'stock.js',
  'suppliers.js',
  'customers.js',
  'receipt.js',
  'pos.js',
  'credit.js',
  'sales-order.js',
  'sales-graph.js',
  'till.js',
  'sales.js',
  'settings.js',
  'backup.js',
];

function makeBootstrapStub(win) {
  class Modal {
    constructor(el) {
      this.el = el;
    }
    static getOrCreateInstance(el) {
      if (!el.__bsModal) el.__bsModal = new Modal(el);
      return el.__bsModal;
    }
    static getInstance(el) {
      return el.__bsModal || null;
    }
    show() {
      this.el.classList.add('show');
      this.el.dispatchEvent(new win.Event('shown.bs.modal'));
    }
    hide() {
      this.el.classList.remove('show');
      this.el.dispatchEvent(new win.Event('hidden.bs.modal'));
    }
  }

  class Toast {
    constructor(el) {
      this.el = el;
    }
    show() {
      this.el.classList.add('show');
    }
    hide() {
      this.el.classList.remove('show');
      this.el.dispatchEvent(new win.Event('hidden.bs.toast'));
    }
  }

  return { Modal, Toast };
}

/**
 * Boots a fresh, isolated app environment: a jsdom window with its own
 * in-memory IndexedDB (via fake-indexeddb), the real Dexie library, and
 * every src/js/*.js file evaluated in load order — exactly like index.html.
 * Each call gets a brand-new database, so tests never see each other's data.
 */
function createEnv() {
  const dom = new JSDOM('<!doctype html><html><body></body></html>', {
    url: 'http://localhost/',
    runScripts: 'outside-only',
    pretendToBeVisual: true,
  });
  const win = dom.window;

  win.indexedDB = new FDBFactory();
  win.IDBKeyRange = FDBKeyRange;
  win.bootstrap = makeBootstrapStub(win);
  win.Chart = class {
    constructor(ctx, config) {
      this.ctx = ctx;
      this.config = config;
    }
    destroy() {}
  };
  win.Papa = require('papaparse');
  win.alert = () => {};
  win.confirm = () => true;
  win.prompt = () => null;

  const dexieSrc = fs.readFileSync(require.resolve('dexie/dist/dexie.js'), 'utf8');
  dom.window.eval(dexieSrc);

  // Real browsers share one top-level lexical scope across all classic
  // <script> tags in a document, so `const App = (() => {...})()` in one
  // file is a bare identifier visible to later files. jsdom's window.eval()
  // does NOT carry top-level let/const across separate calls, so instead we
  // concatenate every file into one script (same order as index.html) and
  // eval it once, appending a bridge that copies each module onto `window`
  // so the test process can reach them.
  const EXPORTS = [
    'db', 'DEFAULT_SETTINGS', 'ensureDefaultSettings', 'getSetting', 'getAllSettings', 'setSetting',
    'genTransactionId', 'genOrderNumber',
    'Utils', 'CartShared', 'Dashboard', 'StockList', 'Suppliers', 'Customers', 'Receipt',
    'POS', 'Credit', 'SalesOrder', 'SalesGraph', 'Till', 'Sales', 'Settings', 'Backup',
  ];
  const combined =
    SCRIPT_ORDER.map((file) => fs.readFileSync(path.join(SRC_JS, file), 'utf8')).join('\n;\n') +
    '\n;\n' +
    EXPORTS.map((name) => `window.${name} = ${name};`).join('\n');
  dom.window.eval(combined);

  // index.html keeps the toast container and the shared confirm modal
  // outside any per-route view. Mirror that here so Utils.toast() and
  // Utils.confirmDialog() have somewhere to render into.
  win.document.body.innerHTML = `
    <div id="app-view"></div>
    <div id="toast-container"></div>
    <div class="modal fade" id="confirm-modal">
      <div class="modal-dialog">
        <div class="modal-content">
          <div class="modal-header">
            <h5 class="modal-title">Confirm</h5>
          </div>
          <div class="modal-body">Are you sure?</div>
          <div class="modal-footer">
            <button type="button" class="btn btn-secondary" data-bs-dismiss="modal">Cancel</button>
            <button type="button" class="btn btn-danger" id="confirm-modal-btn">Confirm</button>
          </div>
        </div>
      </div>
    </div>
  `;

  return dom;
}

/** Sets window.posAPI to an in-memory fake mirroring preload.js's contextBridge surface. */
function installFakePosAPI(win, overrides = {}) {
  const state = {
    exportedCsv: null,
    exportedBackup: null,
    queuedImportCsv: null,
    queuedImportBackup: null,
    printedReceipts: [],
  };
  win.posAPI = {
    saveAutoBackup: async (dataString) => {
      state.exportedBackup = dataString;
      return '/fake/backups/auto.json';
    },
    exportBackup: async (dataString) => {
      state.exportedBackup = dataString;
      return '/fake/backups/manual.json';
    },
    importBackup: async () => state.queuedImportBackup,
    exportCsv: async (csvString) => {
      state.exportedCsv = csvString;
      return '/fake/export.csv';
    },
    importCsv: async () => state.queuedImportCsv,
    getBackupsDir: async () => '/fake/backups',
    printReceipt: async (html) => {
      state.printedReceipts.push(html);
      return true;
    },
    onAutoBackupTrigger: () => {},
    ...overrides,
  };
  return state;
}

module.exports = { createEnv, installFakePosAPI };
