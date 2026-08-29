const Backup = (() => {
  const TABLES = [
    'products',
    'cart_items',
    'sales',
    'settings',
    'customers',
    'held_carts',
    'suppliers',
    'sales_orders',
    'credit_payments',
  ];

  async function collectAllData() {
    const data = { version: 1, exported_at: new Date().toISOString(), tables: {} };
    for (const table of TABLES) {
      data.tables[table] = await db[table].toArray();
    }
    return data;
  }

  async function runAutoBackup() {
    if (!window.posAPI) return;
    try {
      const data = await collectAllData();
      const path = await window.posAPI.saveAutoBackup(JSON.stringify(data, null, 2));
      console.log('Auto-backup saved to', path);
    } catch (err) {
      console.error('Auto-backup failed', err);
    }
  }

  async function exportManual() {
    if (!window.posAPI) return;
    try {
      const data = await collectAllData();
      const path = await window.posAPI.exportBackup(JSON.stringify(data, null, 2));
      if (path) Utils.toast('Backup saved to ' + path, 'success');
    } catch (err) {
      Utils.toast('Backup failed: ' + err.message, 'error');
    }
  }

  async function restore() {
    if (!window.posAPI) return;
    const ok = await Utils.confirmDialog({
      title: 'Restore Database',
      message: 'This will replace ALL current data with the contents of the backup file. This cannot be undone. Continue?',
      confirmText: 'Restore',
    });
    if (!ok) return;

    try {
      const content = await window.posAPI.importBackup();
      if (!content) return;
      const data = JSON.parse(content);
      if (!data.tables) throw new Error('Invalid backup file format');

      await db.transaction(
        'rw',
        db.products,
        db.cart_items,
        db.sales,
        db.settings,
        db.customers,
        db.held_carts,
        db.suppliers,
        db.sales_orders,
        db.credit_payments,
        async () => {
          for (const table of TABLES) {
            await db[table].clear();
            const rows = data.tables[table];
            if (Array.isArray(rows) && rows.length) {
              await db[table].bulkAdd(rows);
            }
          }
        }
      );

      Utils.toast('Database restored successfully. Reloading...', 'success');
      setTimeout(() => window.location.reload(), 1200);
    } catch (err) {
      Utils.toast('Restore failed: ' + err.message, 'error');
    }
  }

  return { runAutoBackup, exportManual, restore, collectAllData };
})();
