const Settings = (() => {
  function render() {
    return `
      <div class="d-flex justify-content-between align-items-center mb-4">
        <h2 class="mb-0">Settings</h2>
      </div>

      <div class="row g-3">
        <div class="col-md-7">
          <div class="card stat-card p-4 mb-3">
            <h5 class="mb-3">Store Information</h5>
            <div class="mb-3">
              <label class="form-label">Store Name</label>
              <input type="text" class="form-control" id="s-store-name" />
            </div>
            <div class="mb-3">
              <label class="form-label">Address</label>
              <input type="text" class="form-control" id="s-store-address" />
            </div>
            <div class="mb-3">
              <label class="form-label">Phone</label>
              <input type="text" class="form-control" id="s-store-phone" />
            </div>
            <div class="row">
              <div class="col-6 mb-3">
                <label class="form-label">Tax Rate (%)</label>
                <input type="number" min="0" step="0.01" class="form-control" id="s-tax-rate" />
              </div>
              <div class="col-6 mb-3">
                <label class="form-label">Currency Symbol</label>
                <input type="text" class="form-control" id="s-currency-symbol" maxlength="3" />
              </div>
            </div>
            <div class="mb-3">
              <label class="form-label">Low Stock Alert Threshold</label>
              <input type="number" min="0" class="form-control" id="s-low-stock" />
            </div>
            <div class="mb-3">
              <label class="form-label">Receipt Footer Message</label>
              <textarea class="form-control" id="s-receipt-footer" rows="2"></textarea>
            </div>
            <button class="btn btn-primary" id="btn-save-settings">Save Settings</button>
          </div>
        </div>

        <div class="col-md-5">
          <div class="card stat-card p-4 mb-3">
            <h5 class="mb-3">Database Backup</h5>
            <p class="text-muted small">Auto-backups run daily at 2:00 AM and keep the last 30 days. Backups folder: <code id="backups-path">-</code></p>
            <button class="btn btn-outline-primary w-100 mb-2" id="btn-backup-now"><i class="bi bi-download"></i> Backup Database Now</button>
            <button class="btn btn-outline-warning w-100" id="btn-restore-db"><i class="bi bi-upload"></i> Restore Database</button>
          </div>
        </div>
      </div>
    `;
  }

  async function mount() {
    const settings = await getAllSettings();
    document.getElementById('s-store-name').value = settings.store_name;
    document.getElementById('s-store-address').value = settings.store_address;
    document.getElementById('s-store-phone').value = settings.store_phone;
    document.getElementById('s-tax-rate').value = settings.tax_rate;
    document.getElementById('s-currency-symbol').value = settings.currency_symbol;
    document.getElementById('s-low-stock').value = settings.low_stock_threshold;
    document.getElementById('s-receipt-footer').value = settings.receipt_footer;

    if (window.posAPI) {
      const dir = await window.posAPI.getBackupsDir();
      document.getElementById('backups-path').textContent = dir;
    }

    document.getElementById('btn-save-settings').addEventListener('click', saveSettings);
    document.getElementById('btn-backup-now').addEventListener('click', () => Backup.exportManual());
    document.getElementById('btn-restore-db').addEventListener('click', () => Backup.restore());
  }

  async function saveSettings() {
    await setSetting('store_name', document.getElementById('s-store-name').value.trim());
    await setSetting('store_address', document.getElementById('s-store-address').value.trim());
    await setSetting('store_phone', document.getElementById('s-store-phone').value.trim());
    await setSetting('tax_rate', parseFloat(document.getElementById('s-tax-rate').value) || 0);
    await setSetting('currency_symbol', document.getElementById('s-currency-symbol').value.trim() || '$');
    await setSetting('low_stock_threshold', parseInt(document.getElementById('s-low-stock').value, 10) || 0);
    await setSetting('receipt_footer', document.getElementById('s-receipt-footer').value.trim());

    const updated = await getAllSettings();
    Utils.setCurrencySymbol(updated.currency_symbol);
    Utils.toast('Settings saved', 'success');
  }

  return { render, mount };
})();
