const fs = require('fs');
const path = require('path');
const { loadEnv } = require('./env');
const { hashPassword } = require('./auth');
const { DEFAULT_PRODUCTS, DEFAULT_BATCHES } = require('./shared');

loadEnv();

const DATA_DIR = path.join(__dirname, '..', 'data');
const DB_FILE = path.join(DATA_DIR, 'db.json');

let PgPool = null;
try {
  ({ Pool: PgPool } = require('pg'));
} catch {
  PgPool = null;
}

let pgPool = null;
let activeMode = 'local';

function getPostgresConfig() {
  const url = (
    process.env.DATABASE_URL ||
    process.env.POSTGRES_URL ||
    process.env.SUPABASE_DB_URL ||
    ''
  ).trim();
  return {
    enabled: Boolean(url && (url.startsWith('postgres://') || url.startsWith('postgresql://'))),
    url,
  };
}

function getSupabaseConfig() {
  const url = (process.env.SUPABASE_URL || process.env.NEXT_PUBLIC_SUPABASE_URL || '')
    .trim()
    .replace(/\/$/, '');
  const key = (process.env.SUPABASE_SERVICE_ROLE_KEY || process.env.SUPABASE_SECRET_KEY || '').trim();
  return {
    enabled: Boolean(url && key && url.startsWith('http')),
    url,
    key,
  };
}

function getDefaultData() {
  return {
    products: DEFAULT_PRODUCTS.map((p) => ({ ...p, variants: p.variants.map((v) => ({ ...v })) })),
    batches: DEFAULT_BATCHES.map((b) => ({ ...b })),
    users: [
      {
        id: 'usr_admin_1',
        name: 'Kongposh Atelier Admin',
        email: 'admin@kongposh.in',
        phone: '+919906000001',
        passwordHash: hashPassword('kongposh2026!'),
        role: 'ADMIN',
        address: 'Residency Road, Lal Chowk',
        city: 'Srinagar',
        pin: '190001',
        emailVerified: true,
        createdAt: new Date().toISOString(),
      },
    ],
    orders: [],
    emailOtps: [],
    rateLimits: {},
  };
}

// ============================================================================
// LOCAL JSON FALLBACK HELPERS (when SUPABASE_URL is empty)
// ============================================================================
function readLocalDb() {
  if (!fs.existsSync(DATA_DIR)) fs.mkdirSync(DATA_DIR, { recursive: true });
  if (!fs.existsSync(DB_FILE)) {
    const initial = getDefaultData();
    fs.writeFileSync(DB_FILE, JSON.stringify(initial, null, 2), 'utf8');
    return initial;
  }
  return JSON.parse(fs.readFileSync(DB_FILE, 'utf8'));
}

function writeLocalDb(data) {
  if (!fs.existsSync(DATA_DIR)) fs.mkdirSync(DATA_DIR, { recursive: true });
  const tmpFile = `${DB_FILE}.tmp`;
  fs.writeFileSync(tmpFile, JSON.stringify(data, null, 2), 'utf8');
  fs.renameSync(tmpFile, DB_FILE);
}

// ============================================================================
// SUPABASE REST CLIENT & ROW MAPPERS
// ============================================================================
async function sbRequest(restPath, options = {}) {
  const cfg = getSupabaseConfig();
  const headers = {
    apikey: cfg.key,
    'Content-Type': 'application/json',
    ...(options.headers || {}),
  };
  // Legacy JWT service_role keys require Authorization: Bearer <jwt>; modern sb_secret_/sb_publishable_ keys must only use apikey.
  if (cfg.key.startsWith('eyJ') && !headers.Authorization) {
    headers.Authorization = `Bearer ${cfg.key}`;
  }

  const res = await fetch(`${cfg.url}/rest/v1/${restPath}`, {
    ...options,
    headers,
  });

  const text = await res.text();
  let json = null;
  try {
    json = text ? JSON.parse(text) : null;
  } catch {
    json = text;
  }

  if (!res.ok) {
    const msg = (json && (json.message || json.hint || json.details)) || `Supabase HTTP ${res.status}`;
    throw new Error(msg);
  }
  return json;
}

