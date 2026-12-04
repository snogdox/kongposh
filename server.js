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
  getPasswordFingerprint,
  validatePasswordStrength,
  sanitizeOrderForPublicTrack,
  isTrustedOrigin,
  isCsrfSafeRequest,
  getSecurityHeaders,
  isValidEmail,
  generateEmailOtp,
  hashEmailOtp,
  verifyEmailOtpHash,
  getEmailProvider,
  sendVerificationOtpEmail,
  sendPasswordResetOtpEmail,
  sendOrderConfirmationEmail,
} = require('./src/shared');
const {
  hashPassword,
  verifyPassword,
  signSession,
  verifySession,
  getSessionFromRequest,
  makeSessionCookie,
  clearSessionCookie,
} = require('./src/auth');

const PORT = parseInt(process.env.PORT || '4000', 10);
const HOST = process.env.HOST || '0.0.0.0';
const ROOT_DIR = __dirname;
const ASSETS_DIR = path.resolve(ROOT_DIR, 'assets');
const MAX_BODY_BYTES = 64 * 1024; // 64KB
const SAFE_ASSET_EXTS = new Set(['.png', '.jpg', '.jpeg', '.webp', '.svg', '.ico', '.css', '.js']);

const MIME_TYPES = {
  '.html': 'text/html; charset=utf-8',
  '.js': 'application/javascript; charset=utf-8',
  '.css': 'text/css; charset=utf-8',
  '.json': 'application/json; charset=utf-8',
  '.png': 'image/png',
  '.jpg': 'image/jpeg',
  '.jpeg': 'image/jpeg',
  '.webp': 'image/webp',
  '.svg': 'image/svg+xml',
  '.ico': 'image/x-icon',
};

function isRequestHttps(req) {
  const proto = String(req.headers['x-forwarded-proto'] || '').toLowerCase();
  return proto === 'https' || Boolean(req.socket && req.socket.encrypted);
}

function getClientIp(req) {
  return String(
    req.headers['cf-connecting-ip'] ||
      (req.headers['x-forwarded-for'] || '').split(',')[0] ||
      (req.socket && req.socket.remoteAddress) ||
      'unknown'
  ).trim();
}

function sendJson(res, statusCode, payload, extraHeaders = {}, isHttps = false) {
  const body = JSON.stringify(payload);
  res.writeHead(statusCode, {
    'Content-Type': 'application/json; charset=utf-8',
    'Cache-Control': 'no-store',
    ...getSecurityHeaders({ isHttps, isHtml: false }),
    ...extraHeaders,
  });
  res.end(body);
}

function sendFile(res, filePath, isHttps = false) {
  fs.readFile(filePath, (err, content) => {
    if (err) {
      res.writeHead(404, {
        'Content-Type': 'text/plain; charset=utf-8',
        ...getSecurityHeaders({ isHttps, isHtml: false }),
      });
      res.end('404 Not Found');
      return;
    }
    const ext = path.extname(filePath).toLowerCase();
    const isHtml = ext === '.html';
    res.writeHead(200, {
      'Content-Type': MIME_TYPES[ext] || 'application/octet-stream',
      ...(isHtml ? { 'Cache-Control': 'no-store' } : {}),
      ...getSecurityHeaders({ isHttps, isHtml }),
    });
    res.end(content);
  });
}

function parseJsonBody(req) {
  return new Promise((resolve, reject) => {
    const contentLen = parseInt(req.headers['content-length'] || '0', 10);
    if (Number.isFinite(contentLen) && contentLen > MAX_BODY_BYTES) {
      const err = new Error('Request payload too large');
      err.statusCode = 413;
      reject(err);
      return;
    }
    let size = 0;
    const chunks = [];
    req.on('data', (chunk) => {
      size += chunk.length;
      if (size > MAX_BODY_BYTES) {
        const err = new Error('Request payload too large');
        err.statusCode = 413;
        reject(err);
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
        const err = new Error('Invalid JSON payload');
        err.statusCode = 400;
        reject(err);
      }
    });
    req.on('error', reject);
  });
}

