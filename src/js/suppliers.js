const Suppliers = (() => {
  let allSuppliers = [];
  let editingId = null;

  function render() {
    return `
      <div class="d-flex justify-content-between align-items-center mb-4">
        <h2 class="mb-0">Suppliers</h2>
        <button class="btn btn-primary" id="btn-add-supplier"><i class="bi bi-plus-lg"></i> Add Supplier</button>
      </div>

      <div class="card stat-card p-3 mb-3">
        <input type="text" class="form-control" id="supplier-search" placeholder="Search by name, phone, or email..." />
      </div>

      <div class="card stat-card p-0">
        <div class="table-responsive">
          <table class="table table-hover mb-0">
            <thead>
              <tr>
                <th>Name</th>
                <th>Phone</th>
                <th>Email</th>
                <th>Address</th>
                <th></th>
              </tr>
            </thead>
            <tbody id="suppliers-table-body"></tbody>
          </table>
        </div>
      </div>

      <div class="modal fade" id="supplier-modal" tabindex="-1">
        <div class="modal-dialog">
          <div class="modal-content">
            <div class="modal-header">
              <h5 class="modal-title" id="supplier-modal-title">Add Supplier</h5>
              <button type="button" class="btn-close" data-bs-dismiss="modal"></button>
            </div>
            <div class="modal-body">
              <form id="supplier-form">
                <div class="mb-3">
                  <label class="form-label">Name *</label>
                  <input type="text" class="form-control" id="sf-name" required />
                </div>
                <div class="mb-3">
                  <label class="form-label">Phone</label>
                  <input type="text" class="form-control" id="sf-phone" />
                </div>
                <div class="mb-3">
                  <label class="form-label">Email</label>
                  <input type="text" class="form-control" id="sf-email" />
                </div>
                <div class="mb-3">
                  <label class="form-label">Address</label>
                  <textarea class="form-control" id="sf-address" rows="2"></textarea>
                </div>
              </form>
            </div>
            <div class="modal-footer">
              <button type="button" class="btn btn-secondary" data-bs-dismiss="modal">Cancel</button>
              <button type="button" class="btn btn-primary" id="btn-save-supplier">Save</button>
            </div>
          </div>
        </div>
      </div>
    `;
  }

  async function mount() {
    await loadSuppliers();

    document.getElementById('btn-add-supplier').addEventListener('click', () => openModal());
    document.getElementById('btn-save-supplier').addEventListener('click', saveSupplier);
    document.getElementById('supplier-search').addEventListener('input', (e) => {
      renderTable(filterSuppliers(e.target.value));
    });

    document.getElementById('suppliers-table-body').addEventListener('click', async (e) => {
      const editBtn = e.target.closest('.btn-edit-supplier');
      const delBtn = e.target.closest('.btn-delete-supplier');
      if (editBtn) {
        const id = Number(editBtn.dataset.id);
        openModal(allSuppliers.find((s) => s.id === id));
      } else if (delBtn) {
        const id = Number(delBtn.dataset.id);
        const ok = await Utils.confirmDialog({
          title: 'Delete Supplier',
          message: 'Are you sure you want to delete this supplier? This cannot be undone.',
          confirmText: 'Delete',
        });
        if (ok) {
          await db.suppliers.delete(id);
          Utils.toast('Supplier deleted', 'success');
          await loadSuppliers();
        }
      }
    });
  }

  async function loadSuppliers() {
    allSuppliers = await db.suppliers.orderBy('name').toArray();
    renderTable(allSuppliers);
  }

  function filterSuppliers(query) {
    const q = query.trim().toLowerCase();
    if (!q) return allSuppliers;
    return allSuppliers.filter(
      (s) =>
        (s.name || '').toLowerCase().includes(q) ||
        (s.phone || '').toLowerCase().includes(q) ||
        (s.email || '').toLowerCase().includes(q)
    );
  }

  function renderTable(list) {
    const tbody = document.getElementById('suppliers-table-body');
    if (list.length === 0) {
      tbody.innerHTML = `<tr><td colspan="5" class="text-center text-muted py-4">No suppliers found.</td></tr>`;
      return;
    }
    tbody.innerHTML = list
      .map(
        (s) => `
      <tr>
        <td>${Utils.escapeHtml(s.name)}</td>
        <td>${Utils.escapeHtml(s.phone || '-')}</td>
        <td>${Utils.escapeHtml(s.email || '-')}</td>
        <td>${Utils.escapeHtml(s.address || '-')}</td>
        <td class="text-end">
          <button class="btn btn-sm btn-outline-primary btn-edit-supplier" data-id="${s.id}"><i class="bi bi-pencil"></i></button>
          <button class="btn btn-sm btn-outline-danger btn-delete-supplier" data-id="${s.id}"><i class="bi bi-trash"></i></button>
        </td>
      </tr>`
      )
      .join('');
  }

  function openModal(supplier = null) {
    editingId = supplier ? supplier.id : null;
    document.getElementById('supplier-modal-title').textContent = supplier ? 'Edit Supplier' : 'Add Supplier';
    document.getElementById('sf-name').value = supplier ? supplier.name : '';
    document.getElementById('sf-phone').value = supplier ? supplier.phone || '' : '';
    document.getElementById('sf-email').value = supplier ? supplier.email || '' : '';
    document.getElementById('sf-address').value = supplier ? supplier.address || '' : '';
    bootstrap.Modal.getOrCreateInstance(document.getElementById('supplier-modal')).show();
  }

  async function saveSupplier() {
    const name = document.getElementById('sf-name').value.trim();
    if (!name) {
      Utils.toast('Supplier name is required', 'error');
      return;
    }
    const data = {
      name,
      phone: document.getElementById('sf-phone').value.trim(),
      email: document.getElementById('sf-email').value.trim(),
      address: document.getElementById('sf-address').value.trim(),
    };
    try {
      if (editingId) {
        await db.suppliers.update(editingId, data);
        Utils.toast('Supplier updated', 'success');
      } else {
        data.created_at = new Date().toISOString();
        await db.suppliers.add(data);
        Utils.toast('Supplier added', 'success');
      }
      bootstrap.Modal.getInstance(document.getElementById('supplier-modal')).hide();
      await loadSuppliers();
    } catch (err) {
      Utils.toast('Error saving supplier: ' + err.message, 'error');
    }
  }

  return { render, mount };
})();