function mapProductFromRow(r) {
  return {
    id: r.id,
    category: r.category,
    categoryLabel: r.category_label,
    badge: r.badge,
    title: r.title,
    subtitle: r.subtitle,
    origin: r.origin,
    description: r.description,
    image: r.image,
    gstRate: r.gst_rate,
    stock: r.stock,
    variants: r.variants || [],
    defaultVariant: r.default_variant,
  };
}

function mapBatchFromRow(r) {
  return {
    code: r.code,
    product: r.product,
    origin: r.origin,
    harvest: r.harvest,
    labReport: r.lab_report,
    verified: r.verified,
  };
}

function mapUserFromRow(r) {
  return {
    id: r.id,
    name: r.name,
    email: r.email || '',
    phone: r.phone || '',
    passwordHash: r.password_hash,
    role: r.role,
    address: r.address || '',
    city: r.city || '',
    pin: r.pin || '',
    createdAt: r.created_at,
  };
}

function mapOrderFromRow(r) {
  return {
    orderId: r.order_id,
    userId: r.user_id,
    date: r.date_label,
    createdAt: r.created_at,
    customer: r.customer,
    paymentMethod: r.payment_method,
    items: r.items || [],
    subtotal: r.subtotal,
    shipping: r.shipping,
    gstIncluded: r.gst_included,
    total: r.total,
    status: r.status,
  };
}

/**
 * Ensure PostgreSQL schema, seed catalog, and default admin user exist on boot.
 */
async function initPostgres() {
  const pgCfg = getPostgresConfig();
  if (!pgCfg.enabled) return false;

  if (!PgPool) {
    console.warn(
      '[KONGPOSH POSTGRES NOTICE] DATABASE_URL is set, but "pg" package is not installed. Run "npm install pg" in c:\\Users\\moomin manzoor\\Desktop\\kart and restart.'
    );
    return false;
  }

  const isLocalHost =
    pgCfg.url.includes('localhost') ||
    pgCfg.url.includes('127.0.0.1') ||
    pgCfg.url.includes('sslmode=disable');

  // Remove sslmode query param when passing explicit ssl options so node-postgres accepts Supabase certs cleanly
  const cleanUrl = pgCfg.url.replace(/([?&])sslmode=[^&]*(&?)/i, (m, p1, p2) => (p2 ? p1 : ''));

  const pool = new PgPool({
    connectionString: cleanUrl,
    ssl: isLocalHost ? false : { rejectUnauthorized: false },
    max: 10,
    idleTimeoutMillis: 30000,
    connectionTimeoutMillis: 8000,
  });

  try {
    await pool.query('SELECT 1');

    const schemaPath = path.join(__dirname, '..', 'supabase', 'schema.sql');
    if (fs.existsSync(schemaPath)) {
      const schemaSql = fs.readFileSync(schemaPath, 'utf8');
      await pool.query(schemaSql);
    }

    const defaults = getDefaultData();
    const adm = defaults.users[0];
    await pool.query(
      `INSERT INTO public.kongposh_users
        (id, name, email, phone, password_hash, role, address, city, pin)
       VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9)
       ON CONFLICT (id) DO NOTHING`,
      [adm.id, adm.name, adm.email, adm.phone, adm.passwordHash, adm.role, adm.address, adm.city, adm.pin]
    );

    pgPool = pool;
    return true;
  } catch (err) {
    await pool.end().catch(() => {});
    console.warn(`[KONGPOSH POSTGRES ERROR] Could not connect via DATABASE_URL: ${err.message}`);
    if (['ENOTFOUND', 'ENETUNREACH', 'ETIMEDOUT', 'EHOSTUNREACH'].includes(err.code)) {
      console.warn(
        '[KONGPOSH TIP] Direct Supabase Postgres (db.*.supabase.co) requires IPv6. If your network is IPv4-only, click Connect -> Session pooler in Supabase and paste that aws-0-*.pooler.supabase.com:5432 URI into DATABASE_URL in .env.'
      );
    }
    return false;
  }
}

