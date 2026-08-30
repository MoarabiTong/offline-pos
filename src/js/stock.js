const StockList = (() => {
  let allProducts = [];
  let allSuppliers = [];
  let editingId = null;

  function render() {
    return `
      <div class="d-flex justify-content-between align-items-center mb-4">
        <h2 class="mb-0">Stock List</h2>
        <div class="d-flex gap-2">
          <button class="btn btn-outline-secondary" id="btn-import-csv"><i class="bi bi-upload"></i> Import CSV</button>
          <button class="btn btn-outline-secondary" id="btn-export-csv"><i class="bi bi-download"></i> Export CSV</button>
          <button class="btn btn-primary" id="btn-add-product"><i class="bi bi-plus-lg"></i> Add Product</button>
        </div>
      </div>

      <div class="card stat-card p-3 mb-3">
        <input type="text" class="form-control" id="product-search" placeholder="Search by name, barcode, or category..." />
      </div>

      <div class="card stat-card p-0">
        <div class="table-responsive">
          <table class="table table-hover mb-0">
            <thead>
              <tr>
                <th>Code</th>
                <th>Name</th>
                <th>Category</th>
                <th>Supplier</th>
                <th>Price</th>
                <th>Cost</th>
                <th>Stock</th>
                <th>Status</th>
                <th></th>
              </tr>
            </thead>
            <tbody id="products-table-body"></tbody>
          </table>
        </div>
      </div>

      <div class="modal fade" id="product-modal" tabindex="-1">
        <div class="modal-dialog">
          <div class="modal-content">
            <div class="modal-header">
              <h5 class="modal-title" id="product-modal-title">Add Product</h5>
              <button type="button" class="btn-close" data-bs-dismiss="modal"></button>
            </div>
            <div class="modal-body">
              <form id="product-form">
                <div class="mb-3">
                  <label class="form-label">Name *</label>
                  <input type="text" class="form-control" id="pf-name" required />
                </div>
                <div class="mb-3">
                  <label class="form-label">Barcode / Code</label>
                  <input type="text" class="form-control" id="pf-barcode" />
                </div>
                <div class="row">
                  <div class="col-6 mb-3">
                    <label class="form-label">Price *</label>
                    <input type="number" step="0.01" min="0" class="form-control" id="pf-price" required />
                  </div>
                  <div class="col-6 mb-3">
                    <label class="form-label">Cost Price</label>
                    <input type="number" step="0.01" min="0" class="form-control" id="pf-cost" />
                  </div>
                </div>
                <div class="row">
                  <div class="col-6 mb-3">
                    <label class="form-label">Stock Quantity *</label>
                    <input type="number" min="0" class="form-control" id="pf-stock" required />
                  </div>
                  <div class="col-6 mb-3">
                    <label class="form-label">Category</label>
                    <input type="text" class="form-control" id="pf-category" />
                  </div>
                </div>
                <div class="mb-3">
                  <label class="form-label">Supplier</label>
                  <select class="form-select" id="pf-supplier">
                    <option value="">No supplier</option>
                  </select>
                </div>
                <div class="mb-3">
                  <label class="form-label">Description</label>
                  <textarea class="form-control" id="pf-description" rows="2"></textarea>
                </div>
              </form>
            </div>
            <div class="modal-footer">
              <button type="button" class="btn btn-secondary" data-bs-dismiss="modal">Cancel</button>
              <button type="button" class="btn btn-primary" id="btn-save-product">Save</button>
            </div>
          </div>
        </div>
      </div>
    `;
  }

  async function mount() {
    const settings = await getAllSettings();
    Utils.setCurrencySymbol(settings.currency_symbol);
    allSuppliers = await db.suppliers.orderBy('name').toArray();
    populateSupplierSelect();
    await loadProducts();

    document.getElementById('btn-add-product').addEventListener('click', () => openModal());
    document.getElementById('btn-save-product').addEventListener('click', saveProduct);
    document.getElementById('product-search').addEventListener('input', (e) => {
      renderTable(filterProducts(e.target.value));
    });
    document.getElementById('btn-export-csv').addEventListener('click', exportCsv);
    document.getElementById('btn-import-csv').addEventListener('click', importCsv);

    document.getElementById('products-table-body').addEventListener('click', async (e) => {
      const editBtn = e.target.closest('.btn-edit-product');
      const delBtn = e.target.closest('.btn-delete-product');
      if (editBtn) {
        const id = Number(editBtn.dataset.id);
        openModal(allProducts.find((p) => p.id === id));
      } else if (delBtn) {
        const id = Number(delBtn.dataset.id);
        const ok = await Utils.confirmDialog({
          title: 'Delete Product',
          message: 'Are you sure you want to delete this product? This cannot be undone.',
          confirmText: 'Delete',
        });
        if (ok) {
          await db.products.delete(id);
          Utils.toast('Product deleted', 'success');
          await loadProducts();
        }
      }
    });
  }

  function populateSupplierSelect() {
    const select = document.getElementById('pf-supplier');
    select.innerHTML =
      '<option value="">No supplier</option>' +
      allSuppliers.map((s) => `<option value="${s.id}">${Utils.escapeHtml(s.name)}</option>`).join('');
  }

  function supplierName(id) {
    if (!id) return '-';
    const s = allSuppliers.find((sup) => sup.id === id);
    return s ? s.name : '-';
  }

  async function loadProducts() {
    allProducts = await db.products.toArray();
    await renderTable(allProducts);
  }

  function filterProducts(query) {
    const q = query.trim().toLowerCase();
    if (!q) return allProducts;
    return allProducts.filter(
      (p) =>
        (p.name || '').toLowerCase().includes(q) ||
        (p.barcode || '').toLowerCase().includes(q) ||
        (p.category || '').toLowerCase().includes(q)
    );
  }

  async function renderTable(list) {
    const settings = await getAllSettings();
    const threshold = settings.low_stock_threshold;
    const tbody = document.getElementById('products-table-body');
    if (!tbody) return;
    if (list.length === 0) {
      tbody.innerHTML = `<tr><td colspan="9" class="text-center text-muted py-4">No products found.</td></tr>`;
      return;
    }
    tbody.innerHTML = list
      .map((p) => {
        const status = Utils.stockStatus(p.stock_quantity, threshold);
        return `
        <tr>
          <td>${Utils.escapeHtml(p.barcode || '-')}</td>
          <td>${Utils.escapeHtml(p.name)}</td>
          <td>${Utils.escapeHtml(p.category || '-')}</td>
          <td>${Utils.escapeHtml(supplierName(p.supplier_id))}</td>
          <td>${Utils.money(p.price)}</td>
          <td>${Utils.money(p.cost || 0)}</td>
          <td>${p.stock_quantity}</td>
          <td><span class="badge ${status.className} badge-stock">${status.label}</span></td>
          <td class="text-end">
            <button class="btn btn-sm btn-outline-primary btn-edit-product" data-id="${p.id}"><i class="bi bi-pencil"></i></button>
            <button class="btn btn-sm btn-outline-danger btn-delete-product" data-id="${p.id}"><i class="bi bi-trash"></i></button>
          </td>
        </tr>`;
      })
      .join('');
  }

  function openModal(product = null) {
    editingId = product ? product.id : null;
    document.getElementById('product-modal-title').textContent = product ? 'Edit Product' : 'Add Product';
    document.getElementById('pf-name').value = product ? product.name : '';
    document.getElementById('pf-barcode').value = product ? product.barcode || '' : '';
    document.getElementById('pf-price').value = product ? product.price : '';
    document.getElementById('pf-cost').value = product ? product.cost || '' : '';
    document.getElementById('pf-stock').value = product ? product.stock_quantity : '';
    document.getElementById('pf-category').value = product ? product.category || '' : '';
    document.getElementById('pf-supplier').value = product && product.supplier_id ? product.supplier_id : '';
    document.getElementById('pf-description').value = product ? product.description || '' : '';
    const modal = bootstrap.Modal.getOrCreateInstance(document.getElementById('product-modal'));
    modal.show();
  }

  async function saveProduct() {
    const name = document.getElementById('pf-name').value.trim();
    const price = parseFloat(document.getElementById('pf-price').value);
    const stock = parseInt(document.getElementById('pf-stock').value, 10);

    if (!name || isNaN(price) || isNaN(stock)) {
      Utils.toast('Please fill in required fields (Name, Price, Stock)', 'error');
      return;
    }

    const barcode = document.getElementById('pf-barcode').value.trim();
    if (barcode) {
      const existing = await db.products.where('barcode').equals(barcode).first();
      if (existing && existing.id !== editingId) {
        Utils.toast('Barcode already in use by another product', 'error');
        return;
      }
    }

    const supplierValue = document.getElementById('pf-supplier').value;
    const data = {
      name,
      barcode: barcode || '',
      price,
      cost: parseFloat(document.getElementById('pf-cost').value) || 0,
      stock_quantity: stock,
      category: document.getElementById('pf-category').value.trim(),
      supplier_id: supplierValue ? Number(supplierValue) : null,
      description: document.getElementById('pf-description').value.trim(),
      updated_at: new Date().toISOString(),
    };

    try {
      if (editingId) {
        await db.products.update(editingId, data);
        Utils.toast('Product updated', 'success');
      } else {
        data.created_at = new Date().toISOString();
        await db.products.add(data);
        Utils.toast('Product added', 'success');
      }
      bootstrap.Modal.getInstance(document.getElementById('product-modal')).hide();
      await loadProducts();
    } catch (err) {
      Utils.toast('Error saving product: ' + err.message, 'error');
    }
  }

  async function exportCsv() {
    if (!window.posAPI) return;
    const products = await db.products.toArray();
    const csv = Papa.unparse(
      products.map((p) => ({
        name: p.name,
        barcode: p.barcode || '',
        price: p.price,
        cost: p.cost || 0,
        stock_quantity: p.stock_quantity,
        category: p.category || '',
        description: p.description || '',
      }))
    );
    const path = await window.posAPI.exportCsv(csv, 'products.csv');
    if (path) Utils.toast('Products exported to ' + path, 'success');
  }

  async function importCsv() {
    if (!window.posAPI) return;
    const content = await window.posAPI.importCsv();
    if (!content) return;
    const parsed = Papa.parse(content, { header: true, skipEmptyLines: true });
    if (parsed.errors.length) {
      Utils.toast('CSV parse error: ' + parsed.errors[0].message, 'error');
      return;
    }
    let added = 0;
    for (const row of parsed.data) {
      if (!row.name) continue;
      const now = new Date().toISOString();
      await db.products.add({
        name: row.name.trim(),
        barcode: (row.barcode || '').trim(),
        price: parseFloat(row.price) || 0,
        cost: parseFloat(row.cost) || 0,
        stock_quantity: parseInt(row.stock_quantity, 10) || 0,
        category: (row.category || '').trim(),
        supplier_id: null,
        description: (row.description || '').trim(),
        created_at: now,
        updated_at: now,
      });
      added++;
    }
    Utils.toast(`Imported ${added} products`, 'success');
    await loadProducts();
  }

  return { render, mount };
})();
