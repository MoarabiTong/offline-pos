const Dashboard = (() => {
  let chartInstance = null;

  function render() {
    return `
      <div class="d-flex justify-content-between align-items-center mb-4">
        <h2 class="mb-0">Dashboard</h2>
      </div>

      <div class="row g-3 mb-4">
        <div class="col-md-3">
          <div class="card stat-card p-3">
            <div class="stat-label">Today's Sales</div>
            <div class="stat-value text-success" id="stat-today-sales">$0.00</div>
          </div>
        </div>
        <div class="col-md-3">
          <div class="card stat-card p-3">
            <div class="stat-label">Transactions Today</div>
            <div class="stat-value" id="stat-today-count">0</div>
          </div>
        </div>
        <div class="col-md-3">
          <div class="card stat-card p-3">
            <div class="stat-label">Total Products</div>
            <div class="stat-value" id="stat-total-products">0</div>
          </div>
        </div>
        <div class="col-md-3">
          <div class="card stat-card p-3">
            <div class="stat-label">Low Stock Items</div>
            <div class="stat-value text-warning" id="stat-low-stock">0</div>
          </div>
        </div>
      </div>

      <div class="row g-3">
        <div class="col-md-7">
          <div class="card stat-card p-3">
            <h5>Last 7 Days Sales</h5>
            <canvas id="sales-trend-chart" height="200"></canvas>
          </div>
        </div>
        <div class="col-md-5">
          <div class="card stat-card p-3">
            <h5>Recent Sales</h5>
            <div id="recent-sales-list" class="list-group list-group-flush"></div>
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
    const threshold = settings.low_stock_threshold;

    const products = await db.products.toArray();
    document.getElementById('stat-total-products').textContent = products.length;
    const lowStock = products.filter((p) => p.stock_quantity <= threshold);
    document.getElementById('stat-low-stock').textContent = lowStock.length;

    const allSales = await db.sales.orderBy('timestamp').reverse().toArray();
    const today = startOfDay(new Date());
    const todaySales = allSales.filter((s) => new Date(s.timestamp) >= today);
    const todayTotal = todaySales.reduce((sum, s) => sum + s.total, 0);
    document.getElementById('stat-today-sales').textContent = Utils.money(todayTotal);
    document.getElementById('stat-today-count').textContent = todaySales.length;

    const recentList = document.getElementById('recent-sales-list');
    const recent = allSales.slice(0, 8);
    if (recent.length === 0) {
      recentList.innerHTML = '<div class="text-muted p-2">No sales yet.</div>';
    } else {
      recentList.innerHTML = recent
        .map(
          (s) => `
        <div class="list-group-item d-flex justify-content-between align-items-center">
          <div>
            <div class="fw-semibold">${Utils.escapeHtml(s.transaction_id)}</div>
            <div class="text-muted small">${Utils.formatDate(s.timestamp)}</div>
          </div>
          <span class="fw-bold">${Utils.money(s.total)}</span>
        </div>`
        )
        .join('');
    }

    renderChart(allSales);
  }

  function renderChart(allSales) {
    const labels = [];
    const data = [];
    for (let i = 6; i >= 0; i--) {
      const day = new Date();
      day.setDate(day.getDate() - i);
      const dayStart = startOfDay(day);
      const dayEnd = new Date(dayStart);
      dayEnd.setDate(dayEnd.getDate() + 1);
      const total = allSales
        .filter((s) => {
          const t = new Date(s.timestamp);
          return t >= dayStart && t < dayEnd;
        })
        .reduce((sum, s) => sum + s.total, 0);
      labels.push(dayStart.toLocaleDateString(undefined, { month: 'short', day: 'numeric' }));
      data.push(Number(total.toFixed(2)));
    }

    const ctx = document.getElementById('sales-trend-chart');
    if (chartInstance) {
      chartInstance.destroy();
    }
    chartInstance = new Chart(ctx, {
      type: 'line',
      data: {
        labels,
        datasets: [
          {
            label: 'Sales',
            data,
            borderColor: '#2563eb',
            backgroundColor: 'rgba(37,99,235,0.15)',
            fill: true,
            tension: 0.3,
          },
        ],
      },
      options: {
        responsive: true,
        plugins: { legend: { display: false } },
        scales: { y: { beginAtZero: true } },
      },
    });
  }

  return { render, mount };
})();
