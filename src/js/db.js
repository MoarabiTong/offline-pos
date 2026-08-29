const db = new Dexie('OfflinePOSDatabase');

db.version(1).stores({
  products: '++id, barcode, name, category, stock_quantity, created_at, updated_at',
  cart_items: '++id, product_id, session_id, created_at',
  sales: '++id, &transaction_id, timestamp, payment_method, customer_name',
  settings: '&key',
  customers: '++id, name, phone, email, created_at',
  held_carts: '++id, name, created_at',
});

db.version(2).stores({
  products: '++id, barcode, name, category, stock_quantity, created_at, updated_at, supplier_id',
  cart_items: '++id, product_id, session_id, created_at',
  sales: '++id, &transaction_id, timestamp, payment_method, customer_name, sale_type, customer_id',
  settings: '&key',
  customers: '++id, name, phone, email, created_at',
  held_carts: '++id, name, created_at',
  suppliers: '++id, name, phone, email, created_at',
  sales_orders: '++id, &order_number, customer_id, status, created_at',
  credit_payments: '++id, sale_id, customer_id, timestamp',
});

const DEFAULT_SETTINGS = {
  store_name: 'My Store',
  store_address: '',
  store_phone: '',
  tax_rate: 0,
  currency_symbol: 'R',
  receipt_footer: 'Thank you for your business!',
  low_stock_threshold: 5,
};

async function ensureDefaultSettings() {
  const existing = await db.settings.toArray();
  const keys = new Set(existing.map((s) => s.key));
  const toAdd = [];
  for (const [key, value] of Object.entries(DEFAULT_SETTINGS)) {
    if (!keys.has(key)) toAdd.push({ key, value });
  }
  if (toAdd.length) await db.settings.bulkAdd(toAdd);
}

async function getSetting(key) {
  const row = await db.settings.get(key);
  return row ? row.value : DEFAULT_SETTINGS[key];
}

async function getAllSettings() {
  const rows = await db.settings.toArray();
  const result = { ...DEFAULT_SETTINGS };
  for (const row of rows) result[row.key] = row.value;
  return result;
}

async function setSetting(key, value) {
  await db.settings.put({ key, value });
}

function genTransactionId() {
  const now = new Date();
  const y = now.getFullYear();
  const m = String(now.getMonth() + 1).padStart(2, '0');
  const d = String(now.getDate()).padStart(2, '0');
  const rand = Math.random().toString(36).slice(2, 8).toUpperCase();
  return `TXN-${y}${m}${d}-${rand}`;
}

function genOrderNumber() {
  const now = new Date();
  const y = now.getFullYear();
  const m = String(now.getMonth() + 1).padStart(2, '0');
  const d = String(now.getDate()).padStart(2, '0');
  const rand = Math.random().toString(36).slice(2, 8).toUpperCase();
  return `ORD-${y}${m}${d}-${rand}`;
}
