const Till = (() => {
  function render() {
    const today = new Date().toISOString().slice(0, 10);
    return `
      <div class="d-flex justify-content-between align-items-center mb-4">
        <h2 class="mb-0">Till Enquiry</h2>
        <input type="date" class="form-control" id="till-date" style="max-width:200px" value="${today}" />
      </div>

      <div class="row g-3 mb-3">
        <div class="col-md-3">
          <div class="card stat-card p-3">
            <div class="stat-label">Cash Sales</div>
            <div class="stat-value text-success" id="till-cash">$0.00</div>
          </div>
        </div>
        <div class="col-md-3">
          <div class="card stat-card p-3">
            <div class="stat-label">Card Sales</div>
            <div class="stat-value" id="till-card">$0.00</div>
          </div>
        </div>
        <div class="col-md-3">
          <div class="card stat-card p-3">
            <div class="stat-label">Mobile Money</div>
            <div class="stat-value" id="till-mobile">$0.00</div>
          </div>
        </div>
        <div class="col-md-3">
          <div class="card stat-card p-3">
            <div class="stat-label">Credit Sales</div>
            <div class="stat-value text-warning" id="till-credit">$0.00</div>
          </div>
        </div>
      </div>

      <div class="row g-3 mb-3">
        <div class="col-md-4">
          <div class="card stat-card p-3">
            <div class="stat-label">Cash Refunds</div>
            <div class="stat-value text-danger" id="till-refunds">$0.00</div>
          </div>
        </div>
        <div class="col-md-4">
          <div class="card stat-card p-3">
            <div class="stat-label">Net Cash in Till</div>
            <div class="stat-value" id="till-net-cash">$0.00</div>
          </div>
        </div>
        <div class="col-md-4">
          <div class="card stat-card p-3">
            <div class="stat-label">Total Transactions</div>
            <div class="stat-value" id="till-count">0</div>
          </div>
        </div>
      </div>

      <div class="card stat-card p-0">
        <div class="table-responsive">
          <table class="table table-hover mb-0">
            <thead>
              <tr>
                <th>Time</th>
                <th>Transaction</th>
                <th>Type</th>
                <th>Payment</th>
                <th>Total</th>
                <th>Status</th>
              </tr>
            </thead>
            <tbody id="till-table-body"></tbody>
          </table>
        </div>
      </div>
    `;
  }

  async function mount() {
    const settings = await getAllSettings();
    Utils.setCurrencySymbol(settings.currency_symbol);

    document.getElementById('till-date').addEventListener('change', loadForDate);
    await loadForDate();
  }

  async function loadForDate() {
    const dateStr = document.getElementById('till-date').value;
    const dayStart = new Date(dateStr);
    dayStart.setHours(0, 0, 0, 0);
    const dayEnd = new Date(dayStart);
    dayEnd.setDate(dayEnd.getDate() + 1);

    const allSales = await db.sales.toArray();
    const dayTransactions = allSales
      .filter((s) => {
        const t = new Date(s.timestamp);
        return t >= dayStart && t < dayEnd;
      })
      .sort((a, b) => new Date(a.timestamp) - new Date(b.timestamp));

    const active = dayTransactions.filter((s) => !s.refunded);
    const cash = active.filter((s) => s.payment_method === 'Cash').reduce((sum, s) => sum + s.total, 0);
    const card = active.filter((s) => s.payment_method === 'Card').reduce((sum, s) => sum + s.total, 0);
    const mobile = active.filter((s) => s.payment_method === 'Mobile Money').reduce((sum, s) => sum + s.total, 0);
    const credit = active.filter((s) => s.sale_type === 'credit').reduce((sum, s) => sum + s.total, 0);
    const cashRefunds = dayTransactions
      .filter((s) => s.refunded && s.payment_method === 'Cash')
      .reduce((sum, s) => sum + s.total, 0);

    document.getElementById('till-cash').textContent = Utils.money(cash);
    document.getElementById('till-card').textContent = Utils.money(card);
    document.getElementById('till-mobile').textContent = Utils.money(mobile);
    document.getElementById('till-credit').textContent = Utils.money(credit);
    document.getElementById('till-refunds').textContent = Utils.money(cashRefunds);
    document.getElementById('till-net-cash').textContent = Utils.money(cash - cashRefunds);
    document.getElementById('till-count').textContent = dayTransactions.length;

    const tbody = document.getElementById('till-table-body');
    if (dayTransactions.length === 0) {
      tbody.innerHTML = `<tr><td colspan="6" class="text-center text-muted py-4">No transactions for this date.</td></tr>`;
      return;
    }
    tbody.innerHTML = dayTransactions
      .map(
        (s) => `
      <tr>
        <td>${new Date(s.timestamp).toLocaleTimeString()}</td>
        <td>${Utils.escapeHtml(s.transaction_id)}</td>
        <td>${s.sale_type === 'credit' ? 'Credit' : 'Cash Sale'}</td>
        <td>${Utils.escapeHtml(s.payment_method)}</td>
        <td>${Utils.money(s.total)}</td>
        <td>${s.refunded ? '<span class="badge bg-danger">Refunded</span>' : '<span class="badge bg-success">Completed</span>'}</td>
      </tr>`
      )
      .join('');
  }

  return { render, mount };
})();
