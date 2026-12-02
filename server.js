const http = require('http');
const fs = require('fs');
const path = require('path');
const crypto = require('crypto');
const { URL } = require('url');
const { readDb, writeDb } = require('./src/db');
const {
  hashPassword,
  verifyPassword,
  signSession,
  getSessionFromRequest,
  makeSessionCookie,
  clearSessionCookie,
} = require('./src/auth');

const PORT = parseInt(process.env.PORT || '4000', 10);
const ROOT_DIR = __dirname;
const MAX_BODY_BYTES = 1024 * 1024; // 1MB

const MIME_TYPES = {
  '.html': 'text/html; charset=utf-8',
  '.js': 'application/javascript; charset=utf-8',
  '.css': 'text/css; charset=utf-8',
  '.json': 'application/json; charset=utf-8',
  '.png': 'image/png',
  '.jpg': 'image/jpeg',
  '.jpeg': 'image/jpeg',
  '.svg': 'image/svg+xml',
  '.ico': 'image/x-icon',
};

function sendJson(res, statusCode, payload, extraHeaders = {}) {
  const body = JSON.stringify(payload);
  res.writeHead(statusCode, {
    'Content-Type': 'application/json; charset=utf-8',
    'X-Content-Type-Options': 'nosniff',
    'Cache-Control': 'no-store',
    ...extraHeaders,
  });
  res.end(body);
}

function sendFile(res, filePath) {
  fs.readFile(filePath, (err, content) => {
    if (err) {
      res.writeHead(404, { 'Content-Type': 'text/plain; charset=utf-8' });
      res.end('404 Not Found');
      return;
    }
    const ext = path.extname(filePath).toLowerCase();
    res.writeHead(200, {
      'Content-Type': MIME_TYPES[ext] || 'application/octet-stream',
      'X-Content-Type-Options': 'nosniff',
    });
    res.end(content);
  });
}

function parseJsonBody(req) {
  return new Promise((resolve, reject) => {
    let size = 0;
    const chunks = [];
    req.on('data', (chunk) => {
      size += chunk.length;
      if (size > MAX_BODY_BYTES) {
        reject(new Error('Request payload too large'));
        req.destroy();
        return;
      }
      chunks.push(chunk);
    });
    req.on('end', () => {
      if (chunks.length === 0) return resolve({});
      try {
        const parsed = JSON.parse(Buffer.concat(chunks).toString('utf8'));
        resolve(parsed);
      } catch {
        reject(new Error('Invalid JSON payload'));
      }
    });
    req.on('error', reject);
  });
}

function sanitizeUser(user) {
  if (!user) return null;
  const { passwordHash, ...safe } = user;
  return safe;
}

function normalizePhone(phone) {
  if (!phone) return '';
  const cleaned = String(phone).replace(/[\s\-().]/g, '');
  if (/^\d{10}$/.test(cleaned)) return `+91${cleaned}`;
  return cleaned.startsWith('+') ? cleaned : `+${cleaned}`;
}

function buildTimeline(status, createdAtStr) {
  const stages = [
    { key: 'Confirmed', label: 'Order Confirmed & Sealed' },
    { key: 'GI Inspected', label: 'Pampore / Srinagar GI Batch Inspection' },
    { key: 'Dispatched', label: 'Insured Air Courier Dispatch' },
    { key: 'Out for Delivery', label: 'Out for Delivery' },
    { key: 'Delivered', label: 'Delivered to Patron' },
  ];
  const currentIdx = Math.max(
    0,
    stages.findIndex((s) => s.key.toLowerCase() === String(status).toLowerCase())
  );
  return stages.map((stage, idx) => ({
    ...stage,
    completed: idx <= currentIdx,
    current: idx === currentIdx,
    timestamp: idx === 0 ? createdAtStr : null,
  }));
}

