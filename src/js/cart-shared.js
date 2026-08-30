const CartShared = (() => {
  function renderProductGrid(gridEl, list, onEmpty) {
    if (!gridEl) return;
    if (list.length === 0) {
      gridEl.innerHTML = `<div class="text-muted p-4">${onEmpty || 'No products found.'}</div>`;
      return;
    }
    gridEl.innerHTML = list
      .map((p) => {
        const out = p.stock_quantity <= 0;
        return `
        <div class="card product-card p-2 text-center ${out ? 'out-of-stock' : ''}" data-id="${p.id}">
          <div class="fw-semibold text-truncate">${Utils.escapeHtml(p.name)}</div>
          <div class="text-muted small">${Utils.escapeHtml(p.barcode || '')}</div>
          <div class="price price-cell">${Utils.money(p.price)}</div>
          <div class="text-muted small">Stock: ${p.stock_quantity}</div>
        </div>`;
      })
      .join('');
  }

  async function getCartWithProducts(sessionId, allProducts) {
    const items = await db.cart_items.where({ session_id: sessionId }).toArray();
    return items
      .map((item) => {
        const product = allProducts.find((p) => p.id === item.product_id);
        return { ...item, product };
      })
      .filter((i) => i.product);
  }

  async function addToCart(sessionId, product) {
    if (product.stock_quantity <= 0) {
      Utils.toast('Product is out of stock', 'error');
      return false;
    }
    const items = await db.cart_items.where({ session_id: sessionId }).toArray();
    const existing = items.find((i) => i.product_id === product.id);
    if (existing) {
      if (existing.quantity + 1 > product.stock_quantity) {
        Utils.toast('Not enough stock available', 'error');
        return false;
      }
      await db.cart_items.update(existing.id, { quantity: existing.quantity + 1 });
    } else {
      await db.cart_items.add({
        product_id: product.id,
        quantity: 1,
        unit_price: product.price,
        discount_type: 'fixed',
        discount_value: 0,
        session_id: sessionId,
        created_at: new Date().toISOString(),
      });
    }
    return true;
  }

  async function adjustQty(cartId, delta, product) {
    const item = await db.cart_items.get(cartId);
    if (!item) return;
    const newQty = item.quantity + delta;
    if (newQty <= 0) {
      await db.cart_items.delete(cartId);
    } else {
      if (product && newQty > product.stock_quantity) {
        Utils.toast('Not enough stock available', 'error');
        return;
      }
      await db.cart_items.update(cartId, { quantity: newQty });
    }
  }

  async function updateLineDiscount(cartId, type, value) {
    await db.cart_items.update(cartId, { discount_type: type, discount_value: Math.max(0, value || 0) });
  }

  function lineBreakdown(item, taxRate) {
    const lineSubtotal = item.unit_price * item.quantity;
    let discountAmt = 0;
    if (item.discount_type === 'percent') {
      discountAmt = lineSubtotal * ((item.discount_value || 0) / 100);
    } else {
      discountAmt = item.discount_value || 0;
    }
    discountAmt = Math.min(discountAmt, lineSubtotal);
    const lineTaxable = lineSubtotal - discountAmt;
    const vatAmount = lineTaxable * (taxRate / 100);
    return { lineSubtotal, discountAmt, lineTaxable, vatAmount, lineTotal: lineTaxable + vatAmount };
  }

  function computeTotals(items, { taxRate, cartDiscount }) {
    const subtotal = items.reduce((sum, i) => sum + i.unit_price * i.quantity, 0);
    const lineDiscountTotal = items.reduce((sum, i) => sum + lineBreakdown(i, taxRate).discountAmt, 0);

    let cartDiscountAmt = 0;
    const base = subtotal - lineDiscountTotal;
    if (cartDiscount.type === 'percent') {
      cartDiscountAmt = base * (cartDiscount.value / 100);
    } else {
      cartDiscountAmt = cartDiscount.value;
    }
    cartDiscountAmt = Math.min(Math.max(cartDiscountAmt, 0), base);

    const totalDiscount = lineDiscountTotal + cartDiscountAmt;
    const taxable = subtotal - totalDiscount;
    const tax = taxable * (taxRate / 100);
    const total = taxable + tax;
    return { subtotal, lineDiscountTotal, cartDiscountAmt, discountAmt: totalDiscount, tax, total };
  }

  function renderCartTable(tbodyEl, items, taxRate) {
    if (!tbodyEl) return;
    if (items.length === 0) {
      tbodyEl.innerHTML = `<tr><td colspan="9" class="text-center text-muted py-4">Cart is empty</td></tr>`;
      return;
    }
    tbodyEl.innerHTML = items
      .map((item) => {
        const { lineTaxable, vatAmount } = lineBreakdown(item, taxRate);
        return `
        <tr data-cart-id="${item.id}">
          <td>${Utils.escapeHtml(item.product.barcode || '-')}</td>
          <td>
            <div class="fw-semibold">${Utils.escapeHtml(item.product.name)}</div>
            <div class="text-muted small">${Utils.escapeHtml(item.product.description || '')}</div>
          </td>
          <td>
            <div class="d-flex align-items-center gap-1">
              <button class="btn btn-sm btn-outline-secondary qty-btn btn-qty-dec">-</button>
              <span>${item.quantity}</span>
              <button class="btn btn-sm btn-outline-secondary qty-btn btn-qty-inc">+</button>
            </div>
          </td>
          <td class="price-cell">${Utils.money(item.unit_price)}</td>
          <td>
            <div class="input-group input-group-sm line-discount-group">
              <select class="form-select line-discount-type">
                <option value="fixed" ${item.discount_type !== 'percent' ? 'selected' : ''}>$</option>
                <option value="percent" ${item.discount_type === 'percent' ? 'selected' : ''}>%</option>
              </select>
              <input type="number" min="0" step="0.01" class="form-control line-discount-value" value="${item.discount_value || 0}" />
            </div>
          </td>
          <td>${Utils.money(vatAmount)}</td>
          <td>${Utils.money(item.product.cost || 0)}</td>
          <td class="price-cell">${Utils.money(lineTaxable + vatAmount)}</td>
          <td><button class="btn btn-sm btn-outline-danger btn-remove-item"><i class="bi bi-x"></i></button></td>
        </tr>`;
      })
      .join('');
  }

  function wireCartTableEvents(tbodyEl, { onQtyChange, onRemove, onDiscountChange }) {
    tbodyEl.addEventListener('click', async (e) => {
      const row = e.target.closest('tr');
      if (!row || !row.dataset.cartId) return;
      const cartId = Number(row.dataset.cartId);
      if (e.target.closest('.btn-qty-inc')) {
        await onQtyChange(cartId, 1);
      } else if (e.target.closest('.btn-qty-dec')) {
        await onQtyChange(cartId, -1);
      } else if (e.target.closest('.btn-remove-item')) {
        await onRemove(cartId);
      }
    });
    tbodyEl.addEventListener('change', async (e) => {
      const row = e.target.closest('tr');
      if (!row || !row.dataset.cartId) return;
      if (e.target.classList.contains('line-discount-type') || e.target.classList.contains('line-discount-value')) {
        const cartId = Number(row.dataset.cartId);
        const type = row.querySelector('.line-discount-type').value;
        const value = parseFloat(row.querySelector('.line-discount-value').value) || 0;
        await onDiscountChange(cartId, type, value);
      }
    });
  }

  function buildSaleItems(items, taxRate) {
    return items.map((i) => {
      const b = lineBreakdown(i, taxRate);
      return {
        product_id: i.product_id,
        code: i.product.barcode || '',
        name: i.product.name,
        description: i.product.description || '',
        quantity: i.quantity,
        unit_price: i.unit_price,
        cost_price: i.product.cost || 0,
        discount_type: i.discount_type,
        discount_value: i.discount_value || 0,
        discount_amount: b.discountAmt,
        vat_amount: b.vatAmount,
        subtotal: b.lineTaxable,
      };
    });
  }

  return {
    renderProductGrid,
    getCartWithProducts,
    addToCart,
    adjustQty,
    updateLineDiscount,
    lineBreakdown,
    computeTotals,
    renderCartTable,
    wireCartTableEvents,
    buildSaleItems,
  };
})();
