const SalesGraph = (() => {
  let trendChart = null;
  let paymentChart = null;
  let typeChart = null;
  let topProductsChart = null;

  function render() {
    return `
      <div class="d-flex justify-content-between align-items-center mb-4">
        <h2 class="mb-0">Sales Graph</h2>
        <select class="form-select" id="graph-range" style="max-width:160px">
          <option value="7">Last 7 Days</option>
          <option value="30" selected>Last 30 Days</option>
          <option value="90">Last 90 Days</option>
        </select>
      </div>

      <div class="row g-3 mb-3">
        <div class="col-md-8">
          <div class="card stat-card p-3">
            <h5>Sales Trend</h5>
            <canvas id="graph-trend" height="220"></canvas>
          </div>
        </div>
        <div class="col-md-4">
          <div class="card stat-card p-3">
            <h5>Sales by Payment Method</h5>
            <canvas id="graph-payment" height="220"></canvas>
          </div>
        </div>
      </div>

      <div class="row g-3">
        <div class="col-md-4">
          <div class="card stat-card p-3">
            <h5>Cash vs Credit</h5>
            <canvas id="graph-type" height="220"></canvas>
          </div>
        </div>
        <div class="col-md-8">
          <div class="card stat-card p-3">
            <h5>Top 10 Products by Revenue</h5>
            <canvas id="graph-top-products" height="220"></canvas>
          </div>
        </div>
      </div>
    `;
  }

  function startOfDay(d) {
    const date = new Date(d);
    date.setHours(0, 0, 0, 0);
    return date;
  }

  async function mount() {
    const settings = await getAllSettings();
    Utils.setCurrencySymbol(settings.currency_symbol);

    document.getElementById('graph-range').addEventListener('change', renderAll);
    await renderAll();
  }

  async function renderAll() {
    const days = Number(document.getElementById('graph-range').value);
    const allSales = (await db.sales.toArray()).filter((s) => !s.refunded);
    const cutoff = startOfDay(new Date());
    cutoff.setDate(cutoff.getDate() - (days - 1));
    const inRange = allSales.filter((s) => new Date(s.timestamp) >= cutoff);

    renderTrend(inRange, days);
    renderPaymentMethod(inRange);
    renderSaleType(inRange);
    renderTopProducts(inRange);
  }

  function renderTrend(sales, days) {
    const labels = [];
    const data = [];
    for (let i = days - 1; i >= 0; i--) {
      const day = new Date();
      day.setDate(day.getDate() - i);
      const dayStart = startOfDay(day);
      const dayEnd = new Date(dayStart);
      dayEnd.setDate(dayEnd.getDate() + 1);
      const total = sales
        .filter((s) => {
          const t = new Date(s.timestamp);
          return t >= dayStart && t < dayEnd;
        })
        .reduce((sum, s) => sum + s.total, 0);
      labels.push(dayStart.toLocaleDateString(undefined, { month: 'short', day: 'numeric' }));
      data.push(Number(total.toFixed(2)));
    }

    const ctx = document.getElementById('graph-trend');
    if (trendChart) trendChart.destroy();
    trendChart = new Chart(ctx, {
      type: 'line',
      data: { labels, datasets: [{ label: 'Sales', data, borderColor: '#2563eb', backgroundColor: 'rgba(37,99,235,0.15)', fill: true, tension: 0.3 }] },
      options: { responsive: true, plugins: { legend: { display: false } }, scales: { y: { beginAtZero: true } } },
    });
  }

  function renderPaymentMethod(sales) {
    const totals = {};
    sales.forEach((s) => {
      const key = s.payment_method || 'Unknown';
      totals[key] = (totals[key] || 0) + s.total;
    });
    const labels = Object.keys(totals);
    const data = labels.map((l) => Number(totals[l].toFixed(2)));

    const ctx = document.getElementById('graph-payment');
    if (paymentChart) paymentChart.destroy();
    paymentChart = new Chart(ctx, {
      type: 'doughnut',
      data: { labels, datasets: [{ data, backgroundColor: ['#2563eb', '#16a34a', '#f59e0b', '#dc2626', '#7c3aed'] }] },
      options: { responsive: true },
    });
  }

  function renderSaleType(sales) {
    const cash = sales.filter((s) => s.sale_type !== 'credit').reduce((sum, s) => sum + s.total, 0);
    const credit = sales.filter((s) => s.sale_type === 'credit').reduce((sum, s) => sum + s.total, 0);

    const ctx = document.getElementById('graph-type');
    if (typeChart) typeChart.destroy();
    typeChart = new Chart(ctx, {
      type: 'doughnut',
      data: { labels: ['Cash', 'Credit'], datasets: [{ data: [Number(cash.toFixed(2)), Number(credit.toFixed(2))], backgroundColor: ['#16a34a', '#f59e0b'] }] },
      options: { responsive: true },
    });
  }

  function renderTopProducts(sales) {
    const totals = {};
    sales.forEach((s) => {
      (s.items || []).forEach((item) => {
        const key = item.name;
        totals[key] = (totals[key] || 0) + (item.subtotal != null ? item.subtotal : item.unit_price * item.quantity);
      });
    });
    const sorted = Object.entries(totals).sort((a, b) => b[1] - a[1]).slice(0, 10);
    const labels = sorted.map((e) => e[0]);
    const data = sorted.map((e) => Number(e[1].toFixed(2)));

    const ctx = document.getElementById('graph-top-products');
    if (topProductsChart) topProductsChart.destroy();
    topProductsChart = new Chart(ctx, {
      type: 'bar',
      data: { labels, datasets: [{ label: 'Revenue', data, backgroundColor: '#2563eb' }] },
      options: { responsive: true, indexAxis: 'y', plugins: { legend: { display: false } }, scales: { x: { beginAtZero: true } } },
    });
  }

  return { render, mount };
})();