const server = http.createServer(async (req, res) => {
  const reqUrl = new URL(req.url, `http://${req.headers.host || 'localhost'}`);
  const pathname = reqUrl.pathname;
  const method = req.method.toUpperCase();

  try {
    // =========================================================================
    // 1. HEALTH & CATALOG APIs
    // =========================================================================
    if (method === 'GET' && pathname === '/api/health') {
      const db = readDb();
      return sendJson(res, 200, {
        ok: true,
        service: 'Kongposh Heritage Storefront API',
        productsCount: db.products.length,
        ordersCount: db.orders.length,
      });
    }

    if (method === 'GET' && pathname === '/api/products') {
      const db = readDb();
      const q = (reqUrl.searchParams.get('q') || '').trim().toLowerCase();
      const category = (reqUrl.searchParams.get('category') || 'all').trim().toLowerCase();

      let items = db.products;
      if (category && category !== 'all') {
        items = items.filter((p) => p.category.toLowerCase() === category);
      }
      if (q) {
        items = items.filter(
          (p) =>
            p.title.toLowerCase().includes(q) ||
            p.subtitle.toLowerCase().includes(q) ||
            p.categoryLabel.toLowerCase().includes(q) ||
            p.origin.toLowerCase().includes(q)
        );
      }
      return sendJson(res, 200, { products: items });
    }

    if (method === 'GET' && pathname.startsWith('/api/batches/')) {
      const code = decodeURIComponent(pathname.replace('/api/batches/', '')).trim().toUpperCase();
      const db = readDb();
      const batch = db.batches.find((b) => b.code.toUpperCase() === code);
      if (!batch) {
        return sendJson(res, 404, {
          verified: false,
          error: `Batch #${code || 'UNKNOWN'} not found in Autumn 2026 registry. Try PK-24, KP-24, or KP-SHAWL-09.`,
        });
      }
      return sendJson(res, 200, { verified: true, batch });
    }

    // =========================================================================
    // 2. ORDERS & TRACKING APIs
    // =========================================================================
    if (method === 'POST' && pathname === '/api/orders') {
      const body = await parseJsonBody(req);
      const { customer, items, paymentMethod } = body;

      if (!customer || !customer.name || !customer.phone || !customer.address || !customer.city || !customer.pin) {
        return sendJson(res, 400, {
          error: 'Complete shipping details (name, phone, address, city, 6-digit PIN) are required.',
        });
      }
      if (!/^\d{6}$/.test(String(customer.pin).trim())) {
        return sendJson(res, 400, { error: 'Please enter a valid 6-digit Indian PIN code.' });
      }
      if (!Array.isArray(items) || items.length === 0) {
        return sendJson(res, 400, { error: 'Your shopping bag is empty.' });
      }

      const db = readDb();
      const verifiedItems = [];
      let subtotal = 0;
      let totalGstIncluded = 0;

      for (const reqItem of items) {
        const product = db.products.find((p) => p.id === reqItem.productId);
        if (!product) {
          return sendJson(res, 400, { error: `Unknown product: ${reqItem.productId}` });
        }
        const variant = product.variants.find((v) => v.label === reqItem.variant) || product.variants[0];
        const qty = Math.max(1, Math.min(20, parseInt(reqItem.qty, 10) || 1));

        if (product.stock < qty) {
          return sendJson(res, 400, {
            error: `Insufficient stock for ${product.title}. Only ${product.stock} remaining.`,
          });
        }

        const lineTotal = variant.price * qty;
        const gstRate = product.gstRate || 5;
        const gstPart = Math.round(lineTotal - lineTotal / (1 + gstRate / 100));

        subtotal += lineTotal;
        totalGstIncluded += gstPart;

        // Decrement stock
        product.stock -= qty;

        verifiedItems.push({
          productId: product.id,
          title: product.title,
          variant: variant.label,
          unitPrice: variant.price,
          qty,
          lineTotal,
          gstRate,
          image: product.image,
        });
      }

      const session = getSessionFromRequest(req);
      const orderId = `KPG-2026-${crypto.randomInt(1000, 9999)}`;
      const now = new Date();
      const formattedDate = now.toLocaleDateString('en-IN', {
        day: 'numeric',
        month: 'short',
        year: 'numeric',
      });

      const newOrder = {
        orderId,
        userId: session ? session.userId : null,
        date: formattedDate,
        createdAt: now.toISOString(),
        customer: {
          name: String(customer.name).trim(),
          phone: normalizePhone(customer.phone),
          address: String(customer.address).trim(),
          city: String(customer.city).trim(),
          pin: String(customer.pin).trim(),
          gstin: customer.gstin ? String(customer.gstin).trim().toUpperCase() : '',
        },
        paymentMethod: paymentMethod || 'Cash on Delivery (COD)',
        items: verifiedItems,
        subtotal,
        shipping: 0,
        gstIncluded: totalGstIncluded,
        total: subtotal,
        status: 'Confirmed',
      };

      db.orders.unshift(newOrder);
      writeDb(db);

      return sendJson(res, 201, {
        success: true,
        order: {
          ...newOrder,
          timeline: buildTimeline(newOrder.status, newOrder.date),
        },
      });
    }

    if (method === 'GET' && pathname === '/api/orders/track') {
      const orderId = (reqUrl.searchParams.get('orderId') || '').trim().toUpperCase();
      if (!orderId) {
        return sendJson(res, 400, { error: 'Order ID is required' });
      }
      const db = readDb();
      const order = db.orders.find((o) => o.orderId.toUpperCase() === orderId);
      if (!order) {
        return sendJson(res, 404, { error: `No order found with ID "${orderId}".` });
      }
      return sendJson(res, 200, {
        order: {
          orderId: order.orderId,
          date: order.date,
          status: order.status,
          paymentMethod: order.paymentMethod,
          total: order.total,
          gstIncluded: order.gstIncluded,
          items: order.items,
          customer: {
            name: order.customer.name,
            city: order.customer.city,
            pin: order.customer.pin,
            gstin: order.customer.gstin,
          },
          timeline: buildTimeline(order.status, order.date),
        },
      });
    }

    // =========================================================================
    // 3. PATRON & ADMIN AUTHENTICATION APIs
    // =========================================================================
    if (method === 'POST' && pathname === '/api/auth/register') {
      const { name, email, phone, password, address, city, pin } = await parseJsonBody(req);
      if (!name || !password || (!email && !phone)) {
        return sendJson(res, 400, {
          error: 'Name, password, and either email or mobile number are required.',
        });
      }
      if (String(password).length < 6) {
        return sendJson(res, 400, { error: 'Password must be at least 6 characters.' });
      }

      const db = readDb();
      const cleanEmail = email ? String(email).trim().toLowerCase() : '';
      const cleanPhone = phone ? normalizePhone(phone) : '';

      const existing = db.users.find(
        (u) => (cleanEmail && u.email === cleanEmail) || (cleanPhone && u.phone === cleanPhone)
      );
      if (existing) {
        return sendJson(res, 409, { error: 'An account with this email or mobile already exists.' });
      }

      const newUser = {
        id: `usr_${crypto.randomUUID().slice(0, 8)}`,
        name: String(name).trim(),
        email: cleanEmail,
        phone: cleanPhone,
        passwordHash: hashPassword(password),
        role: 'USER',
        address: address ? String(address).trim() : '',
        city: city ? String(city).trim() : '',
        pin: pin ? String(pin).trim() : '',
        createdAt: new Date().toISOString(),
      };

      db.users.push(newUser);
      writeDb(db);

      const token = signSession({ userId: newUser.id, role: newUser.role, name: newUser.name });
      return sendJson(
        res,
        201,
        { success: true, user: sanitizeUser(newUser) },
        { 'Set-Cookie': makeSessionCookie(token) }
      );
    }

    if (method === 'POST' && pathname === '/api/auth/login') {
      const { identifier, password } = await parseJsonBody(req);
      if (!identifier || !password) {
        return sendJson(res, 400, { error: 'Email/phone and password are required.' });
      }

      const clean = String(identifier).trim();
      const cleanEmail = clean.toLowerCase();
      const cleanPhone = normalizePhone(clean);

      const db = readDb();
      const user = db.users.find(
        (u) => u.email === cleanEmail || u.phone === cleanPhone || u.phone === clean
      );
      if (!user || !verifyPassword(password, user.passwordHash)) {
        return sendJson(res, 401, { error: 'Invalid credentials. Please try again.' });
      }

      const token = signSession({ userId: user.id, role: user.role, name: user.name });
      return sendJson(
        res,
        200,
        { success: true, user: sanitizeUser(user) },
        { 'Set-Cookie': makeSessionCookie(token) }
      );
    }

    if (method === 'POST' && pathname === '/api/auth/logout') {
      return sendJson(
        res,
        200,
        { success: true },
        { 'Set-Cookie': clearSessionCookie() }
      );
    }

    if (method === 'GET' && pathname === '/api/auth/me') {
      const session = getSessionFromRequest(req);
      if (!session) {
        return sendJson(res, 200, { authenticated: false, user: null, orders: [] });
      }
      const db = readDb();
      const user = db.users.find((u) => u.id === session.userId);
      if (!user) {
        return sendJson(res, 200, { authenticated: false, user: null, orders: [] });
      }

      const userOrders = db.orders.filter(
        (o) =>
          o.userId === user.id ||
          (user.phone && o.customer.phone === user.phone)
      );

      return sendJson(res, 200, {
        authenticated: true,
        user: sanitizeUser(user),
        orders: userOrders,
      });
    }

    // =========================================================================
    // 4. ADMIN ORDER & INVENTORY MANAGEMENT APIs
    // =========================================================================
    if (pathname.startsWith('/api/admin/')) {
      const session = getSessionFromRequest(req);
      if (!session || session.role !== 'ADMIN') {
        return sendJson(res, 403, { error: 'Forbidden. Admin login required.' });
      }

      if (method === 'GET' && pathname === '/api/admin/overview') {
        const db = readDb();
        const totalRevenue = db.orders
          .filter((o) => o.status !== 'Cancelled')
          .reduce((sum, o) => sum + o.total, 0);
        const pendingCod = db.orders.filter(
          (o) => o.status !== 'Delivered' && o.status !== 'Cancelled'
        ).length;

        return sendJson(res, 200, {
          metrics: {
            totalOrders: db.orders.length,
            totalRevenue,
            pendingCod,
            totalProducts: db.products.length,
          },
          orders: db.orders,
          products: db.products,
        });
      }

      if (method === 'PATCH' && pathname.match(/^\/api\/admin\/orders\/[^/]+\/status$/)) {
        const orderId = decodeURIComponent(pathname.split('/')[4]);
        const { status } = await parseJsonBody(req);
        const allowed = ['Confirmed', 'GI Inspected', 'Dispatched', 'Out for Delivery', 'Delivered', 'Cancelled'];
        if (!allowed.includes(status)) {
          return sendJson(res, 400, { error: 'Invalid status value.' });
        }

        const db = readDb();
        const order = db.orders.find((o) => o.orderId === orderId);
        if (!order) return sendJson(res, 404, { error: 'Order not found.' });

        order.status = status;
        writeDb(db);
        return sendJson(res, 200, { success: true, order });
      }

      if (method === 'PATCH' && pathname.match(/^\/api\/admin\/products\/[^/]+\/stock$/)) {
        const productId = decodeURIComponent(pathname.split('/')[4]);
        const { stock } = await parseJsonBody(req);
        const parsedStock = parseInt(stock, 10);
        if (Number.isNaN(parsedStock) || parsedStock < 0) {
          return sendJson(res, 400, { error: 'Stock must be a non-negative integer.' });
        }

        const db = readDb();
        const product = db.products.find((p) => p.id === productId);
        if (!product) return sendJson(res, 404, { error: 'Product not found.' });

        product.stock = parsedStock;
        writeDb(db);
        return sendJson(res, 200, { success: true, product });
      }
    }

    // =========================================================================
    // 5. STATIC FRONTEND ROUTES
    // =========================================================================
    if (method === 'GET') {
      if (pathname === '/' || pathname === '/kongposh_storefront.html') {
        return sendFile(res, path.join(ROOT_DIR, 'kongposh_storefront.html'));
      }
      if (pathname === '/admin' || pathname === '/admin.html') {
        return sendFile(res, path.join(ROOT_DIR, 'admin.html'));
      }
      const safePath = path.normalize(pathname).replace(/^(\.\.[/\\])+/, '');
      const candidate = path.join(ROOT_DIR, safePath);
      if (candidate.startsWith(ROOT_DIR) && fs.existsSync(candidate) && fs.statSync(candidate).isFile()) {
        return sendFile(res, candidate);
      }
    }

    return sendJson(res, 404, { error: 'Endpoint not found' });
  } catch (err) {
    console.error('[KONGPOSH SERVER ERROR]', err);
    return sendJson(res, 500, { error: err.message || 'Internal server error' });
  }
});

// Ensure database is initialized on boot
readDb();

server.on('error', (err) => {
  if (err.code === 'EADDRINUSE') {
    console.warn(`Port ${PORT} is busy, selecting next available port...`);
    server.listen(0);
  } else {
    console.error('Server error:', err);
    process.exit(1);
  }
});

server.listen(PORT, () => {
  const addr = server.address();
  const actualPort = typeof addr === 'object' && addr ? addr.port : PORT;
  console.log('');
  console.log('====================================================');
  console.log('  KONGPOSH HERITAGE STOREFRONT & NODE.JS BACKEND');
  console.log('====================================================');
  console.log(`  Storefront : http://localhost:${actualPort}`);
  console.log(`  Admin Panel: http://localhost:${actualPort}/admin`);
  console.log(`  API Health : http://localhost:${actualPort}/api/health`);
  console.log('====================================================');
  console.log('');
});