/**
 * Initialize active database backend (Direct Postgres -> Supabase REST -> Local JSON).
 */
async function initDatabase() {
  if (await initPostgres()) {
    activeMode = 'postgres';
    return { mode: 'postgres' };
  }

  const cfg = getSupabaseConfig();
  if (!cfg.enabled) {
    readLocalDb();
    activeMode = 'local';
    return { mode: 'local' };
  }

  // Ensure default admin exists in kongposh_users
  try {
    const existingAdmin = await sbRequest(
      `kongposh_users?email=eq.${encodeURIComponent('admin@kongposh.in')}&select=id`
    );
    if (!existingAdmin || existingAdmin.length === 0) {
      const defaults = getDefaultData();
      const adm = defaults.users[0];
      await sbRequest('kongposh_users', {
        method: 'POST',
        headers: { Prefer: 'return=minimal' },
        body: JSON.stringify({
          id: adm.id,
          name: adm.name,
          email: adm.email,
          phone: adm.phone,
          password_hash: adm.passwordHash,
          role: adm.role,
          address: adm.address,
          city: adm.city,
          pin: adm.pin,
        }),
      });
    }
  } catch (err) {
    console.warn('[KONGPOSH SUPABASE NOTICE] Could not auto-seed admin user (make sure supabase/schema.sql has been executed in Supabase SQL Editor):', err.message);
  }

  activeMode = 'supabase';
  return { mode: 'supabase' };
}

function getDatabaseMode() {
  return activeMode;
}

// ============================================================================
// UNIFIED ASYNC DATA ACCESS LAYER (Postgres, Supabase REST, or Local Fallback)
// ============================================================================
async function getProducts() {
  if (activeMode === 'postgres' && pgPool) {
    const { rows } = await pgPool.query(
      'SELECT * FROM public.kongposh_products ORDER BY created_at ASC'
    );
    return rows.map(mapProductFromRow);
  }
  if (activeMode !== 'supabase') {
    return readLocalDb().products;
  }
  const rows = await sbRequest('kongposh_products?select=*&order=created_at.asc');
  return rows.map(mapProductFromRow);
}

async function getProductById(id) {
  if (activeMode === 'postgres' && pgPool) {
    const { rows } = await pgPool.query(
      'SELECT * FROM public.kongposh_products WHERE id = $1 LIMIT 1',
      [id]
    );
    return rows[0] ? mapProductFromRow(rows[0]) : null;
  }
  if (activeMode !== 'supabase') {
    return readLocalDb().products.find((p) => p.id === id) || null;
  }
  const rows = await sbRequest(`kongposh_products?id=eq.${encodeURIComponent(id)}&select=*`);
  return rows[0] ? mapProductFromRow(rows[0]) : null;
}

async function updateProductStock(productId, stock) {
  if (activeMode === 'postgres' && pgPool) {
    const { rows } = await pgPool.query(
      'UPDATE public.kongposh_products SET stock = $2 WHERE id = $1 RETURNING *',
      [productId, stock]
    );
    return rows[0] ? mapProductFromRow(rows[0]) : null;
  }
  if (activeMode !== 'supabase') {
    const db = readLocalDb();
    const prod = db.products.find((p) => p.id === productId);
    if (!prod) return null;
    prod.stock = stock;
    writeLocalDb(db);
    return prod;
  }
  const rows = await sbRequest(`kongposh_products?id=eq.${encodeURIComponent(productId)}`, {
    method: 'PATCH',
    headers: { Prefer: 'return=representation' },
    body: JSON.stringify({ stock }),
  });
  return rows[0] ? mapProductFromRow(rows[0]) : null;
}

