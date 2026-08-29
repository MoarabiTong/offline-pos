const Sales = (() => {
  let allSales = [];

  function render() {
    return `
      <div class="d-flex justify-content-between align-items-center mb-4">
        <h2 class="mb-0">Sales History</h2>
      </div>

      <div class="row g-3 mb-3">
        <div class="col-md-3">
          <div class="card stat-card p-3">
            <div class="stat-label">Total Sales</div>
            <div class="stat-value" id="summary-total-sales">$0.00</div>
          </div>
        </div>
        <div class="col-md-3">
          <div class="card stat-card p-3">
            <div class="stat-label">Total Transactions</div>
            <div class="stat-value" id="summary-total-count">0</div>
          </div>
        </div>
        <div class="col-md-3">
          <div class="card stat-card p-3">
            <div class="stat-label">Average Ticket</div>
            <div class="stat-value" id="summary-avg-ticket">$0.00</div>
          </div>
        </div>
      </div>

      <div class="card stat-card p-3 mb-3">
        <div class="row g-2 align-items-end">
          <div class="col-md-3">
            <label class="form-label small mb-1">From</label>
            <input type="date" class="form-control" id="filter-date-from" />
          </div>
          <div class="col-md-3">
            <label class="form-label small mb-1">To</label>
            <input type="date" class="form-control" id="filter-date-to" />
          </div>
          <div class="col-md-3">
            <label class="form-label small mb-1">Search Transaction ID / Customer</label>
            <input type="text" class="form-control" id="filter-search" placeholder="Search..." />
          </div>
          <div class="col-md-2">
            <label class="form-label small mb-1">Type</label>
            <select class="form-select" id="filter-type">
              <option value="">All</option>
              <option value="cash">Cash</option>
              <option value="credit">Credit</option>
            </select>
          </div>
          <div class="col-md-2">
            <button class="btn btn-outline-secondary w-100" id="btn-clear-filters">Clear</button>
          </div>
        </div>
      </div>

      <div class="card stat-card p-0">
        <div class="table-responsive">
          <table class="table table-hover table-hover-clickable mb-0">
            <thead>
              <tr>
                <th>Date</th>
                <th>Transaction ID</th>
                <th>Customer</th>
                <th>Type</th>
                <th>Payment</th>
                <th>Total</th>
                <th>Status</th>
              </tr>
            </thead>
            <tbody id="sales-table-body"></tbody>
          </table>
        </div>
      </div>

      <div class="modal fade" id="sale-detail-modal" tabindex="-1">
        <div class="modal-dialog modal-dialog-scrollable">
          <div class="modal-content">
            <div class="modal-header">
              <h5 class="modal-title">Sale Details</h5>
              <button type="button" class="btn-close" data-bs-dismiss="modal"></button>
            </div>
            <div class="modal-body" id="sale-detail-body"></div>
            <div class="modal-footer">
              <button type="button" class="btn btn-danger" id="btn-refund-sale">Refund Sale</button>
              <button type="button" class="btn btn-secondary" data-bs-dismiss="modal">Close</button>
            </div>
          </div>
        </div>
      </div>
    `;
  }

  async function mount() {
    const settings = await getAllSettings();
    Utils.setCurrencySymbol(settings.currency_symbol);
    await loadSales();

    document.getElementById('filter-date-from').addEventListener('change', applyFilters);
    document.getElementById('filter-date-to').addEventListener('change', applyFilters);
    document.getElementById('filter-search').addEventListener('input', applyFilters);
    document.getElementById('filter-type').addEventListener('change', applyFilters);
    document.getElementById('btn-clear-filters').addEventListener('click', () => {
      document.getElementById('filter-date-from').value = '';
      document.getElementById('filter-date-to').value = '';
      document.getElementById('filter-search').value = '';
      document.getElementById('filter-type').value = '';
      applyFilters();
    });

    document.getElementById('sales-table-body').addEventListener('click', (e) => {
      const row = e.target.closest('tr');
      if (!row || !row.dataset.id) return;
      showSaleDetail(Number(row.dataset.id));
    });
  }

  async function loadSales() {
    allSales = await db.sales.orderBy('timestamp').reverse().toArray();
    renderTable(allSales);
    renderSummary(allSales);
  }

  function applyFilters() {
    const from = document.getElementById('filter-date-from').value;
    const to = document.getElementById('filter-date-to').value;
    const search = document.getElementById('filter-search').value.trim().toLowerCase();
    const type = document.getElementById('filter-type').value;

    let filtered = allSales;
    if (type) {
      filtered = filtered.filter((s) => (type === 'credit' ? s.sale_type === 'credit' : s.sale_type !== 'credit'));
    }
    if (from) {
      const fromDate = new Date(from);
      fromDate.setHours(0, 0, 0, 0);
      filtered = filtered.filter((s) => new Date(s.timestamp) >= fromDate);
    }
    if (to) {
      const toDate = new Date(to);
      toDate.setHours(23, 59, 59, 999);
      filtered = filtered.filter((s) => new Date(s.timestamp) <= toDate);
    }
    if (search) {
      filtered = filtered.filter(
        (s) =>
          s.transaction_id.toLowerCase().includes(search) ||
          (s.customer_name || '').toLowerCase().includes(search)
      );
    }
    renderTable(filtered);
    renderSummary(filtered);
  }

  function renderSummary(list) {
    const validSales = list.filter((s) => !s.refunded);
    const total = validSales.reduce((sum, s) => sum + s.total, 0);
    document.getElementById('summary-total-sales').textContent = Utils.money(total);
    document.getElementById('summary-total-count').textContent = validSales.length;
    document.getElementById('summary-avg-ticket').textContent = Utils.money(
      validSales.length ? total / validSales.length : 0
    );
  }

  function renderTable(list) {
    const tbody = document.getElementById('sales-table-body');
    if (list.length === 0) {
      tbody.innerHTML = `<tr><td colspan="7" class="text-center text-muted py-4">No sales found.</td></tr>`;
      return;
    }
    tbody.innerHTML = list
      .map(
        (s) => `
      <tr data-id="${s.id}">
        <td>${Utils.formatDate(s.timestamp)}</td>
        <td>${Utils.escapeHtml(s.transaction_id)}</td>
        <td>${Utils.escapeHtml(s.customer_name || '-')}</td>
        <td>${s.sale_type === 'credit' ? '<span class="badge bg-warning text-dark">Credit</span>' : '<span class="badge bg-info text-dark">Cash</span>'}</td>
        <td>${Utils.escapeHtml(s.payment_method)}</td>
        <td>${Utils.money(s.total)}</td>
        <td>${s.refunded ? '<span class="badge bg-danger">Refunded</span>' : '<span class="badge bg-success">Completed</span>'}</td>
      </tr>`
      )
      .join('');
  }

  async function showSaleDetail(saleId) {
    const sale = await db.sales.get(saleId);
    if (!sale) return;
    const body = document.getElementById('sale-detail-body');
    body.innerHTML = `
      <div class="mb-2"><strong>Transaction:</strong> ${Utils.escapeHtml(sale.transaction_id)}</div>
      <div class="mb-2"><strong>Date:</strong> ${Utils.formatDate(sale.timestamp)}</div>
      <div class="mb-2"><strong>Customer:</strong> ${Utils.escapeHtml(sale.customer_name || '-')}</div>
      <div class="mb-2"><strong>Payment Method:</strong> ${Utils.escapeHtml(sale.payment_method)}</div>
      ${sale.refunded ? '<div class="alert alert-danger py-1">This sale has been refunded.</div>' : ''}
      <table class="table table-sm">
        <thead><tr><th>Code</th><th>Item</th><th>Qty</th><th>Price</th><th>Disc</th><th>VAT</th><th>Subtotal</th></tr></thead>
        <tbody>
          ${sale.items
            .map(
              (i) => `<tr><td>${Utils.escapeHtml(i.code || '-')}</td><td>${Utils.escapeHtml(i.name)}</td><td>${i.quantity}</td><td>${Utils.money(i.unit_price)}</td><td>${Utils.money(i.discount_amount || 0)}</td><td>${Utils.money(i.vat_amount || 0)}</td><td>${Utils.money(i.subtotal)}</td></tr>`
            )
            .join('')}
        </tbody>
      </table>
      <div class="d-flex justify-content-between"><span>Subtotal</span><span>${Utils.money(sale.subtotal)}</span></div>
      <div class="d-flex justify-content-between"><span>Discount</span><span>-${Utils.money(sale.discount)}</span></div>
      <div class="d-flex justify-content-between"><span>Tax</span><span>${Utils.money(sale.tax)}</span></div>
      <div class="d-flex justify-content-between fw-bold"><span>Total</span><span>${Utils.money(sale.total)}</span></div>
      ${
        sale.sale_type === 'credit'
          ? `<div class="d-flex justify-content-between"><span>Amount Paid</span><span>${Utils.money(sale.amount_paid || 0)}</span></div>
             <div class="d-flex justify-content-between fw-bold text-danger"><span>Balance Due</span><span>${Utils.money(sale.balance_due || 0)}</span></div>`
          : ''
      }
    `;

    const refundBtn = document.getElementById('btn-refund-sale');
    refundBtn.disabled = !!sale.refunded;
    refundBtn.onclick = () => refundSale(sale.id);

    bootstrap.Modal.getOrCreateInstance(document.getElementById('sale-detail-modal')).show();
  }

  async function refundSale(saleId) {
    const ok = await Utils.confirmDialog({
      title: 'Refund Sale',
      message: 'This will restore stock quantities and mark the sale as refunded. Continue?',
      confirmText: 'Refund',
    });
    if (!ok) return;

    try {
      await db.transaction('rw', db.products, db.sales, async () => {
        const sale = await db.sales.get(saleId);
        if (!sale || sale.refunded) throw new Error('Sale not found or already refunded');
        for (const item of sale.items) {
          const product = await db.products.get(item.product_id);
          if (product) {
            await db.products.update(product.id, { stock_quantity: product.stock_quantity + item.quantity });
          }
        }
        await db.sales.update(saleId, { refunded: true, refunded_at: new Date().toISOString() });
      });
      Utils.toast('Sale refunded successfully', 'success');
      bootstrap.Modal.getInstance(document.getElementById('sale-detail-modal')).hide();
      await loadSales();
    } catch (err) {
      Utils.toast('Refund failed: ' + err.message, 'error');
    }
  }

  return { render, mount };
})();
