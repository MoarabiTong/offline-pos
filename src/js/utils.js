const Utils = (() => {
  let currencySymbol = '$';

  function setCurrencySymbol(sym) {
    currencySymbol = sym || '$';
  }

  function money(n) {
    const val = Number(n) || 0;
    return `${currencySymbol}${val.toFixed(2)}`;
  }

  function formatDate(d) {
    const date = new Date(d);
    return date.toLocaleString();
  }

  function formatDateShort(d) {
    const date = new Date(d);
    return date.toLocaleDateString();
  }

  function toast(message, type = 'success') {
    const container = document.getElementById('toast-container');
    if (!container) return;
    const id = 'toast-' + Date.now() + Math.random().toString(36).slice(2, 6);
    const bg = type === 'success' ? 'text-bg-success' : type === 'error' ? 'text-bg-danger' : 'text-bg-warning';
    const el = document.createElement('div');
    el.className = `toast align-items-center ${bg} border-0`;
    el.id = id;
    el.setAttribute('role', 'alert');
    el.innerHTML = `
      <div class="d-flex">
        <div class="toast-body">${escapeHtml(message)}</div>
        <button type="button" class="btn-close btn-close-white me-2 m-auto" data-bs-dismiss="toast"></button>
      </div>`;
    container.appendChild(el);
    const toastInstance = new bootstrap.Toast(el, { delay: 3500 });
    toastInstance.show();
    el.addEventListener('hidden.bs.toast', () => el.remove());
  }

  function escapeHtml(str) {
    if (str === null || str === undefined) return '';
    return String(str)
      .replace(/&/g, '&amp;')
      .replace(/</g, '&lt;')
      .replace(/>/g, '&gt;')
      .replace(/"/g, '&quot;')
      .replace(/'/g, '&#39;');
  }

  function confirmDialog({ title = 'Confirm', message = 'Are you sure?', confirmText = 'Confirm', danger = true }) {
    return new Promise((resolve) => {
      const modalEl = document.getElementById('confirm-modal');
      modalEl.querySelector('.modal-title').textContent = title;
      modalEl.querySelector('.modal-body').textContent = message;
      const confirmBtn = modalEl.querySelector('#confirm-modal-btn');
      confirmBtn.textContent = confirmText;
      confirmBtn.className = `btn ${danger ? 'btn-danger' : 'btn-primary'}`;

      const modal = bootstrap.Modal.getOrCreateInstance(modalEl);

      const onConfirm = () => {
        cleanup();
        resolve(true);
      };
      const onHide = () => {
        cleanup();
        resolve(false);
      };
      function cleanup() {
        confirmBtn.removeEventListener('click', onConfirm);
        modalEl.removeEventListener('hidden.bs.modal', onHide);
      }
      confirmBtn.addEventListener('click', onConfirm);
      modalEl.addEventListener('hidden.bs.modal', onHide);
      modal.show();
    });
  }

  function stockStatus(qty, threshold) {
    if (qty <= 0) return { label: 'Out of Stock', className: 'bg-danger' };
    if (qty <= threshold) return { label: 'Low Stock', className: 'bg-warning text-dark' };
    return { label: 'In Stock', className: 'bg-success' };
  }

  function uid() {
    return Date.now().toString(36) + Math.random().toString(36).slice(2, 8);
  }

  function setLoading(el, isLoading) {
    if (!el) return;
    if (isLoading) {
      el.dataset.originalContent = el.innerHTML;
      el.innerHTML = `<span class="spinner-border spinner-border-sm me-2"></span>Loading...`;
      el.disabled = true;
    } else {
      if (el.dataset.originalContent) el.innerHTML = el.dataset.originalContent;
      el.disabled = false;
    }
  }

  return {
    money,
    formatDate,
    formatDateShort,
    toast,
    escapeHtml,
    confirmDialog,
    stockStatus,
    uid,
    setLoading,
    setCurrencySymbol,
  };
})();