async function getBatch(code) {
  const cleanCode = String(code || '').trim().toUpperCase();
  if (activeMode === 'postgres' && pgPool) {
    const { rows } = await pgPool.query(
      'SELECT * FROM public.kongposh_batches WHERE UPPER(code) = $1 LIMIT 1',
      [cleanCode]
    );
    return rows[0] ? mapBatchFromRow(rows[0]) : null;
  }
  if (activeMode !== 'supabase') {
    return readLocalDb().batches.find((b) => b.code.toUpperCase() === cleanCode) || null;
  }
  const rows = await sbRequest(`kongposh_batches?code=eq.${encodeURIComponent(cleanCode)}&select=*`);
  return rows[0] ? mapBatchFromRow(rows[0]) : null;
}

async function findUserByIdentifier({ email, phone, raw }) {
  if (activeMode === 'postgres' && pgPool) {
    const clauses = [];
    const params = [];
    if (email) {
      params.push(String(email).trim().toLowerCase());
      clauses.push(`LOWER(email) = $${params.length}`);
    }
    if (phone) {
      params.push(phone);
      clauses.push(`phone = $${params.length}`);
    }
    if (raw && raw !== phone) {
      params.push(raw);
      clauses.push(`phone = $${params.length}`);
    }
    if (clauses.length === 0) return null;
    const { rows } = await pgPool.query(
      `SELECT * FROM public.kongposh_users WHERE ${clauses.join(' OR ')} LIMIT 1`,
      params
    );
    return rows[0] ? mapUserFromRow(rows[0]) : null;
  }
  if (activeMode !== 'supabase') {
    const db = readLocalDb();
    return (
      db.users.find(
        (u) =>
          (email && u.email === email) ||
          (phone && u.phone === phone) ||
          (raw && u.phone === raw)
      ) || null
    );
  }
  const clauses = [];
  if (email) clauses.push(`email.eq.${encodeURIComponent(email)}`);
  if (phone) clauses.push(`phone.eq.${encodeURIComponent(phone)}`);
  if (raw && raw !== phone) clauses.push(`phone.eq.${encodeURIComponent(raw)}`);
  if (clauses.length === 0) return null;

  const rows = await sbRequest(`kongposh_users?or=(${clauses.join(',')})&select=*&limit=1`);
  return rows[0] ? mapUserFromRow(rows[0]) : null;
}

async function getUserById(userId) {
  if (activeMode === 'postgres' && pgPool) {
    const { rows } = await pgPool.query(
      'SELECT * FROM public.kongposh_users WHERE id = $1 LIMIT 1',
      [userId]
    );
    return rows[0] ? mapUserFromRow(rows[0]) : null;
  }
  if (activeMode !== 'supabase') {
    return readLocalDb().users.find((u) => u.id === userId) || null;
  }
  const rows = await sbRequest(`kongposh_users?id=eq.${encodeURIComponent(userId)}&select=*&limit=1`);
  return rows[0] ? mapUserFromRow(rows[0]) : null;
}

async function createUser(user) {
  if (activeMode === 'postgres' && pgPool) {
    const { rows } = await pgPool.query(
      `INSERT INTO public.kongposh_users
        (id, name, email, phone, password_hash, role, address, city, pin, email_verified)
       VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9, $10)
       RETURNING *`,
      [
        user.id,
        user.name,
        user.email || null,
        user.phone || null,
        user.passwordHash,
        user.role || 'USER',
        user.address || '',
        user.city || '',
        user.pin || '',
        Boolean(user.emailVerified),
      ]
    );
    return mapUserFromRow(rows[0]);
  }
  if (activeMode !== 'supabase') {
    const db = readLocalDb();
    db.users.push(user);
    writeLocalDb(db);
    return user;
  }
  const rows = await sbRequest('kongposh_users', {
    method: 'POST',
    headers: { Prefer: 'return=representation' },
    body: JSON.stringify({
      id: user.id,
      name: user.name,
      email: user.email || null,
      phone: user.phone || null,
      password_hash: user.passwordHash,
      role: user.role || 'USER',
      address: user.address || '',
      city: user.city || '',
      pin: user.pin || '',
      email_verified: Boolean(user.emailVerified),
    }),
  });
  return mapUserFromRow(rows[0]);
}

