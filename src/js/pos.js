const POS = (() => {
  let allProducts = [];
  let currentSessionId = null;
  let discount = { type: 'fixed', value: 0 };
  let settingsCache = null;

  function render() {
    return `
      <div class="pos-grid">
        <div class="pos-products-panel">
          <div class="p-3 border-bottom">
            <input type="text" class="form-control form-control-lg" id="pos-search" placeholder="Search by name or scan barcode..." autofocus />
          </div>
          <div class="pos-products-grid" id="pos-products-grid"></div>
        </div>

        <div class="pos-cart-panel">
          <div class="p-3 border-bottom d-flex justify-content-between align-items-center">
            <h5 class="mb-0">Cash Sale</h5>
            <div class="d-flex gap-2">
              <button class="btn btn-sm btn-outline-secondary" id="btn-hold-cart"><i class="bi bi-pause-circle"></i> Hold</button>
              <div class="dropdown">
                <button class="btn btn-sm btn-outline-secondary dropdown-toggle" data-bs-toggle="dropdown" id="btn-recall-cart">
                  <i class="bi bi-arrow-counterclockwise"></i> Recall
                </button>
                <ul class="dropdown-menu dropdown-menu-end" id="held-carts-menu" style="min-width:250px"></ul>
              </div>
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
              <tbody id="cart-items-body"></tbody>
            </table>
          </div>

          <div class="p-3 border-top cart-totals-box">
            <div class="mb-2">
              <label class="form-label small mb-1">Overall Discount</label>
              <div class="input-group input-group-sm">
                <select class="form-select" id="discount-type" style="max-width:110px">
                  <option value="fixed">Fixed ($)</option>
                  <option value="percent">Percent (%)</option>
                </select>
                <input type="number" min="0" step="0.01" class="form-control" id="discount-value" value="0" />
              </div>
            </div>
            <div class="d-flex justify-content-between"><span>Subtotal</span><span id="cart-subtotal">$0.00</span></div>
            <div class="d-flex justify-content-between"><span>Discount</span><span id="cart-discount-amt">-$0.00</span></div>
            <div class="d-flex justify-content-between"><span>Tax (<span id="cart-tax-rate">0</span>%)</span><span id="cart-tax">$0.00</span></div>
            <div class="d-flex justify-content-between fw-bold fs-5"><span>Total</span><span id="cart-total">$0.00</span></div>
            <button class="btn btn-success w-100 btn-touch mt-3" id="btn-complete-sale"><i class="bi bi-check-circle"></i> Complete Sale</button>
          </div>
        </div>
      </div>

      <div class="modal fade" id="payment-modal" tabindex="-1">
        <div class="modal-dialog modal-dialog-centered">
          <div class="modal-content">
            <div class="modal-header">
              <h5 class="modal-title">Complete Payment</h5>
              <button type="button" class="btn-close" data-bs-dismiss="modal"></button>
            </div>
            <div class="modal-body">
              <div class="text-center mb-3">
                <div class="text-muted">Amount Due</div>
                <div class="display-6 fw-bold" id="payment-total">$0.00</div>
              </div>
              <div class="mb-3">
                <label class="form-label">Customer Name (optional)</label>
                <input type="text" class="form-control" id="payment-customer" />
              </div>
              <div class="mb-3">
                <label class="form-label">Payment Method</label>
                <select class="form-select" id="payment-method">
                  <option value="Cash">Cash</option>
                  <option value="Card">Card</option>
                  <option value="Mobile Money">Mobile Money</option>
                </select>
              </div>
              <div class="mb-3" id="cash-received-group">
                <label class="form-label">Cash Received</label>
                <input type="number" min="0" step="0.01" class="form-control" id="payment-cash-received" />
              </div>
              <div class="mb-3 d-flex justify-content-between">
                <span>Change Due</span>
                <span class="fw-bold" id="payment-change">$0.00</span>
              </div>
              <div class="form-check">
                <input class="form-check-input" type="checkbox" id="payment-print-receipt" checked />
                <label class="form-check-label" for="payment-print-receipt">Print Receipt</label>
              </div>
            </div>
            <div class="modal-footer">
              <button type="button" class="btn btn-secondary" data-bs-dismiss="modal">Cancel</button>
              <button type="button" class="btn btn-success btn-touch" id="btn-confirm-payment">Complete</button>
            </div>
          </div>
        </div>
      </div>
    `;
  }

  async function mount() {
    settingsCache = await getAllSettings();
    Utils.setCurrencySymbol(settingsCache.currency_symbol);
    document.getElementById('cart-tax-rate').textContent = settingsCache.tax_rate;

    if (!currentSessionId) currentSessionId = Utils.uid();

    allProducts = await db.products.toArray();
    CartShared.renderProductGrid(document.getElementById('pos-products-grid'), allProducts);
    await renderCart();
    await renderHeldCartsMenu();

    const searchInput = document.getElementById('pos-search');
    searchInput.focus();
    searchInput.addEventListener('input', (e) => {
      const q = e.target.value.trim().toLowerCase();
      const filtered = q
        ? allProducts.filter(
            (p) => (p.name || '').toLowerCase().includes(q) || (p.barcode || '').toLowerCase() === q || (p.barcode || '').toLowerCase().includes(q)
          )
        : allProducts;
      CartShared.renderProductGrid(document.getElementById('pos-products-grid'), filtered);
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
          CartShared.renderProductGrid(document.getElementById('pos-products-grid'), allProducts);
        }
      }
    });

    document.getElementById('pos-products-grid').addEventListener('click', async (e) => {
      const card = e.target.closest('.product-card');
      if (!card) return;
      const id = Number(card.dataset.id);
      const product = allProducts.find((p) => p.id === id);
      if (product) {
        await CartShared.addToCart(currentSessionId, product);
        await renderCart();
      }
    });

    CartShared.wireCartTableEvents(document.getElementById('cart-items-body'), {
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

    document.getElementById('discount-type').addEventListener('change', (e) => {
      discount.type = e.target.value;
      updateTotals();
    });
    document.getElementById('discount-value').addEventListener('input', (e) => {
      discount.value = parseFloat(e.target.value) || 0;
      updateTotals();
    });

    document.getElementById('btn-hold-cart').addEventListener('click', holdCart);
    document.getElementById('btn-complete-sale').addEventListener('click', openPaymentModal);
    document.getElementById('btn-confirm-payment').addEventListener('click', completeSale);

    document.getElementById('payment-method').addEventListener('change', (e) => {
      const group = document.getElementById('cash-received-group');
      group.style.display = e.target.value === 'Cash' ? '' : 'none';
      calcChange();
    });
    document.getElementById('payment-cash-received').addEventListener('input', calcChange);
  }

  async function getCartItems() {
    return CartShared.getCartWithProducts(currentSessionId, allProducts);
  }

  async function renderCart() {
    const items = await getCartItems();
    CartShared.renderCartTable(document.getElementById('cart-items-body'), items, settingsCache.tax_rate);
    updateTotals();
  }

  function getTotals(items) {
    return CartShared.computeTotals(items, { taxRate: settingsCache.tax_rate, cartDiscount: discount });
  }

  async function updateTotals() {
    const items = await getCartItems();
    const { subtotal, discountAmt, tax, total } = getTotals(items);
    document.getElementById('cart-subtotal').textContent = Utils.money(subtotal);
    document.getElementById('cart-discount-amt').textContent = '-' + Utils.money(discountAmt);
    document.getElementById('cart-tax').textContent = Utils.money(tax);
    document.getElementById('cart-total').textContent = Utils.money(total);
  }

  async function holdCart() {
    const items = await db.cart_items.where({ session_id: currentSessionId }).toArray();
    if (items.length === 0) {
      Utils.toast('Cart is empty, nothing to hold', 'error');
      return;
    }
    const name = prompt('Name this held cart (optional):', '');
    await db.held_carts.add({
      name: name || `Cart ${new Date().toLocaleTimeString()}`,
      session_id: currentSessionId,
      created_at: new Date().toISOString(),
    });
    currentSessionId = Utils.uid();
    discount = { type: 'fixed', value: 0 };
    document.getElementById('discount-type').value = 'fixed';
    document.getElementById('discount-value').value = 0;
    await renderCart();
    await renderHeldCartsMenu();
    Utils.toast('Cart held', 'success');
  }

  async function renderHeldCartsMenu() {
    const menu = document.getElementById('held-carts-menu');
    const held = await db.held_carts.orderBy('created_at').reverse().toArray();
    if (held.length === 0) {
      menu.innerHTML = '<li><span class="dropdown-item-text text-muted">No held carts</span></li>';
      return;
    }
    menu.innerHTML = held
      .map(
        (h) => `
      <li>
        <a class="dropdown-item d-flex justify-content-between align-items-center" href="#" data-held-id="${h.id}" data-session-id="${h.session_id}">
          <span>${Utils.escapeHtml(h.name)}</span>
          <button class="btn btn-sm btn-outline-danger btn-discard-held" data-held-id="${h.id}" data-session-id="${h.session_id}"><i class="bi bi-trash"></i></button>
        </a>
      </li>`
      )
      .join('');

    menu.querySelectorAll('a[data-held-id]').forEach((a) => {
      a.addEventListener('click', async (e) => {
        if (e.target.closest('.btn-discard-held')) {
          e.preventDefault();
          e.stopPropagation();
          const heldId = Number(e.target.closest('.btn-discard-held').dataset.heldId);
          const sessId = e.target.closest('.btn-discard-held').dataset.sessionId;
          const ok = await Utils.confirmDialog({ title: 'Discard Held Cart', message: 'Delete this held cart permanently?', confirmText: 'Discard' });
          if (ok) {
            await db.cart_items.where({ session_id: sessId }).delete();
            await db.held_carts.delete(heldId);
            await renderHeldCartsMenu();
            Utils.toast('Held cart discarded', 'success');
          }
          return;
        }
        e.preventDefault();
        const heldId = Number(a.dataset.heldId);
        const sessId = a.dataset.sessionId;
        await recallCart(heldId, sessId);
      });
    });
  }

  async function recallCart(heldId, sessionId) {
    const currentItems = await db.cart_items.where({ session_id: currentSessionId }).toArray();
    if (currentItems.length > 0) {
      const ok = await Utils.confirmDialog({
        title: 'Replace Current Cart',
        message: 'Your current cart has items. Recalling will discard them. Continue?',
        confirmText: 'Discard & Recall',
      });
      if (!ok) return;
      await db.cart_items.where({ session_id: currentSessionId }).delete();
    }
    currentSessionId = sessionId;
    await db.held_carts.delete(heldId);
    discount = { type: 'fixed', value: 0 };
    document.getElementById('discount-type').value = 'fixed';
    document.getElementById('discount-value').value = 0;
    await renderCart();
    await renderHeldCartsMenu();
    Utils.toast('Cart recalled', 'success');
  }

  async function openPaymentModal() {
    const items = await getCartItems();
    if (items.length === 0) {
      Utils.toast('Cart is empty', 'error');
      return;
    }
    const { total } = getTotals(items);
    document.getElementById('payment-total').textContent = Utils.money(total);
    document.getElementById('payment-cash-received').value = '';
    document.getElementById('payment-change').textContent = Utils.money(0);
    document.getElementById('payment-customer').value = '';
    document.getElementById('payment-method').value = 'Cash';
    document.getElementById('cash-received-group').style.display = '';
    bootstrap.Modal.getOrCreateInstance(document.getElementById('payment-modal')).show();
  }

  async function calcChange() {
    const items = await getCartItems();
    const { total } = getTotals(items);
    const cashReceived = parseFloat(document.getElementById('payment-cash-received').value) || 0;
    const change = Math.max(0, cashReceived - total);
    document.getElementById('payment-change').textContent = Utils.money(change);
  }

  async function completeSale() {
    const btn = document.getElementById('btn-confirm-payment');
    const items = await getCartItems();
    if (items.length === 0) {
      Utils.toast('Cart is empty', 'error');
      return;
    }
    const { subtotal, discountAmt, tax, total } = getTotals(items);
    const paymentMethod = document.getElementById('payment-method').value;
    const cashReceived = parseFloat(document.getElementById('payment-cash-received').value) || 0;
    const customerName = document.getElementById('payment-customer').value.trim();
    const printReceipt = document.getElementById('payment-print-receipt').checked;

    if (paymentMethod === 'Cash' && cashReceived < total) {
      Utils.toast('Cash received is less than total due', 'error');
      return;
    }
    const change = paymentMethod === 'Cash' ? Math.max(0, cashReceived - total) : 0;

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

        const transaction_id = genTransactionId();
        sale = {
          transaction_id,
          sale_type: 'cash',
          items: CartShared.buildSaleItems(items, settingsCache.tax_rate),
          subtotal,
          discount: discountAmt,
          tax,
          total,
          payment_method: paymentMethod,
          cash_received: paymentMethod === 'Cash' ? cashReceived : null,
          change,
          amount_paid: total,
          balance_due: 0,
          customer_name: customerName || null,
          timestamp: new Date().toISOString(),
        };
        await db.sales.add(sale);

        if (customerName) {
          const existingCustomer = await db.customers.where('name').equalsIgnoreCase(customerName).first();
          if (existingCustomer) {
            await db.customers.update(existingCustomer.id, {
              total_spent: (existingCustomer.total_spent || 0) + total,
            });
          } else {
            await db.customers.add({
              name: customerName,
              phone: '',
              email: '',
              address: '',
              total_spent: total,
              credit_balance: 0,
              created_at: new Date().toISOString(),
            });
          }
        }

        await db.cart_items.where({ session_id: currentSessionId }).delete();
      });

      bootstrap.Modal.getInstance(document.getElementById('payment-modal')).hide();
      Utils.toast('Sale completed successfully', 'success');

      allProducts = await db.products.toArray();
      discount = { type: 'fixed', value: 0 };
      document.getElementById('discount-type').value = 'fixed';
      document.getElementById('discount-value').value = 0;
      CartShared.renderProductGrid(document.getElementById('pos-products-grid'), allProducts);
      await renderCart();

      if (printReceipt && window.posAPI) {
        const html = Receipt.build(sale, settingsCache);
        await window.posAPI.printReceipt(html);
      }
    } catch (err) {
      Utils.toast('Sale failed: ' + err.message, 'error');
    } finally {
      Utils.setLoading(btn, false);
    }
  }

  return { render, mount };
})();
