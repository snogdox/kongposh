const http = require('http');
const fs = require('fs');
const path = require('path');
const crypto = require('crypto');
const { URL } = require('url');
const { loadEnv } = require('./src/env');

loadEnv();

const db = require('./src/db');
const {
  ORDER_STATUSES,
  sanitizeUser,
  normalizePhone,
  buildTimeline,
  filterProducts,
  validateAndBuildOrder,
  isValidEmail,
  generateEmailOtp,
  hashEmailOtp,
  verifyEmailOtpHash,
  getEmailProvider,
  sendVerificationOtpEmail,
  sendOrderConfirmationEmail,
} = require('./src/shared');
const {
  hashPassword,
  verifyPassword,
  signSession,
  getSessionFromRequest,
  makeSessionCookie,
  clearSessionCookie,
} = require('./src/auth');

const PORT = parseInt(process.env.PORT || '4000', 10);
const HOST = process.env.HOST || '0.0.0.0';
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

function isCrossSiteHttps(req) {
  const proto = String(req.headers['x-forwarded-proto'] || '').toLowerCase();
  const isHttps = proto === 'https' || Boolean(req.socket && req.socket.encrypted);
  const origin = req.headers.origin || '';
  const host = req.headers.host || '';
  return Boolean(isHttps && origin && host && !origin.includes(host));
}

