const BASE_URL = process.env.BASE_URL || 'http://localhost:4000';
let cookieHeader = '';

async function req(endpoint, options = {}) {
  const headers = { ...(options.headers || {}) };
  if (cookieHeader) headers['Cookie'] = cookieHeader;
  if (options.body && typeof options.body === 'object') {
    headers['Content-Type'] = 'application/json';
    options.body = JSON.stringify(options.body);
  }
  const res = await fetch(`${BASE_URL}${endpoint}`, { ...options, headers });
  const setCookie = res.headers.get('set-cookie');
  if (setCookie) cookieHeader = setCookie.split(';')[0];

  const data = await res.json().catch(() => ({}));
  return { status: res.status, ok: res.ok, data };
}

async function main() {
  console.log(`Testing Kongposh Node.js Backend at ${BASE_URL}...\n`);
  let passed = 0;
  let failed = 0;

  function check(cond, msg) {
    if (cond) {
      console.log(`  PASS: ${msg}`);
      passed++;
    } else {
      console.error(`  FAIL: ${msg}`);
      failed++;
    }
  }

  const health = await req('/api/health');
  check(health.ok && health.data.ok === true, 'GET /api/health returns ok');

  const prods = await req('/api/products');
  check(prods.ok && prods.data.products.length >= 6, 'GET /api/products returns at least 6 royal products');

  const batch = await req('/api/batches/KP-2026-PMP09');
  check(batch.ok && batch.data.verified === true, 'GET /api/batches/KP-2026-PMP09 verifies GI batch');

  const orderRes = await req('/api/orders', {
    method: 'POST',
    body: {
      customer: {
        name: 'Test Patron',
        phone: '+919876543210',
        address: '12 Residency Road',
        city: 'Srinagar',
        pin: '190001',
      },
      paymentMethod: 'Cash on Delivery (COD)',
      items: [{ productId: 'grand-saffron-reserve', variant: '5g Reserve Tin', qty: 1 }],
    },
  });
  check(orderRes.status === 201 && orderRes.data.order.total === 2450, 'POST /api/orders calculates price server-side and creates order');

  const orderId = orderRes.data.order?.orderId;
  const trackRes = await req(`/api/orders/track?orderId=${encodeURIComponent(orderId)}`);
  check(trackRes.ok && trackRes.data.order.status === 'Confirmed', 'GET /api/orders/track returns live order status & timeline');

  const adminLogin = await req('/api/auth/login', {
    method: 'POST',
    body: { identifier: 'admin@kongposh.in', password: 'kongposh2026!' },
  });
  check(adminLogin.ok && adminLogin.data.user.role === 'ADMIN', 'POST /api/auth/login authenticates admin');

  const overview = await req('/api/admin/overview');
  check(overview.ok && overview.data.orders.length >= 1, 'GET /api/admin/overview returns orders and metrics');

  const statusUpdate = await req(`/api/admin/orders/${encodeURIComponent(orderId)}/status`, {
    method: 'PATCH',
    body: { status: 'Dispatched' },
  });
  check(statusUpdate.ok && statusUpdate.data.order.status === 'Dispatched', 'PATCH /api/admin/orders/:id/status updates dispatch status');

  console.log(`\nResults: ${passed} PASSED | ${failed} FAILED`);
  if (failed > 0) process.exit(1);
}

main().catch((err) => {
  console.error('Test failed:', err);
  process.exit(1);
});