async function updateUserPassword(userId, passwordHash) {
  if (activeMode === 'postgres' && pgPool) {
    const { rows } = await pgPool.query(
      'UPDATE public.kongposh_users SET password_hash = $2 WHERE id = $1 RETURNING *',
      [userId, passwordHash]
    );
    return rows[0] ? mapUserFromRow(rows[0]) : null;
  }
  if (activeMode !== 'supabase') {
    const db = readLocalDb();
    const user = (db.users || []).find((u) => u.id === userId);
    if (!user) return null;
    user.passwordHash = passwordHash;
    writeLocalDb(db);
    return user;
  }
  const rows = await sbRequest(`kongposh_users?id=eq.${encodeURIComponent(userId)}`, {
    method: 'PATCH',
    headers: { Prefer: 'return=representation' },
    body: JSON.stringify({ password_hash: passwordHash }),
  });
  return rows[0] ? mapUserFromRow(rows[0]) : null;
}

async function checkRateLimit(key, maxAttempts, windowMs) {
  const cleanKey = String(key || '').slice(0, 180);
  const nextReset = new Date(Date.now() + windowMs).toISOString();
  try {
    if (activeMode === 'postgres' && pgPool) {
      const { rows } = await pgPool.query(
        `INSERT INTO public.kongposh_rate_limits (key, count, reset_at)
         VALUES ($1, 1, $2)
         ON CONFLICT (key) DO UPDATE SET
           count = CASE WHEN public.kongposh_rate_limits.reset_at <= NOW() THEN 1 ELSE public.kongposh_rate_limits.count + 1 END,
           reset_at = CASE WHEN public.kongposh_rate_limits.reset_at <= NOW() THEN EXCLUDED.reset_at ELSE public.kongposh_rate_limits.reset_at END
         RETURNING count, reset_at`,
        [cleanKey, nextReset]
      );
      const rec = rows[0];
      const count = rec ? rec.count : 1;
      const resetAtMs = rec ? new Date(rec.reset_at).getTime() : Date.now() + windowMs;
      if (count > maxAttempts) {
        return { allowed: false, retryAfterSec: Math.max(1, Math.ceil((resetAtMs - Date.now()) / 1000)) };
      }
      return { allowed: true, remaining: Math.max(0, maxAttempts - count) };
    }
    if (activeMode !== 'supabase') {
      const db = readLocalDb();
      db.rateLimits = db.rateLimits || {};
      const now = Date.now();
      const existing = db.rateLimits[cleanKey];
      if (!existing || existing.resetAt <= now) {
        db.rateLimits[cleanKey] = { count: 1, resetAt: now + windowMs };
      } else {
        existing.count += 1;
      }
      // Periodically prune expired entries
      for (const k of Object.keys(db.rateLimits)) {
        if (db.rateLimits[k].resetAt <= now) delete db.rateLimits[k];
      }
      writeLocalDb(db);
      const current = db.rateLimits[cleanKey];
      if (current.count > maxAttempts) {
        return { allowed: false, retryAfterSec: Math.max(1, Math.ceil((current.resetAt - now) / 1000)) };
      }
      return { allowed: true, remaining: Math.max(0, maxAttempts - current.count) };
    }
    const rows = await sbRequest(
      `kongposh_rate_limits?key=eq.${encodeURIComponent(cleanKey)}&select=*&limit=1`
    );
    const existing = rows[0];
    const now = Date.now();
    if (!existing || new Date(existing.reset_at).getTime() <= now) {
      await sbRequest('kongposh_rate_limits', {
        method: 'POST',
        headers: { Prefer: 'resolution=merge-duplicates,return=minimal' },
        body: JSON.stringify({ key: cleanKey, count: 1, reset_at: nextReset }),
      });
      return { allowed: true, remaining: Math.max(0, maxAttempts - 1) };
    }
    const nextCount = (existing.count || 0) + 1;
    await sbRequest(`kongposh_rate_limits?key=eq.${encodeURIComponent(cleanKey)}`, {
      method: 'PATCH',
      body: JSON.stringify({ count: nextCount }),
    });
    const resetAtMs = new Date(existing.reset_at).getTime();
    if (nextCount > maxAttempts) {
      return { allowed: false, retryAfterSec: Math.max(1, Math.ceil((resetAtMs - now) / 1000)) };
    }
    return { allowed: true, remaining: Math.max(0, maxAttempts - nextCount) };
  } catch (err) {
    console.warn('[KONGPOSH RATE LIMIT WARN]', err.message);
    return { allowed: true, remaining: maxAttempts };
  }
}

