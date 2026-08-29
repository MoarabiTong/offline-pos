const Customers = (() => {
  let allCustomers = [];
  let editingId = null;

  function render() {
    return `
      <div class="d-flex justify-content-between align-items-center mb-4">
        <h2 class="mb-0">Customers</h2>
        <button class="btn btn-primary" id="btn-add-customer"><i class="bi bi-plus-lg"></i> Add Customer</button>
      </div>

      <div class="card stat-card p-3 mb-3">
        <input type="text" class="form-control" id="customer-search" placeholder="Search by name, phone, or email..." />
      </div>

      <div class="card stat-card p-0">
        <div class="table-responsive">
          <table class="table table-hover table-hover-clickable mb-0">
            <thead>
              <tr>
                <th>Name</th>
                <th>Phone</th>
                <th>Email</th>
                <th>Total Spent</th>
                <th>Credit Balance</th>
                <th></th>
              </tr>
            </thead>
            <tbody id="customers-table-body"></tbody>
          </table>
        </div>
      </div>

      <div class="modal fade" id="customer-modal" tabindex="-1">
        <div class="modal-dialog">
          <div class="modal-content">
            <div class="modal-header">
              <h5 class="modal-title" id="customer-modal-title">Add Customer</h5>
              <button type="button" class="btn-close" data-bs-dismiss="modal"></button>
            </div>
            <div class="modal-body">
              <form id="customer-form">
                <div class="mb-3">
                  <label class="form-label">Name *</label>
                  <input type="text" class="form-control" id="cf-name" required />
                </div>
                <div class="mb-3">
                  <label class="form-label">Phone</label>
                  <input type="text" class="form-control" id="cf-phone" />
                </div>
                <div class="mb-3">
                  <label class="form-label">Email</label>
                  <input type="text" class="form-control" id="cf-email" />
                </div>
                <div class="mb-3">
                  <label class="form-label">Address</label>
                  <textarea class="form-control" id="cf-address" rows="2"></textarea>
                </div>
              </form>
            </div>
            <div class="modal-footer">
              <button type="button" class="btn btn-secondary" data-bs-dismiss="modal">Cancel</button>
              <button type="button" class="btn btn-primary" id="btn-save-customer">Save</button>
            </div>
          </div>
        </div>
      </div>

      <div class="modal fade" id="customer-detail-modal" tabindex="-1">
        <div class="modal-dialog modal-dialog-scrollable modal-lg">
          <div class="modal-content">
            <div class="modal-header">
              <h5 class="modal-title">Customer Details</h5>
              <button type="button" class="btn-close" data-bs-dismiss="modal"></button>
            </div>
            <div class="modal-body" id="customer-detail-body"></div>
            <div class="modal-footer">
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
    await loadCustomers();

    document.getElementById('btn-add-customer').addEventListener('click', () => openModal());
    document.getElementById('btn-save-customer').addEventListener('click', saveCustomer);
    document.getElementById('customer-search').addEventListener('input', (e) => {
      renderTable(filterCustomers(e.target.value));
    });

    document.getElementById('customers-table-body').addEventListener('click', async (e) => {
      const editBtn = e.target.closest('.btn-edit-customer');
      const delBtn = e.target.closest('.btn-delete-customer');
      const viewBtn = e.target.closest('.btn-view-customer');
      if (editBtn) {
        const id = Number(editBtn.dataset.id);
        openModal(allCustomers.find((c) => c.id === id));
      } else if (delBtn) {
        const id = Number(delBtn.dataset.id);
        const ok = await Utils.confirmDialog({
          title: 'Delete Customer',
          message: 'Are you sure you want to delete this customer? This cannot be undone.',
          confirmText: 'Delete',
        });
        if (ok) {
          await db.customers.delete(id);
          Utils.toast('Customer deleted', 'success');
          await loadCustomers();
        }
      } else if (viewBtn) {
        await showDetail(Number(viewBtn.dataset.id));
      }
    });

    document.getElementById('customer-detail-body').addEventListener('click', async (e) => {
      const btn = e.target.closest('.btn-record-payment');
      if (!btn) return;
      await recordPayment(Number(btn.dataset.saleId));
    });
  }

  async function loadCustomers() {
    allCustomers = await db.customers.orderBy('name').toArray();
    renderTable(allCustomers);
  }

  function filterCustomers(query) {
    const q = query.trim().toLowerCase();
    if (!q) return allCustomers;
    return allCustomers.filter(
      (c) =>
        (c.name || '').toLowerCase().includes(q) ||
        (c.phone || '').toLowerCase().includes(q) ||
        (c.email || '').toLowerCase().includes(q)
    );
  }

  function renderTable(list) {
    const tbody = document.getElementById('customers-table-body');
    if (list.length === 0) {
      tbody.innerHTML = `<tr><td colspan="6" class="text-center text-muted py-4">No customers found.</td></tr>`;
      return;
    }
    tbody.innerHTML = list
      .map(
        (c) => `
      <tr>
        <td>${Utils.escapeHtml(c.name)}</td>
        <td>${Utils.escapeHtml(c.phone || '-')}</td>
        <td>${Utils.escapeHtml(c.email || '-')}</td>
        <td>${Utils.money(c.total_spent || 0)}</td>
        <td class="${(c.credit_balance || 0) > 0 ? 'fw-bold text-danger' : ''}">${Utils.money(c.credit_balance || 0)}</td>
        <td class="text-end">
          <button class="btn btn-sm btn-outline-secondary btn-view-customer" data-id="${c.id}"><i class="bi bi-eye"></i></button>
          <button class="btn btn-sm btn-outline-primary btn-edit-customer" data-id="${c.id}"><i class="bi bi-pencil"></i></button>
          <button class="btn btn-sm btn-outline-danger btn-delete-customer" data-id="${c.id}"><i class="bi bi-trash"></i></button>
        </td>
      </tr>`
      )
      .join('');
  }

  function openModal(customer = null) {
    editingId = customer ? customer.id : null;
    document.getElementById('customer-modal-title').textContent = customer ? 'Edit Customer' : 'Add Customer';
    document.getElementById('cf-name').value = customer ? customer.name : '';
    document.getElementById('cf-phone').value = customer ? customer.phone || '' : '';
    document.getElementById('cf-email').value = customer ? customer.email || '' : '';
    document.getElementById('cf-address').value = customer ? customer.address || '' : '';
    bootstrap.Modal.getOrCreateInstance(document.getElementById('customer-modal')).show();
  }

  async function saveCustomer() {
    const name = document.getElementById('cf-name').value.trim();
    if (!name) {
      Utils.toast('Customer name is required', 'error');
      return;
    }
    const data = {
      name,
      phone: document.getElementById('cf-phone').value.trim(),
      email: document.getElementById('cf-email').value.trim(),
      address: document.getElementById('cf-address').value.trim(),
    };
    try {
      if (editingId) {
        await db.customers.update(editingId, data);
        Utils.toast('Customer updated', 'success');
      } else {
        data.total_spent = 0;
        data.credit_balance = 0;
        data.created_at = new Date().toISOString();
        await db.customers.add(data);
        Utils.toast('Customer added', 'success');
      }
      bootstrap.Modal.getInstance(document.getElementById('customer-modal')).hide();
      await loadCustomers();
    } catch (err) {
      Utils.toast('Error saving customer: ' + err.message, 'error');
    }
  }

  async function showDetail(id) {
    const customer = await db.customers.get(id);
    if (!customer) return;
    const sales = (await db.sales.where('customer_id').equals(id).toArray())
      .concat(await db.sales.where('customer_name').equalsIgnoreCase(customer.name).and((s) => !s.customer_id).toArray())
      .sort((a, b) => new Date(b.timestamp) - new Date(a.timestamp));
    const payments = (await db.credit_payments.where('customer_id').equals(id).toArray()).sort(
      (a, b) => new Date(b.timestamp) - new Date(a.timestamp)
    );

    const body = document.getElementById('customer-detail-body');
    body.innerHTML = `
      <div class="row mb-3">
        <div class="col-6"><strong>Name:</strong> ${Utils.escapeHtml(customer.name)}</div>
        <div class="col-6"><strong>Phone:</strong> ${Utils.escapeHtml(customer.phone || '-')}</div>
        <div class="col-6"><strong>Email:</strong> ${Utils.escapeHtml(customer.email || '-')}</div>
        <div class="col-6"><strong>Total Spent:</strong> ${Utils.money(customer.total_spent || 0)}</div>
        <div class="col-6"><strong>Credit Balance:</strong> <span class="${(customer.credit_balance || 0) > 0 ? 'fw-bold text-danger' : ''}">${Utils.money(customer.credit_balance || 0)}</span></div>
      </div>
      <h6>Sales History</h6>
      <table class="table table-sm mb-3">
        <thead><tr><th>Date</th><th>Transaction</th><th>Type</th><th>Total</th><th>Balance Due</th></tr></thead>
        <tbody>
          ${
            sales.length
              ? sales
                  .map(
                    (s) => `<tr>
              <td>${Utils.formatDate(s.timestamp)}</td>
              <td>${Utils.escapeHtml(s.transaction_id)}</td>
              <td>${s.sale_type === 'credit' ? 'Credit' : 'Cash'}</td>
              <td>${Utils.money(s.total)}</td>
              <td>${(s.balance_due || 0) > 0 ? `<span class="fw-bold text-danger">${Utils.money(s.balance_due)}</span> <button class="btn btn-sm btn-outline-success btn-record-payment" data-sale-id="${s.id}">Pay</button>` : '-'}</td>
            </tr>`
                  )
                  .join('')
              : '<tr><td colspan="5" class="text-center text-muted">No sales yet.</td></tr>'
          }
        </tbody>
      </table>
      <h6>Payment History</h6>
      <table class="table table-sm mb-0">
        <thead><tr><th>Date</th><th>Amount</th></tr></thead>
        <tbody>
          ${
            payments.length
              ? payments.map((p) => `<tr><td>${Utils.formatDate(p.timestamp)}</td><td>${Utils.money(p.amount)}</td></tr>`).join('')
              : '<tr><td colspan="2" class="text-center text-muted">No payments recorded.</td></tr>'
          }
        </tbody>
      </table>
    `;
    bootstrap.Modal.getOrCreateInstance(document.getElementById('customer-detail-modal')).show();
  }

  async function recordPayment(saleId) {
    const sale = await db.sales.get(saleId);
    if (!sale) return;
    const input = prompt(`Record payment for ${sale.transaction_id} (balance due ${Utils.money(sale.balance_due)}):`, sale.balance_due.toFixed(2));
    if (input === null) return;
    const amount = parseFloat(input);
    if (isNaN(amount) || amount <= 0) {
      Utils.toast('Enter a valid payment amount', 'error');
      return;
    }
    if (amount > sale.balance_due + 0.001) {
      Utils.toast('Payment exceeds balance due', 'error');
      return;
    }
    await db.transaction('rw', db.sales, db.customers, db.credit_payments, async () => {
      await db.credit_payments.add({
        sale_id: saleId,
        customer_id: sale.customer_id,
        amount,
        timestamp: new Date().toISOString(),
      });
      await db.sales.update(saleId, {
        amount_paid: (sale.amount_paid || 0) + amount,
        balance_due: sale.balance_due - amount,
      });
      if (sale.customer_id) {
        const customer = await db.customers.get(sale.customer_id);
        if (customer) {
          await db.customers.update(sale.customer_id, {
            credit_balance: Math.max(0, (customer.credit_balance || 0) - amount),
          });
        }
      }
    });
    Utils.toast('Payment recorded', 'success');
    await loadCustomers();
    await showDetail(sale.customer_id);
  }

  return { render, mount };
})();