const server = http.createServer(async (req, res) => {
  const reqUrl = new URL(req.url, `http://${req.headers.host || 'localhost'}`);
  const pathname = reqUrl.pathname;
  const method = req.method.toUpperCase();

  // CORS headers for cross-origin frontends calling https://kongposh.onrender.com
  const origin = req.headers.origin;
  if (origin) {
    res.setHeader('Access-Control-Allow-Origin', origin);
    res.setHeader('Vary', 'Origin');
    res.setHeader('Access-Control-Allow-Credentials', 'true');
  } else {
    res.setHeader('Access-Control-Allow-Origin', '*');
  }
  res.setHeader('Access-Control-Allow-Methods', 'GET, POST, PATCH, OPTIONS');
  res.setHeader('Access-Control-Allow-Headers', 'Content-Type');

  if (method === 'OPTIONS') {
    res.writeHead(204);
    res.end();
    return;
  }

  try {
    // =========================================================================
    // 1. HEALTH & CATALOG APIs
    // =========================================================================
    if (method === 'GET' && pathname === '/api/health') {
      const [products, orders] = await Promise.all([db.getProducts(), db.getAllOrders()]);
      return sendJson(res, 200, {
        ok: true,
        service: 'Kongposh Heritage Storefront API',
        database: db.getDatabaseMode(),
        emailProvider: getEmailProvider(process.env).provider,
        productsCount: products.length,
        ordersCount: orders.length,
      });
    }

    if (method === 'GET' && pathname === '/api/products') {
      const q = (reqUrl.searchParams.get('q') || '').trim().toLowerCase();
      const category = (reqUrl.searchParams.get('category') || 'all').trim().toLowerCase();
      const items = filterProducts(await db.getProducts(), { q, category });
      return sendJson(res, 200, { products: items, database: db.getDatabaseMode() });
    }

    if (method === 'GET' && pathname.startsWith('/api/batches/')) {
      const code = decodeURIComponent(pathname.replace('/api/batches/', '')).trim().toUpperCase();
      const batch = await db.getBatch(code);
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
      const products = await db.getProducts();
      const session = getSessionFromRequest(req);
      const built = validateAndBuildOrder(body, products, session ? session.userId : null);
      if (built.error) {
        return sendJson(res, built.status, { error: built.error });
      }
      if (!built.order.customer.email && session) {
        const acct = await db.getUserById(session.userId).catch(() => null);
        if (acct && acct.email) built.order.customer.email = acct.email;
      }

      const createdOrder = await db.createOrder(built.order);
      await sendOrderConfirmationEmail(process.env, createdOrder).catch(() => {});
      return sendJson(res, 201, {
        success: true,
        order: {
          ...createdOrder,
          timeline: buildTimeline(createdOrder.status, createdOrder.date),
        },
      });
    }

    if (method === 'GET' && pathname === '/api/orders/track') {
      const orderId = (reqUrl.searchParams.get('orderId') || '').trim().toUpperCase();
      if (!orderId) {
        return sendJson(res, 400, { error: 'Order ID is required' });
      }
      const order = await db.getOrderById(orderId);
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
    if (method === 'POST' && pathname === '/api/auth/register/request-otp') {
      const { name, email, phone, password, address, city, pin } = await parseJsonBody(req);
      const cleanEmail = String(email || '').trim().toLowerCase();
      const cleanPhone = phone ? normalizePhone(phone) : '';

      if (!name || !isValidEmail(cleanEmail) || !password) {
        return sendJson(res, 400, {
          error: 'Full name, a valid email address, and password are required.',
        });
      }
      if (String(password).length < 6) {
        return sendJson(res, 400, { error: 'Password must be at least 6 characters.' });
      }

      const existing = await db.findUserByIdentifier({ email: cleanEmail, phone: cleanPhone });
      if (existing) {
        return sendJson(res, 409, { error: 'An account with this email or mobile already exists.' });
      }

      const prevOtp = await db.getEmailOtp(cleanEmail);
      if (prevOtp && prevOtp.created_at) {
        const elapsedMs = Date.now() - new Date(prevOtp.created_at).getTime();
        if (elapsedMs < 30000) {
          const waitSec = Math.ceil((30000 - elapsedMs) / 1000);
          return sendJson(res, 429, {
            error: `Please wait ${waitSec}s before requesting another verification code.`,
          });
        }
      }

      if (getEmailProvider(process.env).provider === 'none') {
        return sendJson(res, 503, {
          error:
            'Email service is not configured yet. Add RESEND_API_KEY in .env.',
        });
      }

      const secret = process.env.SESSION_SECRET || 'kongposh_heritage_craft_secret_2026_kashmir';
      const otp = generateEmailOtp();
      const expiresAt = new Date(Date.now() + 10 * 60 * 1000).toISOString();
      const payload = {
        name: String(name).trim(),
        email: cleanEmail,
        phone: cleanPhone,
        passwordHash: hashPassword(password),
        address: address ? String(address).trim() : '',
        city: city ? String(city).trim() : '',
        pin: pin ? String(pin).trim() : '',
      };

      await db.saveEmailOtp({
        email: cleanEmail,
        codeHash: hashEmailOtp(cleanEmail, otp, secret),
        payload,
        expiresAt,
      });

      try {
        await sendVerificationOtpEmail(process.env, {
          toEmail: cleanEmail,
          toName: payload.name,
          code: otp,
        });
      } catch (err) {
        await db.deleteEmailOtp(cleanEmail).catch(() => {});
        return sendJson(res, 502, { error: err.message });
      }

      return sendJson(res, 200, { success: true, email: cleanEmail, expiresInSeconds: 600 });
    }

    if (method === 'POST' && pathname === '/api/auth/register/verify-otp') {
      const { email, code } = await parseJsonBody(req);
      const cleanEmail = String(email || '').trim().toLowerCase();
      const cleanCode = String(code || '').trim();

      if (!isValidEmail(cleanEmail) || !/^\d{6}$/.test(cleanCode)) {
        return sendJson(res, 400, { error: 'Enter your email and the 6-digit verification code.' });
      }

      const record = await db.getEmailOtp(cleanEmail);
      if (!record) {
        return sendJson(res, 400, {
          error: 'No pending verification found. Please request a new code.',
        });
      }
      if (new Date(record.expires_at).getTime() < Date.now()) {
        await db.deleteEmailOtp(cleanEmail);
        return sendJson(res, 400, {
          error: 'Verification code expired. Please request a new code.',
        });
      }
      if ((record.attempts || 0) >= 5) {
        await db.deleteEmailOtp(cleanEmail);
        return sendJson(res, 429, {
          error: 'Too many failed attempts. Please request a new verification code.',
        });
      }

      const secret = process.env.SESSION_SECRET || 'kongposh_heritage_craft_secret_2026_kashmir';
      if (!verifyEmailOtpHash(cleanEmail, cleanCode, record.code_hash, secret)) {
        await db.incrementEmailOtpAttempts(cleanEmail);
        const remaining = Math.max(0, 4 - (record.attempts || 0));
        return sendJson(res, 400, {
          error: `Invalid verification code. ${remaining} attempt(s) remaining.`,
        });
      }

      const p = record.payload || {};
      const existing = await db.findUserByIdentifier({ email: cleanEmail, phone: p.phone || '' });
      if (existing) {
        await db.deleteEmailOtp(cleanEmail);
        return sendJson(res, 409, { error: 'An account with this email or mobile already exists.' });
      }

      const newUser = await db.createUser({
        id: `usr_${crypto.randomUUID().slice(0, 8)}`,
        name: p.name,
        email: cleanEmail,
        phone: p.phone || '',
        passwordHash: p.passwordHash,
        role: 'USER',
        address: p.address || '',
        city: p.city || '',
        pin: p.pin || '',
        emailVerified: true,
        createdAt: new Date().toISOString(),
      });
      await db.deleteEmailOtp(cleanEmail);

      const token = signSession({ userId: newUser.id, role: newUser.role, name: newUser.name });
      return sendJson(
        res,
        201,
        { success: true, user: sanitizeUser(newUser) },
        { 'Set-Cookie': makeSessionCookie(token, undefined, isCrossSiteHttps(req)) }
      );
    }

    if (method === 'POST' && pathname === '/api/auth/register') {
      return sendJson(res, 400, {
        error: 'Email verification is required. Please request and verify a 6-digit OTP first.',
      });
    }

    if (method === 'POST' && pathname === '/api/auth/login') {
      const { identifier, password } = await parseJsonBody(req);
      if (!identifier || !password) {
        return sendJson(res, 400, { error: 'Email/phone and password are required.' });
      }

      const clean = String(identifier).trim();
      const cleanEmail = clean.includes('@') ? clean.toLowerCase() : '';
      const cleanPhone = !clean.includes('@') ? normalizePhone(clean) : '';

      const user = await db.findUserByIdentifier({
        email: cleanEmail,
        phone: cleanPhone,
        raw: clean,
      });

      if (!user || !verifyPassword(password, user.passwordHash)) {
        return sendJson(res, 401, { error: 'Invalid credentials. Please try again.' });
      }

      const token = signSession({ userId: user.id, role: user.role, name: user.name });
      return sendJson(
        res,
        200,
        { success: true, user: sanitizeUser(user) },
        { 'Set-Cookie': makeSessionCookie(token, undefined, isCrossSiteHttps(req)) }
      );
    }

    if (method === 'POST' && pathname === '/api/auth/logout') {
      return sendJson(
        res,
        200,
        { success: true },
        { 'Set-Cookie': clearSessionCookie(isCrossSiteHttps(req)) }
      );
    }

    if (method === 'GET' && pathname === '/api/auth/me') {
      const session = getSessionFromRequest(req);
      if (!session) {
        return sendJson(res, 200, { authenticated: false, user: null, orders: [] });
      }
      const user = await db.getUserById(session.userId);
      if (!user) {
        return sendJson(res, 200, { authenticated: false, user: null, orders: [] });
      }

      const userOrders = await db.getUserOrders(user);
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
        const [orders, products] = await Promise.all([db.getAllOrders(), db.getProducts()]);
        const totalRevenue = orders
          .filter((o) => o.status !== 'Cancelled')
          .reduce((sum, o) => sum + o.total, 0);
        const pendingCod = orders.filter(
          (o) => o.status !== 'Delivered' && o.status !== 'Cancelled'
        ).length;

        return sendJson(res, 200, {
          metrics: {
            totalOrders: orders.length,
            totalRevenue,
            pendingCod,
            totalProducts: products.length,
          },
          orders,
          products,
        });
      }

      if (method === 'PATCH' && pathname.match(/^\/api\/admin\/orders\/[^/]+\/status$/)) {
        const orderId = decodeURIComponent(pathname.split('/')[4]);
        const { status } = await parseJsonBody(req);
        if (!ORDER_STATUSES.includes(status)) {
          return sendJson(res, 400, { error: 'Invalid status value.' });
        }

        const order = await db.updateOrderStatus(orderId, status);
        if (!order) return sendJson(res, 404, { error: 'Order not found.' });
        return sendJson(res, 200, { success: true, order });
      }

      if (method === 'PATCH' && pathname.match(/^\/api\/admin\/products\/[^/]+\/stock$/)) {
        const productId = decodeURIComponent(pathname.split('/')[4]);
        const { stock } = await parseJsonBody(req);
        const parsedStock = parseInt(stock, 10);
        if (Number.isNaN(parsedStock) || parsedStock < 0) {
          return sendJson(res, 400, { error: 'Stock must be a non-negative integer.' });
        }

        const product = await db.updateProductStock(productId, parsedStock);
        if (!product) return sendJson(res, 404, { error: 'Product not found.' });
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

server.on('error', (err) => {
  if (err.code === 'EADDRINUSE') {
    console.warn(`Port ${PORT} is busy, selecting next available port...`);
    server.listen(0);
  } else {
    console.error('Server error:', err);
    process.exit(1);
  }
});

db.initDatabase()
  .then(({ mode }) => {
    server.listen(PORT, HOST, () => {
      const addr = server.address();
      const actualPort = typeof addr === 'object' && addr ? addr.port : PORT;
      console.log('');
      console.log('====================================================');
      console.log('  KONGPOSH HERITAGE STOREFRONT & NODE.JS BACKEND');
      console.log('====================================================');
      const fallbackHint = (process.env.DATABASE_URL || process.env.POSTGRES_URL || process.env.SUPABASE_DB_URL)
        ? 'Check Postgres connection / install pg with "npm install pg"'
        : (process.env.SUPABASE_URL || process.env.NEXT_PUBLIC_SUPABASE_URL)
          ? 'Add DATABASE_URL or SUPABASE_SERVICE_ROLE_KEY in .env to connect Supabase'
          : 'Set DATABASE_URL (or SUPABASE_URL & SUPABASE_SERVICE_ROLE_KEY) in .env';
      const dbLabel =
        mode === 'postgres'
          ? 'Supabase PostgreSQL (Direct Postgres Connected)'
          : mode === 'supabase'
            ? 'Supabase PostgreSQL (REST API Connected)'
            : `Local JSON Fallback (${fallbackHint})`;
      console.log(`  Database   : ${dbLabel}`);
      console.log(`  Storefront : http://localhost:${actualPort}`);
      console.log(`  Admin Panel: http://localhost:${actualPort}/admin`);
      console.log(`  API Health : http://localhost:${actualPort}/api/health`);
      console.log('====================================================');
      console.log('');
    });
  })
  .catch((err) => {
    console.error('Database initialization failed:', err);
    process.exit(1);
  });