function isCrossSiteHttps(req) {
  const isHttps = isRequestHttps(req);
  const origin = req.headers.origin || '';
  const host = req.headers.host || '';
  return Boolean(isHttps && origin && host && !origin.includes(host));
}

async function getVerifiedSessionUser(req) {
  const session = getSessionFromRequest(req);
  if (!session || !session.userId || !session.pwv) return null;
  if (session.purpose && session.purpose !== 'session') return null;
  const user = await db.getUserById(session.userId);
  if (!user || getPasswordFingerprint(user.passwordHash) !== session.pwv) {
    return null;
  }
  return user;
}

const server = http.createServer(async (req, res) => {
  const isHttps = isRequestHttps(req);
  const reqHost = req.headers.host || 'localhost';
  const reqUrl = new URL(req.url, `${isHttps ? 'https' : 'http'}://${reqHost}`);
  const pathname = reqUrl.pathname;
  const method = req.method.toUpperCase();
  const origin = req.headers.origin;
  const clientIp = getClientIp(req);

  if (origin && isTrustedOrigin(origin, reqHost)) {
    res.setHeader('Access-Control-Allow-Origin', origin);
    res.setHeader('Access-Control-Allow-Credentials', 'true');
  }
  res.setHeader('Vary', 'Origin');
  res.setHeader('Access-Control-Allow-Methods', 'GET, POST, PATCH, OPTIONS');
  res.setHeader('Access-Control-Allow-Headers', 'Content-Type');

  if (method === 'OPTIONS') {
    res.writeHead(204, getSecurityHeaders({ isHttps, isHtml: false }));
    res.end();
    return;
  }

  try {
    if (
      pathname.startsWith('/api/') &&
      !isCsrfSafeRequest(method, origin, req.headers.referer, reqHost)
    ) {
      return sendJson(res, 403, { error: 'Forbidden: untrusted request origin.' }, {}, isHttps);
    }
    // =========================================================================
    // 1. HEALTH & CATALOG APIs
    // =========================================================================
    if (method === 'GET' && pathname === '/api/health') {
      const [products, orders] = await Promise.all([db.getProducts(), db.getAllOrders()]);
      return sendJson(
        res,
        200,
        {
          ok: true,
          service: 'Kongposh Heritage Storefront API',
          database: db.getDatabaseMode(),
          emailProvider: getEmailProvider(process.env).provider,
          productsCount: products.length,
          ordersCount: orders.length,
        },
        {},
        isHttps
      );
    }

    if (method === 'GET' && pathname === '/api/products') {
      const q = (reqUrl.searchParams.get('q') || '').trim().toLowerCase();
      const category = (reqUrl.searchParams.get('category') || 'all').trim().toLowerCase();
      const items = filterProducts(await db.getProducts(), { q, category });
      return sendJson(res, 200, { products: items, database: db.getDatabaseMode() }, {}, isHttps);
    }

    if (method === 'GET' && pathname.startsWith('/api/batches/')) {
      const code = decodeURIComponent(pathname.replace('/api/batches/', '')).trim().toUpperCase();
      const batch = await db.getBatch(code);
      if (!batch) {
        return sendJson(
          res,
          404,
          {
            verified: false,
            error: `Batch #${code || 'UNKNOWN'} not found in Autumn 2026 registry. Try PK-24, KP-24, or KP-SHAWL-09.`,
          },
          {},
          isHttps
        );
      }
      return sendJson(res, 200, { verified: true, batch }, {}, isHttps);
    }

    // =========================================================================
    // 2. ORDERS & TRACKING APIs
    // =========================================================================
    if (method === 'POST' && pathname === '/api/orders') {
      const rl = await db.checkRateLimit(`order:${clientIp}`, 12, 15 * 60 * 1000);
      if (!rl.allowed) {
        return sendJson(
          res,
          429,
          { error: `Too many order attempts. Please wait ${rl.retryAfterSec}s.` },
          { 'Retry-After': String(rl.retryAfterSec) },
          isHttps
        );
      }
      const authUser = await getVerifiedSessionUser(req);
      if (!authUser) {
        return sendJson(
          res,
          401,
          {
            error: 'Please Login or Sign Up with a verified account before placing an order.',
            code: 'AUTH_REQUIRED',
          },
          {},
          isHttps
        );
      }
      const body = await parseJsonBody(req);
      const products = await db.getProducts();
      const built = validateAndBuildOrder(body, products, authUser.id);
      if (built.error) {
        return sendJson(res, built.status, { error: built.error }, {}, isHttps);
      }
      if (!built.order.customer.email && authUser && authUser.email) {
        built.order.customer.email = authUser.email;
      }

      const createdOrder = await db.createOrder(built.order);
      await sendOrderConfirmationEmail(process.env, createdOrder).catch(() => {});
      return sendJson(
        res,
        201,
        {
          success: true,
          order: {
            ...createdOrder,
            timeline: buildTimeline(createdOrder.status, createdOrder.date),
          },
        },
        {},
        isHttps
      );
    }

    if (method === 'GET' && pathname === '/api/orders/track') {
      const rl = await db.checkRateLimit(`track:${clientIp}`, 30, 15 * 60 * 1000);
      if (!rl.allowed) {
        return sendJson(
          res,
          429,
          { error: `Too many tracking lookups. Please wait ${rl.retryAfterSec}s.` },
          { 'Retry-After': String(rl.retryAfterSec) },
          isHttps
        );
      }
      const orderId = (reqUrl.searchParams.get('orderId') || '').trim().toUpperCase();
      if (!orderId) {
        return sendJson(res, 400, { error: 'Order ID is required' }, {}, isHttps);
      }
      const order = await db.getOrderById(orderId);
      if (!order) {
        return sendJson(res, 404, { error: `No order found with ID "${orderId}".` }, {}, isHttps);
      }
      const authUser = await getVerifiedSessionUser(req);
      const isOwnerOrAdmin = Boolean(
        authUser &&
          (authUser.role === 'ADMIN' ||
            (order.userId && order.userId === authUser.id) ||
            (authUser.email &&
              order.customer &&
              order.customer.email &&
              authUser.email.toLowerCase() === order.customer.email.toLowerCase()))
      );
      return sendJson(
        res,
        200,
        { order: sanitizeOrderForPublicTrack(order, isOwnerOrAdmin) },
        {},
        isHttps
      );
    }

    // =========================================================================
    // 3. PATRON & ADMIN AUTHENTICATION APIs
    // =========================================================================
    if (method === 'POST' && pathname === '/api/auth/register/request-otp') {
      const rl = await db.checkRateLimit(`otp_ip:${clientIp}`, 6, 15 * 60 * 1000);
      if (!rl.allowed) {
        return sendJson(
          res,
          429,
          { error: `Too many verification requests. Please wait ${rl.retryAfterSec}s.` },
          { 'Retry-After': String(rl.retryAfterSec) },
          isHttps
        );
      }
      const { name, email, phone, password, address, city, pin } = await parseJsonBody(req);
      const cleanEmail = String(email || '').trim().toLowerCase();
      const cleanPhone = phone ? normalizePhone(phone) : '';

      if (!name || !isValidEmail(cleanEmail) || !password) {
        return sendJson(
          res,
          400,
          { error: 'Full name, a valid email address, and password are required.' },
          {},
          isHttps
        );
      }
      const pwErr = validatePasswordStrength(password, { isAdmin: false });
      if (pwErr) {
        return sendJson(res, 400, { error: pwErr }, {}, isHttps);
      }

      const existing = await db.findUserByIdentifier({ email: cleanEmail, phone: cleanPhone });
      if (existing) {
        return sendJson(
          res,
          409,
          { error: 'An account with this email or mobile already exists.' },
          {},
          isHttps
        );
      }

      const prevOtp = await db.getEmailOtp(cleanEmail);
      if (prevOtp && prevOtp.created_at) {
        const elapsedMs = Date.now() - new Date(prevOtp.created_at).getTime();
        if (elapsedMs < 30000) {
          const waitSec = Math.ceil((30000 - elapsedMs) / 1000);
          return sendJson(
            res,
            429,
            { error: `Please wait ${waitSec}s before requesting another verification code.` },
            {},
            isHttps
          );
        }
      }

      if (getEmailProvider(process.env).provider === 'none') {
        return sendJson(
          res,
          503,
          { error: 'Email service is not configured yet.' },
          {},
          isHttps
        );
      }

      const secret = process.env.SESSION_SECRET || 'kongposh_heritage_craft_secret_2026_kashmir';
      const otp = generateEmailOtp();
      const expiresAt = new Date(Date.now() + 10 * 60 * 1000).toISOString();
      const payload = {
        name: String(name).trim().slice(0, 80),
        email: cleanEmail,
        phone: cleanPhone,
        passwordHash: hashPassword(password),
        address: address ? String(address).trim().slice(0, 240) : '',
        city: city ? String(city).trim().slice(0, 80) : '',
        pin: pin ? String(pin).trim().slice(0, 10) : '',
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
        console.error('[KONGPOSH OTP EMAIL ERROR]', err);
        await db.deleteEmailOtp(cleanEmail).catch(() => {});
        return sendJson(
          res,
          502,
          { error: 'Could not send verification email right now. Please try again shortly.' },
          {},
          isHttps
        );
      }

      return sendJson(res, 200, { success: true, email: cleanEmail, expiresInSeconds: 600 }, {}, isHttps);
    }

    if (method === 'POST' && pathname === '/api/auth/register/verify-otp') {
      const rl = await db.checkRateLimit(`verify_ip:${clientIp}`, 15, 15 * 60 * 1000);
      if (!rl.allowed) {
        return sendJson(
          res,
          429,
          { error: `Too many verification attempts. Please wait ${rl.retryAfterSec}s.` },
          { 'Retry-After': String(rl.retryAfterSec) },
          isHttps
        );
      }
      const { email, code } = await parseJsonBody(req);
      const cleanEmail = String(email || '').trim().toLowerCase();
      const cleanCode = String(code || '').trim();

      if (!isValidEmail(cleanEmail) || !/^\d{6}$/.test(cleanCode)) {
        return sendJson(res, 400, { error: 'Enter your email and the 6-digit verification code.' }, {}, isHttps);
      }

      const record = await db.getEmailOtp(cleanEmail);
      if (!record) {
        return sendJson(
          res,
          400,
          { error: 'No pending verification found. Please request a new code.' },
          {},
          isHttps
        );
      }
      if (new Date(record.expires_at).getTime() < Date.now()) {
        await db.deleteEmailOtp(cleanEmail);
        return sendJson(
          res,
          400,
          { error: 'Verification code expired. Please request a new code.' },
          {},
          isHttps
        );
      }
      if ((record.attempts || 0) >= 5) {
        await db.deleteEmailOtp(cleanEmail);
        return sendJson(
          res,
          429,
          { error: 'Too many failed attempts. Please request a new verification code.' },
          {},
          isHttps
        );
      }

      const secret = process.env.SESSION_SECRET || 'kongposh_heritage_craft_secret_2026_kashmir';
      if (!verifyEmailOtpHash(cleanEmail, cleanCode, record.code_hash, secret)) {
        await db.incrementEmailOtpAttempts(cleanEmail);
        const remaining = Math.max(0, 4 - (record.attempts || 0));
        return sendJson(
          res,
          400,
          { error: `Invalid verification code. ${remaining} attempt(s) remaining.` },
          {},
          isHttps
        );
      }

      const p = record.payload || {};
      const existing = await db.findUserByIdentifier({ email: cleanEmail, phone: p.phone || '' });
      if (existing) {
        await db.deleteEmailOtp(cleanEmail);
        return sendJson(res, 409, { error: 'An account with this email or mobile already exists.' }, {}, isHttps);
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

      const token = signSession({
        userId: newUser.id,
        role: newUser.role,
        name: newUser.name,
        pwv: getPasswordFingerprint(newUser.passwordHash),
      });
      return sendJson(
        res,
        201,
        { success: true, user: sanitizeUser(newUser) },
        { 'Set-Cookie': makeSessionCookie(token, undefined, isCrossSiteHttps(req), isHttps) },
        isHttps
      );
    }

    if (method === 'POST' && pathname === '/api/auth/register') {
      return sendJson(
        res,
        400,
        { error: 'Email verification is required. Please request and verify a 6-digit OTP first.' },
        {},
        isHttps
      );
    }

    if (method === 'POST' && pathname === '/api/auth/forgot-password/request-otp') {
      const ipRl = await db.checkRateLimit(`forgot_ip:${clientIp}`, 6, 15 * 60 * 1000);
      if (!ipRl.allowed) {
        return sendJson(
          res,
          429,
          { error: `Too many reset requests. Please wait ${ipRl.retryAfterSec}s.` },
          { 'Retry-After': String(ipRl.retryAfterSec) },
          isHttps
        );
      }
      const { email } = await parseJsonBody(req);
      const cleanEmail = String(email || '').trim().toLowerCase();
      if (!isValidEmail(cleanEmail)) {
        return sendJson(res, 400, { error: 'Please enter a valid email address.' }, {}, isHttps);
      }
      const emailRl = await db.checkRateLimit(`forgot_email:${cleanEmail}`, 5, 15 * 60 * 1000);
      if (!emailRl.allowed) {
        return sendJson(
          res,
          429,
          { error: `Too many reset requests for this email. Please wait ${emailRl.retryAfterSec}s.` },
          { 'Retry-After': String(emailRl.retryAfterSec) },
          isHttps
        );
      }

      const user = await db.findUserByIdentifier({ email: cleanEmail });
      if (!user) {
        return sendJson(
          res,
          404,
          { error: 'No account found with this email address. Please Sign Up first.' },
          {},
          isHttps
        );
      }
      if (user.role === 'ADMIN') {
        return sendJson(
          res,
          403,
          { error: 'Admin passwords must be changed inside Atelier Admin.' },
          {},
          isHttps
        );
      }

      const otpKey = `reset:${cleanEmail}`;
      const prevOtp = await db.getEmailOtp(otpKey);
      if (prevOtp && prevOtp.created_at) {
        const elapsedMs = Date.now() - new Date(prevOtp.created_at).getTime();
        if (elapsedMs < 30000) {
          const waitSec = Math.ceil((30000 - elapsedMs) / 1000);
          return sendJson(
            res,
            429,
            { error: `Please wait ${waitSec}s before requesting another reset code.` },
            {},
            isHttps
          );
        }
      }

      if (getEmailProvider(process.env).provider === 'none') {
        return sendJson(res, 503, { error: 'Email service is not configured yet.' }, {}, isHttps);
      }

      const secret = process.env.SESSION_SECRET || 'kongposh_heritage_craft_secret_2026_kashmir';
      const otp = generateEmailOtp();
      const expiresAt = new Date(Date.now() + 10 * 60 * 1000).toISOString();
      await db.saveEmailOtp({
        email: otpKey,
        codeHash: hashEmailOtp(otpKey, otp, secret),
        payload: { purpose: 'pw_reset', userId: user.id, email: cleanEmail },
        expiresAt,
      });

      try {
        await sendPasswordResetOtpEmail(process.env, {
          toEmail: cleanEmail,
          toName: user.name,
          code: otp,
        });
      } catch (err) {
        console.error('[KONGPOSH RESET OTP EMAIL ERROR]', err);
        await db.deleteEmailOtp(otpKey).catch(() => {});
        return sendJson(
          res,
          502,
          { error: 'Could not send password reset email right now. Please try again shortly.' },
          {},
          isHttps
        );
      }

      return sendJson(res, 200, { success: true, email: cleanEmail, expiresInSeconds: 600 }, {}, isHttps);
    }

    if (method === 'POST' && pathname === '/api/auth/forgot-password/verify-otp') {
      const rl = await db.checkRateLimit(`forgot_verify_ip:${clientIp}`, 15, 15 * 60 * 1000);
      if (!rl.allowed) {
        return sendJson(
          res,
          429,
          { error: `Too many verification attempts. Please wait ${rl.retryAfterSec}s.` },
          { 'Retry-After': String(rl.retryAfterSec) },
          isHttps
        );
      }
      const { email, code } = await parseJsonBody(req);
      const cleanEmail = String(email || '').trim().toLowerCase();
      const cleanCode = String(code || '').trim();

      if (!isValidEmail(cleanEmail) || !/^\d{6}$/.test(cleanCode)) {
        return sendJson(
          res,
          400,
          { error: 'Enter your email and the 6-digit verification code.' },
          {},
          isHttps
        );
      }

      const otpKey = `reset:${cleanEmail}`;
      const record = await db.getEmailOtp(otpKey);
      if (!record) {
        return sendJson(
          res,
          400,
          { error: 'No active reset code found. Please request a new code.' },
          {},
          isHttps
        );
      }
      if (new Date(record.expires_at).getTime() < Date.now()) {
        await db.deleteEmailOtp(otpKey);
        return sendJson(
          res,
          400,
          { error: 'Reset code expired. Please request a new code.' },
          {},
          isHttps
        );
      }
      if ((record.attempts || 0) >= 5) {
        await db.deleteEmailOtp(otpKey);
        return sendJson(
          res,
          429,
          { error: 'Too many failed attempts. Please request a new reset code.' },
          {},
          isHttps
        );
      }

      const secret = process.env.SESSION_SECRET || 'kongposh_heritage_craft_secret_2026_kashmir';
      if (!verifyEmailOtpHash(otpKey, cleanCode, record.code_hash, secret)) {
        await db.incrementEmailOtpAttempts(otpKey);
        const remaining = Math.max(0, 4 - (record.attempts || 0));
        return sendJson(
          res,
          400,
          { error: `Invalid verification code. ${remaining} attempt(s) remaining.` },
          {},
          isHttps
        );
      }

      const user = await db.findUserByIdentifier({ email: cleanEmail });
      if (!user || user.role === 'ADMIN') {
        await db.deleteEmailOtp(otpKey);
        return sendJson(res, 404, { error: 'Account unavailable for reset.' }, {}, isHttps);
      }

      await db.deleteEmailOtp(otpKey);
      const resetToken = signSession(
        {
          purpose: 'pw_reset',
          userId: user.id,
          email: cleanEmail,
          pwv: getPasswordFingerprint(user.passwordHash),
        },
        10 * 60 * 1000
      );
      return sendJson(res, 200, { success: true, email: cleanEmail, resetToken }, {}, isHttps);
    }

    if (method === 'POST' && pathname === '/api/auth/forgot-password/reset') {
      const rl = await db.checkRateLimit(`forgot_reset_ip:${clientIp}`, 10, 15 * 60 * 1000);
      if (!rl.allowed) {
        return sendJson(
          res,
          429,
          { error: `Too many password reset attempts. Please wait ${rl.retryAfterSec}s.` },
          { 'Retry-After': String(rl.retryAfterSec) },
          isHttps
        );
      }
      const { resetToken, newPassword, confirmPassword } = await parseJsonBody(req);
      const tokenData = verifySession(resetToken);
      if (!tokenData || tokenData.purpose !== 'pw_reset' || !tokenData.userId || !tokenData.pwv) {
        return sendJson(
          res,
          401,
          { error: 'Reset session expired or invalid. Please verify a fresh code.' },
          {},
          isHttps
        );
      }
      if (String(newPassword || '') !== String(confirmPassword || '')) {
        return sendJson(
          res,
          400,
          { error: 'New password and confirm password do not match.' },
          {},
          isHttps
        );
      }
      const pwErr = validatePasswordStrength(newPassword, { isAdmin: false });
      if (pwErr) {
        return sendJson(res, 400, { error: pwErr }, {}, isHttps);
      }

      const user = await db.getUserById(tokenData.userId);
      if (!user || user.role === 'ADMIN' || getPasswordFingerprint(user.passwordHash) !== tokenData.pwv) {
        return sendJson(
          res,
          401,
          { error: 'Reset link already used or expired. Please request a new code.' },
          {},
          isHttps
        );
      }

      const updated = await db.updateUserPassword(user.id, hashPassword(newPassword));
      if (!updated) {
        return sendJson(res, 500, { error: 'Could not update password.' }, {}, isHttps);
      }
      await db.resetRateLimit(`login:${clientIp}:${(user.email || '').toLowerCase()}`);

      return sendJson(
        res,
        200,
        {
          success: true,
          email: updated.email,
          message: 'Password updated successfully! Please Login with your new password.',
        },
        {},
        isHttps
      );
    }

    if (method === 'POST' && pathname === '/api/auth/login') {
      const { identifier, password } = await parseJsonBody(req);
      if (!identifier || !password) {
        return sendJson(res, 400, { error: 'Email/phone and password are required.' }, {}, isHttps);
      }

      const clean = String(identifier).trim();
      const idRl = await db.checkRateLimit(`login:${clientIp}:${clean.toLowerCase()}`, 8, 15 * 60 * 1000);
      const ipRl = await db.checkRateLimit(`login_ip:${clientIp}`, 25, 15 * 60 * 1000);
      if (!idRl.allowed || !ipRl.allowed) {
        const waitSec = Math.max(idRl.retryAfterSec || 0, ipRl.retryAfterSec || 0, 60);
        return sendJson(
          res,
          429,
          { error: `Too many login attempts. Please wait ${waitSec}s and try again.` },
          { 'Retry-After': String(waitSec) },
          isHttps
        );
      }

      const cleanEmail = clean.includes('@') ? clean.toLowerCase() : '';
      const cleanPhone = !clean.includes('@') ? normalizePhone(clean) : '';

      const user = await db.findUserByIdentifier({
        email: cleanEmail,
        phone: cleanPhone,
        raw: clean,
      });

      if (!user || !verifyPassword(password, user.passwordHash)) {
        return sendJson(res, 401, { error: 'Invalid credentials. Please try again.' }, {}, isHttps);
      }
      await db.resetRateLimit(`login:${clientIp}:${clean.toLowerCase()}`);

      const token = signSession({
        userId: user.id,
        role: user.role,
        name: user.name,
        pwv: getPasswordFingerprint(user.passwordHash),
      });
      return sendJson(
        res,
        200,
        { success: true, user: sanitizeUser(user) },
        { 'Set-Cookie': makeSessionCookie(token, undefined, isCrossSiteHttps(req), isHttps) },
        isHttps
      );
    }

    if (method === 'POST' && pathname === '/api/auth/logout') {
      return sendJson(
        res,
        200,
        { success: true },
        { 'Set-Cookie': clearSessionCookie(isCrossSiteHttps(req), isHttps) },
        isHttps
      );
    }

    if (method === 'GET' && pathname === '/api/auth/me') {
      const user = await getVerifiedSessionUser(req);
      if (!user) {
        return sendJson(res, 200, { authenticated: false, user: null, orders: [] }, {}, isHttps);
      }

      const userOrders = await db.getUserOrders(user);
      return sendJson(
        res,
        200,
        {
          authenticated: true,
          user: sanitizeUser(user),
          orders: userOrders,
        },
        {},
        isHttps
      );
    }

    // =========================================================================
    // 4. ADMIN ORDER & INVENTORY MANAGEMENT APIs
    // =========================================================================
    if (pathname.startsWith('/api/admin/')) {
      const authUser = await getVerifiedSessionUser(req);
      if (!authUser || authUser.role !== 'ADMIN') {
        return sendJson(res, 403, { error: 'Forbidden. Admin login required.' }, {}, isHttps);
      }

      if (method === 'GET' && pathname === '/api/admin/overview') {
        const [orders, products] = await Promise.all([db.getAllOrders(), db.getProducts()]);
        const totalRevenue = orders
          .filter((o) => o.status !== 'Cancelled')
          .reduce((sum, o) => sum + o.total, 0);
        const pendingCod = orders.filter(
          (o) => o.status !== 'Delivered' && o.status !== 'Cancelled'
        ).length;

        return sendJson(
          res,
          200,
          {
            metrics: {
              totalOrders: orders.length,
              totalRevenue,
              pendingCod,
              totalProducts: products.length,
            },
            orders,
            products,
          },
          {},
          isHttps
        );
      }

      if (method === 'PATCH' && pathname.match(/^\/api\/admin\/orders\/[^/]+\/status$/)) {
        const orderId = decodeURIComponent(pathname.split('/')[4]);
        const { status } = await parseJsonBody(req);
        if (!ORDER_STATUSES.includes(status)) {
          return sendJson(res, 400, { error: 'Invalid status value.' }, {}, isHttps);
        }

        const order = await db.updateOrderStatus(orderId, status);
        if (!order) return sendJson(res, 404, { error: 'Order not found.' }, {}, isHttps);
        return sendJson(res, 200, { success: true, order }, {}, isHttps);
      }

      if (method === 'PATCH' && pathname.match(/^\/api\/admin\/products\/[^/]+\/stock$/)) {
        const productId = decodeURIComponent(pathname.split('/')[4]);
        const { stock } = await parseJsonBody(req);
        const parsedStock = parseInt(stock, 10);
        if (Number.isNaN(parsedStock) || parsedStock < 0) {
          return sendJson(res, 400, { error: 'Stock must be a non-negative integer.' }, {}, isHttps);
        }

        const product = await db.updateProductStock(productId, parsedStock);
        if (!product) return sendJson(res, 404, { error: 'Product not found.' }, {}, isHttps);
        return sendJson(res, 200, { success: true, product }, {}, isHttps);
      }

      if (method === 'POST' && pathname === '/api/admin/change-password') {
        const { currentPassword, newPassword } = await parseJsonBody(req);
        if (!currentPassword || !verifyPassword(currentPassword, authUser.passwordHash)) {
          return sendJson(res, 401, { error: 'Current password is incorrect.' }, {}, isHttps);
        }
        const pwErr = validatePasswordStrength(newPassword, { isAdmin: true });
        if (pwErr) {
          return sendJson(res, 400, { error: pwErr }, {}, isHttps);
        }
        const updated = await db.updateUserPassword(authUser.id, hashPassword(newPassword));
        if (!updated) {
          return sendJson(res, 500, { error: 'Failed to update password.' }, {}, isHttps);
        }
        const freshToken = signSession({
          userId: updated.id,
          role: updated.role,
          name: updated.name,
          pwv: getPasswordFingerprint(updated.passwordHash),
        });
        return sendJson(
          res,
          200,
          { success: true, message: 'Admin password updated and prior sessions revoked.' },
          { 'Set-Cookie': makeSessionCookie(freshToken, undefined, isCrossSiteHttps(req), isHttps) },
          isHttps
        );
      }
    }

    // =========================================================================
    // 5. STATIC FRONTEND ROUTES (Strict Allowlist — Never Expose .env/src/data)
    // =========================================================================
    if (method === 'GET') {
      if (pathname === '/' || pathname === '/index.html' || pathname === '/kongposh_storefront.html') {
        return sendFile(res, path.join(ROOT_DIR, 'kongposh_storefront.html'), isHttps);
      }
      if (pathname === '/admin' || pathname === '/admin.html') {
        return sendFile(res, path.join(ROOT_DIR, 'admin.html'), isHttps);
      }
      if (pathname.startsWith('/assets/')) {
        const relAsset = pathname.slice('/assets/'.length);
        const candidate = path.resolve(ASSETS_DIR, relAsset);
        const ext = path.extname(candidate).toLowerCase();
        if (
          candidate.startsWith(ASSETS_DIR + path.sep) &&
          SAFE_ASSET_EXTS.has(ext) &&
          fs.existsSync(candidate) &&
          fs.statSync(candidate).isFile()
        ) {
          return sendFile(res, candidate, isHttps);
        }
      }
    }

    return sendJson(res, 404, { error: 'Endpoint not found' }, {}, isHttps);
  } catch (err) {
    console.error('[KONGPOSH SERVER ERROR]', err);
    const statusCode = err && err.statusCode ? err.statusCode : 500;
    const message = statusCode < 500 ? err.message : 'Internal server error';
    return sendJson(res, statusCode, { error: message }, {}, isHttps);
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