async function resetRateLimit(key) {
  const cleanKey = String(key || '').slice(0, 180);
  try {
    if (activeMode === 'postgres' && pgPool) {
      await pgPool.query('DELETE FROM public.kongposh_rate_limits WHERE key = $1', [cleanKey]);
      return;
    }
    if (activeMode !== 'supabase') {
      const db = readLocalDb();
      if (db.rateLimits && db.rateLimits[cleanKey]) {
        delete db.rateLimits[cleanKey];
        writeLocalDb(db);
      }
      return;
    }
    await sbRequest(`kongposh_rate_limits?key=eq.${encodeURIComponent(cleanKey)}`, {
      method: 'DELETE',
    });
  } catch {}
}

async function saveEmailOtp({ email, codeHash, payload, expiresAt }) {
  const cleanEmail = String(email || '').trim().toLowerCase();
  if (activeMode === 'postgres' && pgPool) {
    const { rows } = await pgPool.query(
      `INSERT INTO public.kongposh_email_otps (email, code_hash, payload, attempts, expires_at, created_at)
       VALUES ($1, $2, $3::jsonb, 0, $4, NOW())
       ON CONFLICT (email) DO UPDATE SET
         code_hash = EXCLUDED.code_hash,
         payload = EXCLUDED.payload,
         attempts = 0,
         expires_at = EXCLUDED.expires_at,
         created_at = NOW()
       RETURNING *`,
      [cleanEmail, codeHash, JSON.stringify(payload), expiresAt]
    );
    return rows[0];
  }
  if (activeMode !== 'supabase') {
    const db = readLocalDb();
    db.emailOtps = (db.emailOtps || []).filter((o) => o.email !== cleanEmail);
    const rec = {
      email: cleanEmail,
      code_hash: codeHash,
      payload,
      attempts: 0,
      expires_at: expiresAt,
      created_at: new Date().toISOString(),
    };
    db.emailOtps.push(rec);
    writeLocalDb(db);
    return rec;
  }
  const rows = await sbRequest('kongposh_email_otps', {
    method: 'POST',
    headers: { Prefer: 'resolution=merge-duplicates,return=representation' },
    body: JSON.stringify({
      email: cleanEmail,
      code_hash: codeHash,
      payload,
      attempts: 0,
      expires_at: expiresAt,
      created_at: new Date().toISOString(),
    }),
  });
  return rows[0];
}

async function getEmailOtp(email) {
  const cleanEmail = String(email || '').trim().toLowerCase();
  if (activeMode === 'postgres' && pgPool) {
    const { rows } = await pgPool.query(
      'SELECT * FROM public.kongposh_email_otps WHERE email = $1 LIMIT 1',
      [cleanEmail]
    );
    return rows[0] || null;
  }
  if (activeMode !== 'supabase') {
    const db = readLocalDb();
    return (db.emailOtps || []).find((o) => o.email === cleanEmail) || null;
  }
  const rows = await sbRequest(
    `kongposh_email_otps?email=eq.${encodeURIComponent(cleanEmail)}&select=*&limit=1`
  );
  return rows[0] || null;
}

