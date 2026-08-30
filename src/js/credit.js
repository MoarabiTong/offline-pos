const Credit = (() => {
  let allProducts = [];
  let allCustomers = [];
  let currentSessionId = null;
  let discount = { type: 'fixed', value: 0 };
  let settingsCache = null;
  let selectedCustomerId = null;

  function render() {
    return `
      <div class="pos-grid">
        <div class="pos-products-panel">
          <div class="p-3 border-bottom">
            <input type="text" class="form-control form-control-lg" id="credit-search" placeholder="Search by name or scan barcode..." />
          </div>
          <div class="pos-products-grid" id="credit-products-grid"></div>
        </div>

        <div class="pos-cart-panel">
          <div class="p-3 border-bottom">
            <h5 class="mb-2">Credit Sale</h5>
            <div class="input-group input-group-sm">
              <select class="form-select" id="credit-customer-select">
                <option value="">Select customer...</option>
              </select>
              <button class="btn btn-outline-secondary" id="btn-new-customer" type="button"><i class="bi bi-person-plus"></i> New</button>
            </div>
          </div>

          <div class="pos-cart-items">
            <table class="table table-sm mb-0 cart-table">
              <thead>
                <tr>
                  <th>Code</th>
                  <th>Description</th>
                  <th>Qty</th>
                  <th>Price</th>
                  <th>Discount</th>
                  <th>VAT</th>
                  <th>Cost</th>
                  <th>Subtotal</th>
                  <th></th>
                </tr>
              </thead>
              <tbody id="credit-cart-items-body"></tbody>
            </table>
          </div>

          <div class="p-3 border-top cart-totals-box">
            <div class="mb-2">
              <label class="form-label small mb-1">Overall Discount</label>
              <div class="input-group input-group-sm">
                <select class="form-select" id="credit-discount-type" style="max-width:110px">
                  <option value="fixed">Fixed ($)</option>
                  <option value="percent">Percent (%)</option>
                </select>
                <input type="number" min="0" step="0.01" class="form-control" id="credit-discount-value" value="0" />
              </div>
            </div>
            <div class="d-flex justify-content-between"><span>Subtotal</span><span id="credit-cart-subtotal">$0.00</span></div>
            <div class="d-flex justify-content-between"><span>Discount</span><span id="credit-cart-discount-amt">-$0.00</span></div>
            <div class="d-flex justify-content-between"><span>Tax (<span id="credit-cart-tax-rate">0</span>%)</span><span id="credit-cart-tax">$0.00</span></div>
            <div class="d-flex justify-content-between fw-bold fs-5"><span>Total</span><span id="credit-cart-total">$0.00</span></div>
            <button class="btn btn-warning w-100 btn-touch mt-3" id="btn-complete-credit-sale"><i class="bi bi-journal-plus"></i> Record Credit Sale</button>
          </div>
        </div>
      </div>

      <div class="modal fade" id="credit-payment-modal" tabindex="-1">
        <div class="modal-dialog modal-dialog-centered">
          <div class="modal-content">
            <div class="modal-header">
              <h5 class="modal-title">Confirm Credit Sale</h5>
              <button type="button" class="btn-close" data-bs-dismiss="modal"></button>
            </div>
            <div class="modal-body">
              <div class="text-center mb-3">
                <div class="text-muted">Amount Due</div>
                <div class="display-6 fw-bold" id="credit-payment-total">$0.00</div>
              </div>
              <div class="mb-3">
                <label class="form-label">Amount Paid Now (optional)</label>
                <input type="number" min="0" step="0.01" class="form-control" id="credit-amount-paid" value="0" />
              </div>
              <div class="mb-3 d-flex justify-content-between">
                <span>Remaining Balance</span>
                <span class="fw-bold" id="credit-balance-due">$0.00</span>
              </div>
              <div class="form-check">
                <input class="form-check-input" type="checkbox" id="credit-print-receipt" checked />
                <label class="form-check-label" for="credit-print-receipt">Print Receipt</label>
              </div>
            </div>
            <div class="modal-footer">
              <button type="button" class="btn btn-secondary" data-bs-dismiss="modal">Cancel</button>
              <button type="button" class="btn btn-warning btn-touch" id="btn-confirm-credit-sale">Confirm</button>
            </div>
          </div>
        </div>
      </div>

      <div class="modal fade" id="new-customer-modal" tabindex="-1">
        <div class="modal-dialog">
          <div class="modal-content">
            <div class="modal-header">
              <h5 class="modal-title">New Customer</h5>
              <button type="button" class="btn-close" data-bs-dismiss="modal"></button>
            </div>
            <div class="modal-body">
              <div class="mb-3">
                <label class="form-label">Name *</label>
                <input type="text" class="form-control" id="nc-name" />
              </div>
              <div class="mb-3">
                <label class="form-label">Phone</label>
                <input type="text" class="form-control" id="nc-phone" />
              </div>
              <div class="mb-3">
                <label class="form-label">Email</label>
                <input type="text" class="form-control" id="nc-email" />
              </div>
            </div>
            <div class="modal-footer">
              <button type="button" class="btn btn-secondary" data-bs-dismiss="modal">Cancel</button>
              <button type="button" class="btn btn-primary" id="btn-save-new-customer">Save</button>
            </div>
          </div>
        </div>
      </div>

      <div class="card stat-card p-0 mt-4">
        <div class="p-3 border-bottom d-flex justify-content-between align-items-center">
          <h5 class="mb-0">Open Credit Sales</h5>
        </div>
        <div class="table-responsive">
          <table class="table table-hover mb-0">
            <thead>
              <tr>
                <th>Date</th>
                <th>Transaction</th>
                <th>Customer</th>
                <th>Total</th>
                <th>Paid</th>
                <th>Balance Due</th>
                <th></th>
              </tr>
            </thead>
            <tbody id="open-credit-body"></tbody>
          </table>
        </div>
      </div>
    `;
  }

  async function mount() {
    settingsCache = await getAllSettings();
    Utils.setCurrencySymbol(settingsCache.currency_symbol);
    document.getElementById('credit-cart-tax-rate').textContent = settingsCache.tax_rate;

    if (!currentSessionId) currentSessionId = Utils.uid();

    allProducts = await db.products.toArray();
    CartShared.renderProductGrid(document.getElementById('credit-products-grid'), allProducts);
    await loadCustomers();
    await renderCart();
    await renderOpenCredit();

    const searchInput = document.getElementById('credit-search');
    searchInput.addEventListener('input', (e) => {
      const q = e.target.value.trim().toLowerCase();
      const filtered = q
        ? allProducts.filter(
            (p) => (p.name || '').toLowerCase().includes(q) || (p.barcode || '').toLowerCase().includes(q)
          )
        : allProducts;
      CartShared.renderProductGrid(document.getElementById('credit-products-grid'), filtered);
    });
    searchInput.addEventListener('keydown', async (e) => {
      if (e.key === 'Enter') {
        const q = e.target.value.trim();
        if (!q) return;
        const exact = allProducts.find((p) => p.barcode && p.barcode === q);
        if (exact) {
          await CartShared.addToCart(currentSessionId, exact);
          await renderCart();
          searchInput.value = '';
          CartShared.renderProductGrid(document.getElementById('credit-products-grid'), allProducts);
        }
      }
    });

    document.getElementById('credit-products-grid').addEventListener('click', async (e) => {
      const card = e.target.closest('.product-card');
      if (!card) return;
      const id = Number(card.dataset.id);
      const product = allProducts.find((p) => p.id === id);
      if (product) {
        await CartShared.addToCart(currentSessionId, product);
        await renderCart();
      }
    });

    CartShared.wireCartTableEvents(document.getElementById('credit-cart-items-body'), {
      onQtyChange: async (cartId, delta) => {
        const item = await db.cart_items.get(cartId);
        const product = item ? allProducts.find((p) => p.id === item.product_id) : null;
        await CartShared.adjustQty(cartId, delta, product);
        await renderCart();
      },
      onRemove: async (cartId) => {
        await db.cart_items.delete(cartId);
        await renderCart();
      },
      onDiscountChange: async (cartId, type, value) => {
        await CartShared.updateLineDiscount(cartId, type, value);
        await renderCart();
      },
    });

    document.getElementById('credit-discount-type').addEventListener('change', (e) => {
      discount.type = e.target.value;
      updateTotals();
    });
    document.getElementById('credit-discount-value').addEventListener('input', (e) => {
      discount.value = parseFloat(e.target.value) || 0;
      updateTotals();
    });

    document.getElementById('credit-customer-select').addEventListener('change', (e) => {
      selectedCustomerId = e.target.value ? Number(e.target.value) : null;
    });

    document.getElementById('btn-new-customer').addEventListener('click', () => {
      document.getElementById('nc-name').value = '';
      document.getElementById('nc-phone').value = '';
      document.getElementById('nc-email').value = '';
      bootstrap.Modal.getOrCreateInstance(document.getElementById('new-customer-modal')).show();
    });
    document.getElementById('btn-save-new-customer').addEventListener('click', saveNewCustomer);

    document.getElementById('btn-complete-credit-sale').addEventListener('click', openCreditModal);
    document.getElementById('btn-confirm-credit-sale').addEventListener('click', completeCreditSale);
    document.getElementById('credit-amount-paid').addEventListener('input', calcBalance);

    document.getElementById('open-credit-body').addEventListener('click', async (e) => {
      const btn = e.target.closest('.btn-record-payment');
      if (!btn) return;
      await recordPayment(Number(btn.dataset.saleId));
    });
  }

  async function loadCustomers() {
    allCustomers = await db.customers.orderBy('name').toArray();
    const select = document.getElementById('credit-customer-select');
    select.innerHTML =
      '<option value="">Select customer...</option>' +
      allCustomers.map((c) => `<option value="${c.id}">${Utils.escapeHtml(c.name)}</option>`).join('');
    if (selectedCustomerId) select.value = selectedCustomerId;
  }

  async function saveNewCustomer() {
    const name = document.getElementById('nc-name').value.trim();
    if (!name) {
      Utils.toast('Customer name is required', 'error');
      return;
    }
    const id = await db.customers.add({
      name,
      phone: document.getElementById('nc-phone').value.trim(),
      email: document.getElementById('nc-email').value.trim(),
      address: '',
      total_spent: 0,
      credit_balance: 0,
      created_at: new Date().toISOString(),
    });
    await loadCustomers();
    selectedCustomerId = id;
    document.getElementById('credit-customer-select').value = id;
    bootstrap.Modal.getInstance(document.getElementById('new-customer-modal')).hide();
    Utils.toast('Customer added', 'success');
  }

  async function getCartItems() {
    return CartShared.getCartWithProducts(currentSessionId, allProducts);
  }

  async function renderCart() {
    const items = await getCartItems();
    CartShared.renderCartTable(document.getElementById('credit-cart-items-body'), items, settingsCache.tax_rate);
    updateTotals();
  }

  function getTotals(items) {
    return CartShared.computeTotals(items, { taxRate: settingsCache.tax_rate, cartDiscount: discount });
  }

  async function updateTotals() {
    const items = await getCartItems();
    const { subtotal, discountAmt, tax, total } = getTotals(items);
    document.getElementById('credit-cart-subtotal').textContent = Utils.money(subtotal);
    document.getElementById('credit-cart-discount-amt').textContent = '-' + Utils.money(discountAmt);
    document.getElementById('credit-cart-tax').textContent = Utils.money(tax);
    document.getElementById('credit-cart-total').textContent = Utils.money(total);
  }

  async function openCreditModal() {
    if (!selectedCustomerId) {
      Utils.toast('Please select a customer for this credit sale', 'error');
      return;
    }
    const items = await getCartItems();
    if (items.length === 0) {
      Utils.toast('Cart is empty', 'error');
      return;
    }
    const { total } = getTotals(items);
    document.getElementById('credit-payment-total').textContent = Utils.money(total);
    document.getElementById('credit-amount-paid').value = 0;
    document.getElementById('credit-balance-due').textContent = Utils.money(total);
    bootstrap.Modal.getOrCreateInstance(document.getElementById('credit-payment-modal')).show();
  }

  async function calcBalance() {
    const items = await getCartItems();
    const { total } = getTotals(items);
    let paid = parseFloat(document.getElementById('credit-amount-paid').value) || 0;
    paid = Math.min(Math.max(paid, 0), total);
    document.getElementById('credit-balance-due').textContent = Utils.money(total - paid);
  }

  async function completeCreditSale() {
    const btn = document.getElementById('btn-confirm-credit-sale');
    const items = await getCartItems();
    if (items.length === 0) {
      Utils.toast('Cart is empty', 'error');
      return;
    }
    if (!selectedCustomerId) {
      Utils.toast('Please select a customer for this credit sale', 'error');
      return;
    }
    const { subtotal, discountAmt, tax, total } = getTotals(items);
    let amountPaid = parseFloat(document.getElementById('credit-amount-paid').value) || 0;
    amountPaid = Math.min(Math.max(amountPaid, 0), total);
    const balanceDue = total - amountPaid;
    const printReceipt = document.getElementById('credit-print-receipt').checked;

    Utils.setLoading(btn, true);
    try {
      let sale;
      await db.transaction('rw', db.products, db.sales, db.cart_items, db.customers, async () => {
        for (const item of items) {
          const product = await db.products.get(item.product_id);
          if (!product || product.stock_quantity < item.quantity) {
            throw new Error(`Insufficient stock for ${item.product ? item.product.name : 'item'}`);
          }
        }
        for (const item of items) {
          const product = await db.products.get(item.product_id);
          await db.products.update(product.id, { stock_quantity: product.stock_quantity - item.quantity });
        }

        const customer = await db.customers.get(selectedCustomerId);
        const transaction_id = genTransactionId();
        sale = {
          transaction_id,
          sale_type: 'credit',
          customer_id: selectedCustomerId,
          items: CartShared.buildSaleItems(items, settingsCache.tax_rate),
          subtotal,
          discount: discountAmt,
          tax,
          total,
          payment_method: 'Credit',
          cash_received: null,
          change: 0,
          amount_paid: amountPaid,
          balance_due: balanceDue,
          customer_name: customer ? customer.name : null,
          timestamp: new Date().toISOString(),
        };
        await db.sales.add(sale);

        await db.customers.update(selectedCustomerId, {
          total_spent: (customer.total_spent || 0) + total,
          credit_balance: (customer.credit_balance || 0) + balanceDue,
        });

        await db.cart_items.where({ session_id: currentSessionId }).delete();
      });

      bootstrap.Modal.getInstance(document.getElementById('credit-payment-modal')).hide();
      Utils.toast('Credit sale recorded', 'success');

      allProducts = await db.products.toArray();
      discount = { type: 'fixed', value: 0 };
      document.getElementById('credit-discount-type').value = 'fixed';
      document.getElementById('credit-discount-value').value = 0;
      CartShared.renderProductGrid(document.getElementById('credit-products-grid'), allProducts);
      await renderCart();
      await renderOpenCredit();

      if (printReceipt && window.posAPI) {
        const html = Receipt.build(sale, settingsCache);
        await window.posAPI.printReceipt(html);
      }
    } catch (err) {
      Utils.toast('Credit sale failed: ' + err.message, 'error');
    } finally {
      Utils.setLoading(btn, false);
    }
  }

  async function renderOpenCredit() {
    const tbody = document.getElementById('open-credit-body');
    const sales = await db.sales.where('sale_type').equals('credit').toArray();
    const open = sales.filter((s) => (s.balance_due || 0) > 0 && !s.refunded).sort((a, b) => new Date(b.timestamp) - new Date(a.timestamp));
    if (open.length === 0) {
      tbody.innerHTML = `<tr><td colspan="7" class="text-center text-muted py-4">No open credit sales.</td></tr>`;
      return;
    }
    tbody.innerHTML = open
      .map(
        (s) => `
      <tr>
        <td>${Utils.formatDate(s.timestamp)}</td>
        <td>${Utils.escapeHtml(s.transaction_id)}</td>
        <td>${Utils.escapeHtml(s.customer_name || '-')}</td>
        <td>${Utils.money(s.total)}</td>
        <td>${Utils.money(s.amount_paid)}</td>
        <td class="fw-bold text-danger">${Utils.money(s.balance_due)}</td>
        <td><button class="btn btn-sm btn-outline-success btn-record-payment" data-sale-id="${s.id}">Record Payment</button></td>
      </tr>`
      )
      .join('');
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
    await renderOpenCredit();
  }

  return { render, mount };
})();
