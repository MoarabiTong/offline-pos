const App = (() => {
  const routes = {
    dashboard: { render: () => Dashboard.render(), mount: () => Dashboard.mount() },
    pos: { render: () => POS.render(), mount: () => POS.mount() },
    credit: { render: () => Credit.render(), mount: () => Credit.mount() },
    'sales-order': { render: () => SalesOrder.render(), mount: () => SalesOrder.mount() },
    customers: { render: () => Customers.render(), mount: () => Customers.mount() },
    suppliers: { render: () => Suppliers.render(), mount: () => Suppliers.mount() },
    stock: { render: () => StockList.render(), mount: () => StockList.mount() },
    'sales-graph': { render: () => SalesGraph.render(), mount: () => SalesGraph.mount() },
    till: { render: () => Till.render(), mount: () => Till.mount() },
    sales: { render: () => Sales.render(), mount: () => Sales.mount() },
    settings: { render: () => Settings.render(), mount: () => Settings.mount() },
  };

  let currentRoute = null;

  async function navigate(route) {
    if (!routes[route]) route = 'dashboard';
    currentRoute = route;

    document.querySelectorAll('.sidebar-nav .nav-link').forEach((link) => {
      link.classList.toggle('active', link.dataset.route === route);
    });

    document.querySelectorAll('.view').forEach((view) => {
      view.classList.add('d-none');
    });

    const viewEl = document.getElementById(`view-${route}`);
    viewEl.classList.remove('d-none');
    viewEl.innerHTML = await routes[route].render();
    await routes[route].mount();
  }

  async function init() {
    await ensureDefaultSettings();
    const settings = await getAllSettings();
    Utils.setCurrencySymbol(settings.currency_symbol);

    document.querySelectorAll('.sidebar-nav .nav-link').forEach((link) => {
      link.addEventListener('click', (e) => {
        e.preventDefault();
        navigate(link.dataset.route);
      });
    });

    if (window.posAPI && window.posAPI.onAutoBackupTrigger) {
      window.posAPI.onAutoBackupTrigger(() => {
        Backup.runAutoBackup();
      });
    }

    await navigate('dashboard');
  }

  return { init, navigate, getCurrentRoute: () => currentRoute };
})();

document.addEventListener('DOMContentLoaded', () => {
  App.init();
});
