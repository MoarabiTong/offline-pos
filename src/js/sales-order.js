const SalesOrder = (() => {
  let allOrders = [];
  let allProducts = [];
  let allCustomers = [];
  let orderLines = [];
  let settingsCache = null;
  let pendingConversion = null;

  function render() {
    return `
      <div class="d-flex justify-content-between align-items-center mb-4">
        <h2 class="mb-0">Sales Order</h2>
        <button class="btn btn-primary" id="btn-new-order"><i class="bi bi-plus-lg"></i> New Order</button>
      </div>

      <div class="card stat-card p-0">
        <div class="table-responsive">
          <table class="table table-hover mb-0">
            <thead>
              <tr>
                <th>Order #</th>
                <th>Date</th>
                <th>Customer</th>
                <th>Total</th>
                <th>Status</th>
                <th></th>
              </tr>
            </thead>
            <tbody id="orders-table-body"></tbody>
          </table>
        </div>
      </div>

      <div class="modal fade" id="order-modal" tabindex="-1">
        <div class="modal-dialog modal-lg modal-dialog-scrollable">
          <div class="modal-content">
            <div class="modal-header">
              <h5 class="modal-title">New Sales Order</h5>
              <button type="button" class="btn-close" data-bs-dismiss="modal"></button>
            </div>
            <div class="modal-body">
              <div class="mb-3">
                <label class="form-label">Customer (optional)</label>
                <select class="form-select" id="order-customer-select">
                  <option value="">Walk-in</option>
                </select>
              </div>
              <div class="mb-3">
                <label class="form-label">Add Product</label>
                <select class="form-select" id="order-product-select">
                  <option value="">Select product...</option>
                </select>
              </div>
              <table class="table table-sm">
                <thead>
                  <tr><th>Product</th><th>Qty</th><th>Price</th><th>Discount %</th><th>Line Total</th><th></th></tr>
                </thead>
                <tbody id="order-lines-body"></tbody>
              </table>
              <div class="d-flex justify-content-end fw-bold fs-5">
                <span>Order Total:&nbsp;</span><span id="order-total">$0.00</span>
              </div>
            </div>
            <div class="modal-footer">
              <button type="button" class="btn btn-secondary" data-bs-dismiss="modal">Cancel</button>
              <button type="button" class="btn btn-primary" id="btn-save-order">Save Order</button>
            </div>
          </div>
        </div>
      </div>

      <div class="modal fade" id="convert-order-modal" tabindex="-1">
        <div class="modal-dialog modal-dialog-centered">
          <div class="modal-content">
            <div class="modal-header">
              <h5 class="modal-title">Convert Order</h5>
              <button type="button" class="btn-close" data-bs-dismiss="modal"></button>
            </div>
            <div class="modal-body">
              <p>Convert this order to a completed sale. Stock will be deducted now.</p>
              <div class="mb-3">
                <label class="form-label">Payment Method</label>
                <select class="form-select" id="convert-payment-method">
                  <option value="Cash">Cash (paid in full now)</option>
                  <option value="Card">Card (paid in full now)</option>
                  <option value="Credit">Credit (customer required)</option>
                </select>
              </div>
            </div>
            <div class="modal-footer">
              <button type="button" class="btn btn-secondary" data-bs-dismiss="modal">Cancel</button>
              <button type="button" class="btn btn-primary" id="btn-confirm-convert">Convert</button>
            </div>
          </div>
        </div>
      </div>
    `;
  }

  async function mount() {
    settingsCache = await getAllSettings();
    Utils.setCurrencySymbol(settingsCache.currency_symbol);
    allProducts = await db.products.toArray();
    allCustomers = await db.customers.orderBy('name').toArray();
    populateSelects();
    await loadOrders();

    document.getElementById('btn-new-order').addEventListener('click', openNewOrderModal);
    document.getElementById('btn-save-order').addEventListener('click', saveOrder);
    document.getElementById('order-product-select').addEventListener('change', (e) => {
      const id = Number(e.target.value);
      if (!id) return;
      addLine(id);
      e.target.value = '';
    });
    document.getElementById('order-lines-body').addEventListener('click', (e) => {
      const btn = e.target.closest('.btn-remove-line');
      if (!btn) return;
      orderLines.splice(Number(btn.dataset.idx), 1);
      renderLines();
    });
    document.getElementById('order-lines-body').addEventListener('input', (e) => {
      const row = e.target.closest('tr');
      if (!row) return;
      const idx = Number(row.dataset.idx);
      if (e.target.classList.contains('line-qty')) orderLines[idx].qty = Math.max(1, parseInt(e.target.value, 10) || 1);
      if (e.target.classList.contains('line-price')) orderLines[idx].price = parseFloat(e.target.value) || 0;
      if (e.target.classList.contains('line-discount')) orderLines[idx].discountPercent = Math.max(0, parseFloat(e.target.value) || 0);
      renderLines(true);
    });

    document.getElementById('orders-table-body').addEventListener('click', async (e) => {
      const cashBtn = e.target.closest('.btn-convert-cash');
      const creditBtn = e.target.closest('.btn-convert-credit');
      const cancelBtn = e.target.closest('.btn-cancel-order');
      const delBtn = e.target.closest('.btn-delete-order');
      if (cashBtn) await convertOrder(Number(cashBtn.dataset.id), 'cash');
      else if (creditBtn) await convertOrder(Number(creditBtn.dataset.id), 'credit');
      else if (cancelBtn) await cancelOrder(Number(cancelBtn.dataset.id));
      else if (delBtn) await deleteOrder(Number(delBtn.dataset.id));
    });
  }

  function populateSelects() {
    const customerSelect = document.getElementById('order-customer-select');
    customerSelect.innerHTML =
      '<option value="">Walk-in</option>' +
      allCustomers.map((c) => `<option value="${c.id}">${Utils.escapeHtml(c.name)}</option>`).join('');

    const productSelect = document.getElementById('order-product-select');
    productSelect.innerHTML =
      '<option value="">Select product...</option>' +
      allProducts.map((p) => `<option value="${p.id}">${Utils.escapeHtml(p.name)} (${Utils.escapeHtml(p.barcode || '-')})</option>`).join('');
  }

  function openNewOrderModal() {
    orderLines = [];
    document.getElementById('order-customer-select').value = '';
    renderLines();
    bootstrap.Modal.getOrCreateInstance(document.getElementById('order-modal')).show();
  }

  function addLine(productId) {
    const product = allProducts.find((p) => p.id === productId);
    if (!product) return;
    const existing = orderLines.find((l) => l.productId === productId);
    if (existing) {
      existing.qty += 1;
    } else {
      orderLines.push({ productId, name: product.name, price: product.price, qty: 1, discountPercent: 0 });
    }
    renderLines();
  }

  function lineTotal(line) {
    const sub = line.price * line.qty;
    return sub - sub * (line.discountPercent / 100);
  }

  function renderLines(skipRebuildInputs) {
    const tbody = document.getElementById('order-lines-body');
    if (orderLines.length === 0) {
      tbody.innerHTML = `<tr><td colspan="6" class="text-center text-muted py-3">No items added.</td></tr>`;
    } else if (!skipRebuildInputs) {
      tbody.innerHTML = orderLines
        .map(
          (l, idx) => `
        <tr data-idx="${idx}">
          <td>${Utils.escapeHtml(l.name)}</td>
          <td><input type="number" min="1" class="form-control form-control-sm line-qty" value="${l.qty}" style="width:70px"/></td>
          <td><input type="number" min="0" step="0.01" class="form-control form-control-sm line-price" value="${l.price}" style="width:90px"/></td>
          <td><input type="number" min="0" step="0.01" class="form-control form-control-sm line-discount" value="${l.discountPercent}" style="width:80px"/></td>
          <td class="line-total-cell">${Utils.money(lineTotal(l))}</td>
          <td><button class="btn btn-sm btn-outline-danger btn-remove-line" data-idx="${idx}"><i class="bi bi-x"></i></button></td>
        </tr>`
        )
        .join('');
    } else {
      tbody.querySelectorAll('tr').forEach((row) => {
        const idx = Number(row.dataset.idx);
        const l = orderLines[idx];
        if (l) row.querySelector('.line-total-cell').textContent = Utils.money(lineTotal(l));
      });
    }
    const total = orderLines.reduce((sum, l) => sum + lineTotal(l), 0);
    document.getElementById('order-total').textContent = Utils.money(total);
  }

  async function saveOrder() {
    if (orderLines.length === 0) {
      Utils.toast('Add at least one item to the order', 'error');
      return;
    }
    const customerId = document.getElementById('order-customer-select').value;
    const customer = customerId ? allCustomers.find((c) => c.id === Number(customerId)) : null;
    const total = orderLines.reduce((sum, l) => sum + lineTotal(l), 0);

    await db.sales_orders.add({
      order_number: genOrderNumber(),
      customer_id: customer ? customer.id : null,
      customer_name: customer ? customer.name : 'Walk-in',
      items: orderLines.map((l) => ({
        product_id: l.productId,
        name: l.name,
        quantity: l.qty,
        unit_price: l.price,
        discount_percent: l.discountPercent,
        subtotal: lineTotal(l),
      })),
      total,
      status: 'pending',
      created_at: new Date().toISOString(),
    });

    Utils.toast('Sales order saved', 'success');
    bootstrap.Modal.getInstance(document.getElementById('order-modal')).hide();
    await loadOrders();
  }

  async function loadOrders() {
    allOrders = await db.sales_orders.orderBy('created_at').reverse().toArray();
    renderTable(allOrders);
  }

  function statusBadge(status) {
    if (status === 'converted') return '<span class="badge bg-success">Converted</span>';
    if (status === 'cancelled') return '<span class="badge bg-danger">Cancelled</span>';
    return '<span class="badge bg-warning text-dark">Pending</span>';
  }

  function renderTable(list) {
    const tbody = document.getElementById('orders-table-body');
    if (list.length === 0) {
      tbody.innerHTML = `<tr><td colspan="6" class="text-center text-muted py-4">No sales orders yet.</td></tr>`;
      return;
    }
    tbody.innerHTML = list
      .map(
        (o) => `
      <tr>
        <td>${Utils.escapeHtml(o.order_number)}</td>
        <td>${Utils.formatDate(o.created_at)}</td>
        <td>${Utils.escapeHtml(o.customer_name || 'Walk-in')}</td>
        <td>${Utils.money(o.total)}</td>
        <td>${statusBadge(o.status)}</td>
        <td class="text-end">
          ${
            o.status === 'pending'
              ? `<button class="btn btn-sm btn-outline-success btn-convert-cash" data-id="${o.id}">Convert to Cash</button>
                 <button class="btn btn-sm btn-outline-warning btn-convert-credit" data-id="${o.id}">Convert to Credit</button>
                 <button class="btn btn-sm btn-outline-secondary btn-cancel-order" data-id="${o.id}">Cancel</button>`
              : ''
          }
          ${o.status !== 'converted' ? `<button class="btn btn-sm btn-outline-danger btn-delete-order" data-id="${o.id}"><i class="bi bi-trash"></i></button>` : ''}
        </td>
      </tr>`
      )
      .join('');
  }

  async function cancelOrder(id) {
    const ok = await Utils.confirmDialog({ title: 'Cancel Order', message: 'Cancel this sales order?', confirmText: 'Cancel Order' });
    if (!ok) return;
    await db.sales_orders.update(id, { status: 'cancelled' });
    Utils.toast('Order cancelled', 'success');
    await loadOrders();
  }

  async function deleteOrder(id) {
    const ok = await Utils.confirmDialog({ title: 'Delete Order', message: 'Delete this sales order permanently?', confirmText: 'Delete' });
    if (!ok) return;
    await db.sales_orders.delete(id);
    Utils.toast('Order deleted', 'success');
    await loadOrders();
  }

  async function convertOrder(id, defaultType) {
    pendingConversion = id;
    document.getElementById('convert-payment-method').value = defaultType === 'credit' ? 'Credit' : 'Cash';
    bootstrap.Modal.getOrCreateInstance(document.getElementById('convert-order-modal')).show();
    document.getElementById('btn-confirm-convert').onclick = () => doConvert(id);
  }

  async function doConvert(id) {
    const order = await db.sales_orders.get(id);
    if (!order || order.status !== 'pending') return;
    const method = document.getElementById('convert-payment-method').value;

    try {
      let sale;
      await db.transaction('rw', db.products, db.sales, db.customers, db.sales_orders, async () => {
        for (const item of order.items) {
          const product = await db.products.get(item.product_id);
          if (!product || product.stock_quantity < item.quantity) {
            throw new Error(`Insufficient stock for ${item.name}`);
          }
        }
        const taxRate = settingsCache.tax_rate;
        const saleItems = [];
        let subtotal = 0;
        let discountTotal = 0;
        let taxTotal = 0;
        for (const item of order.items) {
          const product = await db.products.get(item.product_id);
          await db.products.update(product.id, { stock_quantity: product.stock_quantity - item.quantity });
          const lineSub = item.unit_price * item.quantity;
          const discountAmt = lineSub * ((item.discount_percent || 0) / 100);
          const taxable = lineSub - discountAmt;
          const vat = taxable * (taxRate / 100);
          subtotal += lineSub;
          discountTotal += discountAmt;
          taxTotal += vat;
          saleItems.push({
            product_id: item.product_id,
            code: product.barcode || '',
            name: item.name,
            description: product.description || '',
            quantity: item.quantity,
            unit_price: item.unit_price,
            cost_price: product.cost || 0,
            discount_type: 'percent',
            discount_value: item.discount_percent || 0,
            discount_amount: discountAmt,
            vat_amount: vat,
            subtotal: taxable,
          });
        }
        const total = subtotal - discountTotal + taxTotal;
        const isCredit = method === 'Credit';

        if (isCredit && !order.customer_id) {
          throw new Error('A customer must be assigned to convert this order to a credit sale');
        }

        sale = {
          transaction_id: genTransactionId(),
          sale_type: isCredit ? 'credit' : 'cash',
          customer_id: order.customer_id || null,
          order_id: order.id,
          items: saleItems,
          subtotal,
          discount: discountTotal,
          tax: taxTotal,
          total,
          payment_method: method,
          cash_received: isCredit ? null : total,
          change: 0,
          amount_paid: isCredit ? 0 : total,
          balance_due: isCredit ? total : 0,
          customer_name: order.customer_name || null,
          timestamp: new Date().toISOString(),
        };
        await db.sales.add(sale);

        if (isCredit && order.customer_id) {
          const customer = await db.customers.get(order.customer_id);
          if (customer) {
            await db.customers.update(order.customer_id, {
              total_spent: (customer.total_spent || 0) + total,
              credit_balance: (customer.credit_balance || 0) + total,
            });
          }
        } else if (order.customer_id) {
          const customer = await db.customers.get(order.customer_id);
          if (customer) {
            await db.customers.update(order.customer_id, { total_spent: (customer.total_spent || 0) + total });
          }
        }

        await db.sales_orders.update(order.id, { status: 'converted', converted_sale_id: sale.id });
      });

      bootstrap.Modal.getInstance(document.getElementById('convert-order-modal')).hide();
      Utils.toast('Order converted to sale', 'success');
      await loadOrders();
    } catch (err) {
      Utils.toast('Conversion failed: ' + err.message, 'error');
    }
  }

  return { render, mount };
})();