async function incrementEmailOtpAttempts(email) {
  const cleanEmail = String(email || '').trim().toLowerCase();
  if (activeMode === 'postgres' && pgPool) {
    await pgPool.query(
      'UPDATE public.kongposh_email_otps SET attempts = attempts + 1 WHERE email = $1',
      [cleanEmail]
    );
    return;
  }
  if (activeMode !== 'supabase') {
    const db = readLocalDb();
    const rec = (db.emailOtps || []).find((o) => o.email === cleanEmail);
    if (rec) {
      rec.attempts = (rec.attempts || 0) + 1;
      writeLocalDb(db);
    }
    return;
  }
  const rec = await getEmailOtp(cleanEmail);
  if (rec) {
    await sbRequest(`kongposh_email_otps?email=eq.${encodeURIComponent(cleanEmail)}`, {
      method: 'PATCH',
      body: JSON.stringify({ attempts: (rec.attempts || 0) + 1 }),
    });
  }
}

async function deleteEmailOtp(email) {
  const cleanEmail = String(email || '').trim().toLowerCase();
  if (activeMode === 'postgres' && pgPool) {
    await pgPool.query('DELETE FROM public.kongposh_email_otps WHERE email = $1', [cleanEmail]);
    return;
  }
  if (activeMode !== 'supabase') {
    const db = readLocalDb();
    db.emailOtps = (db.emailOtps || []).filter((o) => o.email !== cleanEmail);
    writeLocalDb(db);
    return;
  }
  await sbRequest(`kongposh_email_otps?email=eq.${encodeURIComponent(cleanEmail)}`, {
    method: 'DELETE',
  });
}

async function createOrder(order) {
  if (activeMode === 'postgres' && pgPool) {
    const client = await pgPool.connect();
    try {
      await client.query('BEGIN');
      const { rows } = await client.query(
        `INSERT INTO public.kongposh_orders
          (order_id, user_id, date_label, customer, payment_method, items, subtotal, shipping, gst_included, total, status)
         VALUES ($1, $2, $3, $4::jsonb, $5, $6::jsonb, $7, $8, $9, $10, $11)
         RETURNING *`,
        [
          order.orderId,
          order.userId || null,
          order.date,
          JSON.stringify(order.customer),
          order.paymentMethod,
          JSON.stringify(order.items),
          order.subtotal,
          order.shipping || 0,
          order.gstIncluded || 0,
          order.total,
          order.status || 'Confirmed',
        ]
      );
      for (const item of order.items) {
        await client.query(
          'UPDATE public.kongposh_products SET stock = GREATEST(0, stock - $2) WHERE id = $1',
          [item.productId, item.qty]
        );
      }
      await client.query('COMMIT');
      return mapOrderFromRow(rows[0]);
    } catch (err) {
      await client.query('ROLLBACK');
      throw err;
    } finally {
      client.release();
    }
  }
  if (activeMode !== 'supabase') {
    const db = readLocalDb();
    // Decrement stock
    for (const item of order.items) {
      const p = db.products.find((prod) => prod.id === item.productId);
      if (p) p.stock = Math.max(0, p.stock - item.qty);
    }
    db.orders.unshift(order);
    writeLocalDb(db);
    return order;
  }

  // Insert order into Supabase
  const rows = await sbRequest('kongposh_orders', {
    method: 'POST',
    headers: { Prefer: 'return=representation' },
    body: JSON.stringify({
      order_id: order.orderId,
      user_id: order.userId || null,
      date_label: order.date,
      customer: order.customer,
      payment_method: order.paymentMethod,
      items: order.items,
      subtotal: order.subtotal,
      shipping: order.shipping || 0,
      gst_included: order.gstIncluded || 0,
      total: order.total,
      status: order.status || 'Confirmed',
    }),
  });

  // Decrement stock in Supabase
  for (const item of order.items) {
    const prod = await getProductById(item.productId);
    if (prod) {
      await updateProductStock(prod.id, Math.max(0, prod.stock - item.qty));
    }
  }

  return mapOrderFromRow(rows[0]);
}

