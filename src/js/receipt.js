const Receipt = (() => {
  function build(sale, settings) {
    const symbol = settings.currency_symbol || '$';
    const fmt = (n) => `${symbol}${Number(n || 0).toFixed(2)}`;
    const itemsHtml = sale.items
      .map(
        (i) => `
      <tr>
        <td>${escapeHtml(i.code || '-')}<br/>${escapeHtml(i.name)}</td>
        <td style="text-align:center">${i.quantity}</td>
        <td style="text-align:right">${fmt(i.unit_price)}</td>
        <td style="text-align:right">${fmt(i.discount_amount || 0)}</td>
        <td style="text-align:right">${fmt(i.vat_amount || 0)}</td>
        <td style="text-align:right">${fmt(i.subtotal)}</td>
      </tr>`
      )
      .join('');

    return `
<!DOCTYPE html>
<html>
<head>
<meta charset="utf-8" />
<style>
  body { font-family: 'Courier New', monospace; width: 300px; margin: 0 auto; padding: 10px; font-size: 12px; }
  h2 { text-align: center; margin: 4px 0; }
  .center { text-align: center; }
  hr { border: none; border-top: 1px dashed #000; }
  table { width: 100%; border-collapse: collapse; }
  td, th { padding: 2px 0; font-size: 12px; }
  .totals td { padding-top: 4px; }
  .footer { text-align: center; margin-top: 10px; }
</style>
</head>
<body>
  <h2>${escapeHtml(settings.store_name || 'Store')}</h2>
  <div class="center">${escapeHtml(settings.store_address || '')}</div>
  <div class="center">${escapeHtml(settings.store_phone || '')}</div>
  <hr />
  <div>Txn: ${escapeHtml(sale.transaction_id)}</div>
  <div>Date: ${new Date(sale.timestamp).toLocaleString()}</div>
  ${sale.customer_name ? `<div>Customer: ${escapeHtml(sale.customer_name)}</div>` : ''}
  <hr />
  <table>
    <thead><tr><th style="text-align:left">Code / Item</th><th>Qty</th><th style="text-align:right">Price</th><th style="text-align:right">Disc</th><th style="text-align:right">VAT</th><th style="text-align:right">Total</th></tr></thead>
    <tbody>${itemsHtml}</tbody>
  </table>
  <hr />
  <table class="totals">
    <tr><td>Subtotal</td><td style="text-align:right">${fmt(sale.subtotal)}</td></tr>
    <tr><td>Discount</td><td style="text-align:right">-${fmt(sale.discount)}</td></tr>
    <tr><td>Tax</td><td style="text-align:right">${fmt(sale.tax)}</td></tr>
    <tr><td><b>Total</b></td><td style="text-align:right"><b>${fmt(sale.total)}</b></td></tr>
    <tr><td>Payment (${escapeHtml(sale.payment_method)})</td><td style="text-align:right">${sale.cash_received !== null && sale.cash_received !== undefined ? fmt(sale.cash_received) : '-'}</td></tr>
    <tr><td>Change</td><td style="text-align:right">${fmt(sale.change)}</td></tr>
    ${sale.sale_type === 'credit' ? `<tr><td>Amount Paid</td><td style="text-align:right">${fmt(sale.amount_paid)}</td></tr><tr><td><b>Balance Due</b></td><td style="text-align:right"><b>${fmt(sale.balance_due)}</b></td></tr>` : ''}
  </table>
  <hr />
  <div class="footer">${escapeHtml(settings.receipt_footer || '')}</div>
</body>
</html>`;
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

  return { build };
})();