async function getOrderById(orderId) {
  const cleanId = String(orderId || '').trim().toUpperCase();
  if (activeMode === 'postgres' && pgPool) {
    const { rows } = await pgPool.query(
      'SELECT * FROM public.kongposh_orders WHERE UPPER(order_id) = $1 LIMIT 1',
      [cleanId]
    );
    return rows[0] ? mapOrderFromRow(rows[0]) : null;
  }
  if (activeMode !== 'supabase') {
    return readLocalDb().orders.find((o) => o.orderId.toUpperCase() === cleanId) || null;
  }
  const rows = await sbRequest(
    `kongposh_orders?order_id=ilike.${encodeURIComponent(cleanId)}&select=*&limit=1`
  );
  return rows[0] ? mapOrderFromRow(rows[0]) : null;
}

async function getUserOrders(user) {
  if (activeMode === 'postgres' && pgPool) {
    const { rows } = await pgPool.query(
      `SELECT * FROM public.kongposh_orders
       WHERE user_id = $1 OR ($2 <> '' AND customer->>'phone' = $2)
       ORDER BY created_at DESC`,
      [user.id, user.phone || '']
    );
    return rows.map(mapOrderFromRow);
  }
  if (activeMode !== 'supabase') {
    return readLocalDb().orders.filter(
      (o) => o.userId === user.id || (user.phone && o.customer.phone === user.phone)
    );
  }
  const rows = await sbRequest(
    `kongposh_orders?user_id=eq.${encodeURIComponent(user.id)}&select=*&order=created_at.desc`
  );
  return rows.map(mapOrderFromRow);
}

async function getAllOrders() {
  if (activeMode === 'postgres' && pgPool) {
    const { rows } = await pgPool.query(
      'SELECT * FROM public.kongposh_orders ORDER BY created_at DESC'
    );
    return rows.map(mapOrderFromRow);
  }
  if (activeMode !== 'supabase') {
    return readLocalDb().orders;
  }
  const rows = await sbRequest('kongposh_orders?select=*&order=created_at.desc');
  return rows.map(mapOrderFromRow);
}

async function updateOrderStatus(orderId, status) {
  if (activeMode === 'postgres' && pgPool) {
    const { rows } = await pgPool.query(
      'UPDATE public.kongposh_orders SET status = $2 WHERE order_id = $1 RETURNING *',
      [orderId, status]
    );
    return rows[0] ? mapOrderFromRow(rows[0]) : null;
  }
  if (activeMode !== 'supabase') {
    const db = readLocalDb();
    const order = db.orders.find((o) => o.orderId === orderId);
    if (!order) return null;
    order.status = status;
    writeLocalDb(db);
    return order;
  }
  const rows = await sbRequest(`kongposh_orders?order_id=eq.${encodeURIComponent(orderId)}`, {
    method: 'PATCH',
    headers: { Prefer: 'return=representation' },
    body: JSON.stringify({ status }),
  });
  return rows[0] ? mapOrderFromRow(rows[0]) : null;
}

module.exports = {
  initDatabase,
  getDatabaseMode,
  getProducts,
  getProductById,
  updateProductStock,
  getBatch,
  findUserByIdentifier,
  getUserById,
  createUser,
  updateUserPassword,
  checkRateLimit,
  resetRateLimit,
  saveEmailOtp,
  getEmailOtp,
  incrementEmailOtpAttempts,
  deleteEmailOtp,
  createOrder,
  getOrderById,
  getUserOrders,
  getAllOrders,
  updateOrderStatus,
};
