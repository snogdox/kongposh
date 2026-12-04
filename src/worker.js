import crypto from 'node:crypto';
import { Client } from 'pg';
import shared from './shared.js';

const {
  COOKIE_NAME,
  ORDER_STATUSES,
  DEFAULT_PRODUCTS,
  DEFAULT_BATCHES,
  mapProductFromRow,
  mapBatchFromRow,
  mapUserFromRow,
  mapOrderFromRow,
  sanitizeUser,
  normalizePhone,
  buildTimeline,
  filterProducts,
  validateAndBuildOrder,
  hashPassword,
  verifyPassword,
  getPasswordFingerprint,
  validatePasswordStrength,
  sanitizeOrderForPublicTrack,
  signSession,
  verifySession,
  parseCookieHeader,
  buildSessionCookie,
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
} = shared;

const SCHEMA_BOOTSTRAP_SQL = `
CREATE TABLE IF NOT EXISTS public.kongposh_products (
  id TEXT PRIMARY KEY,
  category TEXT NOT NULL,
  category_label TEXT NOT NULL,
  badge TEXT NOT NULL,
  title TEXT NOT NULL,
  subtitle TEXT NOT NULL,
  origin TEXT NOT NULL,
  description TEXT NOT NULL,
  image TEXT NOT NULL,
  gst_rate INT NOT NULL DEFAULT 5,
  stock INT NOT NULL DEFAULT 0,
  variants JSONB NOT NULL DEFAULT '[]'::jsonb,
  default_variant TEXT NOT NULL,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);
CREATE TABLE IF NOT EXISTS public.kongposh_batches (
  code TEXT PRIMARY KEY,
  product TEXT NOT NULL,
  origin TEXT NOT NULL,
  harvest TEXT NOT NULL,
  lab_report TEXT NOT NULL,
  verified BOOLEAN NOT NULL DEFAULT TRUE,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);
CREATE TABLE IF NOT EXISTS public.kongposh_users (
  id TEXT PRIMARY KEY,
  name TEXT NOT NULL,
  email TEXT UNIQUE,
  phone TEXT UNIQUE,
  password_hash TEXT NOT NULL,
  role TEXT NOT NULL DEFAULT 'USER',
  address TEXT DEFAULT '',
  city TEXT DEFAULT '',
  pin TEXT DEFAULT '',
  email_verified BOOLEAN NOT NULL DEFAULT FALSE,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);
ALTER TABLE public.kongposh_users ADD COLUMN IF NOT EXISTS email_verified BOOLEAN NOT NULL DEFAULT FALSE;
CREATE TABLE IF NOT EXISTS public.kongposh_email_otps (
  email TEXT PRIMARY KEY,
  code_hash TEXT NOT NULL,
  payload JSONB NOT NULL DEFAULT '{}'::jsonb,
  attempts INT NOT NULL DEFAULT 0,
  expires_at TIMESTAMPTZ NOT NULL,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);
CREATE TABLE IF NOT EXISTS public.kongposh_rate_limits (
  key TEXT PRIMARY KEY,
  count INT NOT NULL DEFAULT 1,
  reset_at TIMESTAMPTZ NOT NULL
);
CREATE TABLE IF NOT EXISTS public.kongposh_orders (
  order_id TEXT PRIMARY KEY,
  user_id TEXT REFERENCES public.kongposh_users(id) ON DELETE SET NULL,
  date_label TEXT NOT NULL,
  customer JSONB NOT NULL,
  payment_method TEXT NOT NULL,
  items JSONB NOT NULL,
  subtotal INT NOT NULL,
  shipping INT NOT NULL DEFAULT 0,
  gst_included INT NOT NULL DEFAULT 0,
  total INT NOT NULL,
  status TEXT NOT NULL DEFAULT 'Confirmed',
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);`;

function getCorsHeaders(request) {
  const origin = request.headers.get('origin');
  const reqHost = new URL(request.url).host;
  const headers = {
    'Access-Control-Allow-Methods': 'GET, POST, PATCH, OPTIONS',
    'Access-Control-Allow-Headers': 'Content-Type',
    Vary: 'Origin',
  };
  if (origin && isTrustedOrigin(origin, reqHost)) {
    headers['Access-Control-Allow-Origin'] = origin;
    headers['Access-Control-Allow-Credentials'] = 'true';
  }
  return headers;
}

function jsonResponse(request, statusCode, payload, extraHeaders = {}) {
  const isHttps = new URL(request.url).protocol === 'https:';
  return new Response(JSON.stringify(payload), {
    status: statusCode,
    headers: {
      'Content-Type': 'application/json; charset=utf-8',
      'Cache-Control': 'no-store',
      ...getSecurityHeaders({ isHttps, isHtml: false }),
      ...getCorsHeaders(request),
      ...extraHeaders,
    },
  });
}

function getClientIp(request) {
  return (
    request.headers.get('cf-connecting-ip') ||
    (request.headers.get('x-forwarded-for') || '').split(',')[0].trim() ||
    'unknown'
  );
}

async function readJsonLimited(request, maxBytes = 65536) {
  const contentLen = parseInt(request.headers.get('content-length') || '0', 10);
  if (Number.isFinite(contentLen) && contentLen > maxBytes) {
    return { error: 'Request payload too large', status: 413 };
  }
  const raw = await request.text();
  if (new TextEncoder().encode(raw).length > maxBytes) {
    return { error: 'Request payload too large', status: 413 };
  }
  if (!raw.trim()) return { data: {} };
  try {
    return { data: JSON.parse(raw) };
  } catch {
    return { error: 'Invalid JSON payload', status: 400 };
  }
}

async function getVerifiedSessionUser(request, env, db) {
  const session = getSession(request, env);
  if (!session || !session.userId || !session.pwv) return null;
  if (session.purpose && session.purpose !== 'session') return null;
  const user = await db.getUserById(session.userId);
  if (!user || getPasswordFingerprint(user.passwordHash) !== session.pwv) {
    return null;
  }
  return user;
}

function isCrossSiteHttps(request, url) {
  const origin = request.headers.get('origin') || '';
  return url.protocol === 'https:' && Boolean(origin) && !origin.includes(url.host);
}

function getSessionSecret(env) {
  return env.SESSION_SECRET || 'kongposh_heritage_craft_secret_2026_kashmir';
}

function getSession(request, env) {
  const cookies = parseCookieHeader(request.headers.get('cookie'));
  return verifySession(cookies[COOKIE_NAME], getSessionSecret(env));
}

function getDbConnectionString(env) {
  if (env.HYPERDRIVE && env.HYPERDRIVE.connectionString) {
    return env.HYPERDRIVE.connectionString;
  }
  return (env.DATABASE_URL || env.POSTGRES_URL || env.SUPABASE_DB_URL || '').trim();
}

function getSupabaseRestConfig(env) {
  const url = (env.SUPABASE_URL || '').trim().replace(/\/$/, '');
  const key = (env.SUPABASE_SERVICE_ROLE_KEY || env.SUPABASE_SECRET_KEY || '').trim();
  return { enabled: Boolean(url && key && url.startsWith('http')), url, key };
}

async function withPgClient(env, fn) {
  const connStr = getDbConnectionString(env);
  if (!connStr) {
    throw new Error('DATABASE_URL is not configured on this Worker.');
  }
  const useHyperdrive = Boolean(env.HYPERDRIVE && env.HYPERDRIVE.connectionString);
  const cleanUrl = useHyperdrive
    ? connStr
    : connStr.replace(/([?&])sslmode=[^&]*(&?)/i, (m, p1, p2) => (p2 ? p1 : ''));
  const client = new Client(
    useHyperdrive
      ? { connectionString: cleanUrl }
      : { connectionString: cleanUrl, ssl: { rejectUnauthorized: false } }
  );
  await client.connect();
  try {
    return await fn(client);
  } finally {
    await client.end().catch(() => {});
  }
}

async function ensurePostgresSchemaAndSeed(client) {
  await client.query(SCHEMA_BOOTSTRAP_SQL);
  for (const p of DEFAULT_PRODUCTS) {
    await client.query(
      `INSERT INTO public.kongposh_products
        (id, category, category_label, badge, title, subtitle, origin, description, image, gst_rate, stock, variants, default_variant)
       VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9, $10, $11, $12::jsonb, $13)
       ON CONFLICT (id) DO NOTHING`,
      [
        p.id,
        p.category,
        p.categoryLabel,
        p.badge,
        p.title,
        p.subtitle,
        p.origin,
        p.description,
        p.image,
        p.gstRate,
        p.stock,
        JSON.stringify(p.variants),
        p.defaultVariant,
      ]
    );
  }
  for (const b of DEFAULT_BATCHES) {
    await client.query(
      `INSERT INTO public.kongposh_batches (code, product, origin, harvest, lab_report, verified)
       VALUES ($1, $2, $3, $4, $5, $6)
       ON CONFLICT (code) DO NOTHING`,
      [b.code, b.product, b.origin, b.harvest, b.labReport, b.verified]
    );
  }
  await client.query(
    `INSERT INTO public.kongposh_users
      (id, name, email, phone, password_hash, role, address, city, pin)
     VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9)
     ON CONFLICT (id) DO NOTHING`,
    [
      'usr_admin_1',
      'Kongposh Atelier Admin',
      'admin@kongposh.in',
      '+919906000001',
      hashPassword('kongposh2026!'),
      'ADMIN',
      'Residency Road, Lal Chowk',
      'Srinagar',
      '190001',
    ]
  );
}

async function sbRest(env, restPath, options = {}) {
  const cfg = getSupabaseRestConfig(env);
  const headers = {
    apikey: cfg.key,
    'Content-Type': 'application/json',
    ...(options.headers || {}),
  };
  if (cfg.key.startsWith('eyJ') && !headers.Authorization) {
    headers.Authorization = `Bearer ${cfg.key}`;
  }
  const res = await fetch(`${cfg.url}/rest/v1/${restPath}`, { ...options, headers });
  const text = await res.text();
  let data = null;
  try {
    data = text ? JSON.parse(text) : null;
  } catch {
    data = text;
  }
  if (!res.ok) {
    throw new Error((data && (data.message || data.hint)) || `Supabase HTTP ${res.status}`);
  }
  return data;
}

function getAdapter(env) {
  const hasHyperdrive = Boolean(env.HYPERDRIVE && env.HYPERDRIVE.connectionString);
  const hasRest = getSupabaseRestConfig(env).enabled;
  const hasRawPgUrl = Boolean(getDbConnectionString(env));
  // On deployed Cloudflare Workers, prefer Hyperdrive (Postgres) or Supabase HTTPS REST over raw TCP DATABASE_URL
  const mode = hasHyperdrive
    ? 'postgres'
    : hasRest
      ? 'supabase'
      : hasRawPgUrl
        ? 'postgres'
        : 'unconfigured';

  return {
    mode,
    async getProducts() {
      if (mode === 'postgres') {
        return withPgClient(env, async (client) => {
          try {
            const { rows } = await client.query(
              'SELECT * FROM public.kongposh_products ORDER BY created_at ASC'
            );
            const hasAllDefaults = DEFAULT_PRODUCTS.every((dp) =>
              rows.some((r) => r.id === dp.id)
            );
            if (rows.length > 0 && hasAllDefaults) return rows.map(mapProductFromRow);
          } catch (err) {
            if (err.code !== '42P01') throw err;
          }
          await ensurePostgresSchemaAndSeed(client);
          const { rows } = await client.query(
            'SELECT * FROM public.kongposh_products ORDER BY created_at ASC'
          );
          return rows.map(mapProductFromRow);
        });
      }
      if (mode === 'supabase') {
        const rows = await sbRest(env, 'kongposh_products?select=*&order=created_at.asc');
        return rows.map(mapProductFromRow);
      }
      return DEFAULT_PRODUCTS;
    },

    async getBatch(code) {
      const cleanCode = String(code || '').trim().toUpperCase();
      if (mode === 'postgres') {
        return withPgClient(env, async (client) => {
          const { rows } = await client.query(
            'SELECT * FROM public.kongposh_batches WHERE UPPER(code) = $1 LIMIT 1',
            [cleanCode]
          );
          return rows[0] ? mapBatchFromRow(rows[0]) : null;
        });
      }
      if (mode === 'supabase') {
        const rows = await sbRest(
          env,
          `kongposh_batches?code=eq.${encodeURIComponent(cleanCode)}&select=*`
        );
        return rows[0] ? mapBatchFromRow(rows[0]) : null;
      }
      return DEFAULT_BATCHES.find((b) => b.code.toUpperCase() === cleanCode) || null;
    },

    async findUserByIdentifier({ email, phone, raw }) {
      if (mode === 'postgres') {
        return withPgClient(env, async (client) => {
          await ensurePostgresSchemaAndSeed(client);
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
          const { rows } = await client.query(
            `SELECT * FROM public.kongposh_users WHERE ${clauses.join(' OR ')} LIMIT 1`,
            params
          );
          return rows[0] ? mapUserFromRow(rows[0]) : null;
        });
      }
      if (mode === 'supabase') {
        const clauses = [];
        if (email) clauses.push(`email.eq.${encodeURIComponent(email)}`);
        if (phone) clauses.push(`phone.eq.${encodeURIComponent(phone)}`);
        if (raw && raw !== phone) clauses.push(`phone.eq.${encodeURIComponent(raw)}`);
        if (clauses.length === 0) return null;
        const rows = await sbRest(
          env,
          `kongposh_users?or=(${clauses.join(',')})&select=*&limit=1`
        );
        return rows[0] ? mapUserFromRow(rows[0]) : null;
      }
      throw new Error('Database not configured yet. Run: npx wrangler secret put DATABASE_URL');
    },

    async getUserById(userId) {
      if (mode === 'postgres') {
        return withPgClient(env, async (client) => {
          const { rows } = await client.query(
            'SELECT * FROM public.kongposh_users WHERE id = $1 LIMIT 1',
            [userId]
          );
          return rows[0] ? mapUserFromRow(rows[0]) : null;
        });
      }
      if (mode === 'supabase') {
        const rows = await sbRest(
          env,
          `kongposh_users?id=eq.${encodeURIComponent(userId)}&select=*&limit=1`
        );
        return rows[0] ? mapUserFromRow(rows[0]) : null;
      }
      return null;
    },

    async createUser(user) {
      if (mode === 'postgres') {
        return withPgClient(env, async (client) => {
          await ensurePostgresSchemaAndSeed(client);
          const { rows } = await client.query(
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
        });
      }
      if (mode === 'supabase') {
        const rows = await sbRest(env, 'kongposh_users', {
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
      throw new Error('Database not configured yet. Run: npx wrangler secret put DATABASE_URL');
    },

    async saveEmailOtp({ email, codeHash, payload, expiresAt }) {
      const cleanEmail = String(email || '').trim().toLowerCase();
      if (mode === 'postgres') {
        return withPgClient(env, async (client) => {
          await ensurePostgresSchemaAndSeed(client);
          const { rows } = await client.query(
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
        });
      }
      if (mode === 'supabase') {
        const rows = await sbRest(env, 'kongposh_email_otps', {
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
      throw new Error('Database not configured yet. Run: npx wrangler secret put DATABASE_URL');
    },

    async getEmailOtp(email) {
      const cleanEmail = String(email || '').trim().toLowerCase();
      if (mode === 'postgres') {
        return withPgClient(env, async (client) => {
          await ensurePostgresSchemaAndSeed(client);
          const { rows } = await client.query(
            'SELECT * FROM public.kongposh_email_otps WHERE email = $1 LIMIT 1',
            [cleanEmail]
          );
          return rows[0] || null;
        });
      }
      if (mode === 'supabase') {
        const rows = await sbRest(
          env,
          `kongposh_email_otps?email=eq.${encodeURIComponent(cleanEmail)}&select=*&limit=1`
        );
        return rows[0] || null;
      }
      return null;
    },

    async incrementEmailOtpAttempts(email) {
      const cleanEmail = String(email || '').trim().toLowerCase();
      if (mode === 'postgres') {
        return withPgClient(env, async (client) => {
          await client.query(
            'UPDATE public.kongposh_email_otps SET attempts = attempts + 1 WHERE email = $1',
            [cleanEmail]
          );
        });
      }
      if (mode === 'supabase') {
        const rec = await this.getEmailOtp(cleanEmail);
        if (rec) {
          await sbRest(env, `kongposh_email_otps?email=eq.${encodeURIComponent(cleanEmail)}`, {
            method: 'PATCH',
            body: JSON.stringify({ attempts: (rec.attempts || 0) + 1 }),
          });
        }
      }
    },

    async deleteEmailOtp(email) {
      const cleanEmail = String(email || '').trim().toLowerCase();
      if (mode === 'postgres') {
        return withPgClient(env, async (client) => {
          await client.query('DELETE FROM public.kongposh_email_otps WHERE email = $1', [cleanEmail]);
        });
      }
      if (mode === 'supabase') {
        await sbRest(env, `kongposh_email_otps?email=eq.${encodeURIComponent(cleanEmail)}`, {
          method: 'DELETE',
        });
      }
    },

    async createOrder(order) {
      if (mode === 'postgres') {
        return withPgClient(env, async (client) => {
          await ensurePostgresSchemaAndSeed(client);
          await client.query('BEGIN');
          try {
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
          }
        });
      }
      if (mode === 'supabase') {
        const rows = await sbRest(env, 'kongposh_orders', {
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
        for (const item of order.items) {
          const pRows = await sbRest(
            env,
            `kongposh_products?id=eq.${encodeURIComponent(item.productId)}&select=stock`
          );
          if (pRows[0]) {
            const nextStock = Math.max(0, (pRows[0].stock || 0) - item.qty);
            await sbRest(env, `kongposh_products?id=eq.${encodeURIComponent(item.productId)}`, {
              method: 'PATCH',
              headers: { Prefer: 'return=minimal' },
              body: JSON.stringify({ stock: nextStock }),
            });
          }
        }
        return mapOrderFromRow(rows[0]);
      }
      throw new Error('Database not configured yet. Run: npx wrangler secret put DATABASE_URL');
    },

    async getOrderById(orderId) {
      const cleanId = String(orderId || '').trim().toUpperCase();
      if (mode === 'postgres') {
        return withPgClient(env, async (client) => {
          const { rows } = await client.query(
            'SELECT * FROM public.kongposh_orders WHERE UPPER(order_id) = $1 LIMIT 1',
            [cleanId]
          );
          return rows[0] ? mapOrderFromRow(rows[0]) : null;
        });
      }
      if (mode === 'supabase') {
        const rows = await sbRest(
          env,
          `kongposh_orders?order_id=ilike.${encodeURIComponent(cleanId)}&select=*&limit=1`
        );
        return rows[0] ? mapOrderFromRow(rows[0]) : null;
      }
      return null;
    },

    async getUserOrders(user) {
      if (mode === 'postgres') {
        return withPgClient(env, async (client) => {
          const { rows } = await client.query(
            `SELECT * FROM public.kongposh_orders
             WHERE user_id = $1 OR ($2 <> '' AND customer->>'phone' = $2)
             ORDER BY created_at DESC`,
            [user.id, user.phone || '']
          );
          return rows.map(mapOrderFromRow);
        });
      }
      if (mode === 'supabase') {
        const rows = await sbRest(
          env,
          `kongposh_orders?user_id=eq.${encodeURIComponent(user.id)}&select=*&order=created_at.desc`
        );
        return rows.map(mapOrderFromRow);
      }
      return [];
    },

    async getAllOrders() {
      if (mode === 'postgres') {
        return withPgClient(env, async (client) => {
          try {
            const { rows } = await client.query(
              'SELECT * FROM public.kongposh_orders ORDER BY created_at DESC'
            );
            return rows.map(mapOrderFromRow);
          } catch (err) {
            if (err.code === '42P01') return [];
            throw err;
          }
        });
      }
      if (mode === 'supabase') {
        const rows = await sbRest(env, 'kongposh_orders?select=*&order=created_at.desc');
        return rows.map(mapOrderFromRow);
      }
      return [];
    },

    async updateOrderStatus(orderId, status) {
      if (mode === 'postgres') {
        return withPgClient(env, async (client) => {
          const { rows } = await client.query(
            'UPDATE public.kongposh_orders SET status = $2 WHERE order_id = $1 RETURNING *',
            [orderId, status]
          );
          return rows[0] ? mapOrderFromRow(rows[0]) : null;
        });
      }
      if (mode === 'supabase') {
        const rows = await sbRest(
          env,
          `kongposh_orders?order_id=eq.${encodeURIComponent(orderId)}`,
          {
            method: 'PATCH',
            headers: { Prefer: 'return=representation' },
            body: JSON.stringify({ status }),
          }
        );
        return rows[0] ? mapOrderFromRow(rows[0]) : null;
      }
      return null;
    },

    async updateProductStock(productId, stock) {
      if (mode === 'postgres') {
        return withPgClient(env, async (client) => {
          const { rows } = await client.query(
            'UPDATE public.kongposh_products SET stock = $2 WHERE id = $1 RETURNING *',
            [productId, stock]
          );
          return rows[0] ? mapProductFromRow(rows[0]) : null;
        });
      }
      if (mode === 'supabase') {
        const rows = await sbRest(
          env,
          `kongposh_products?id=eq.${encodeURIComponent(productId)}`,
          {
            method: 'PATCH',
            headers: { Prefer: 'return=representation' },
            body: JSON.stringify({ stock }),
          }
        );
        return rows[0] ? mapProductFromRow(rows[0]) : null;
      }
      return null;
    },

    async updateUserPassword(userId, passwordHash) {
      if (mode === 'postgres') {
        return withPgClient(env, async (client) => {
          const { rows } = await client.query(
            'UPDATE public.kongposh_users SET password_hash = $2 WHERE id = $1 RETURNING *',
            [userId, passwordHash]
          );
          return rows[0] ? mapUserFromRow(rows[0]) : null;
        });
      }
      if (mode === 'supabase') {
        const rows = await sbRest(
          env,
          `kongposh_users?id=eq.${encodeURIComponent(userId)}`,
          {
            method: 'PATCH',
            headers: { Prefer: 'return=representation' },
            body: JSON.stringify({ password_hash: passwordHash }),
          }
        );
        return rows[0] ? mapUserFromRow(rows[0]) : null;
      }
      return null;
    },

    async checkRateLimit(key, maxAttempts, windowMs) {
      const cleanKey = String(key || '').slice(0, 180);
      const nextReset = new Date(Date.now() + windowMs).toISOString();
      try {
        if (mode === 'postgres') {
          return await withPgClient(env, async (client) => {
            await ensurePostgresSchemaAndSeed(client);
            const { rows } = await client.query(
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
          });
        }
        if (mode === 'supabase') {
          const rows = await sbRest(
            env,
            `kongposh_rate_limits?key=eq.${encodeURIComponent(cleanKey)}&select=*&limit=1`
          );
          const existing = rows[0];
          const now = Date.now();
          if (!existing || new Date(existing.reset_at).getTime() <= now) {
            await sbRest(env, 'kongposh_rate_limits', {
              method: 'POST',
              headers: { Prefer: 'resolution=merge-duplicates,return=minimal' },
              body: JSON.stringify({ key: cleanKey, count: 1, reset_at: nextReset }),
            });
            return { allowed: true, remaining: Math.max(0, maxAttempts - 1) };
          }
          const nextCount = (existing.count || 0) + 1;
          await sbRest(env, `kongposh_rate_limits?key=eq.${encodeURIComponent(cleanKey)}`, {
            method: 'PATCH',
            body: JSON.stringify({ count: nextCount }),
          });
          const resetAtMs = new Date(existing.reset_at).getTime();
          if (nextCount > maxAttempts) {
            return { allowed: false, retryAfterSec: Math.max(1, Math.ceil((resetAtMs - now) / 1000)) };
          }
          return { allowed: true, remaining: Math.max(0, maxAttempts - nextCount) };
        }
      } catch (err) {
        console.warn('[KONGPOSH WORKER RATE LIMIT WARN]', err.message);
      }
      return { allowed: true, remaining: maxAttempts };
    },

    async resetRateLimit(key) {
      const cleanKey = String(key || '').slice(0, 180);
      try {
        if (mode === 'postgres') {
          await withPgClient(env, async (client) => {
            await client.query('DELETE FROM public.kongposh_rate_limits WHERE key = $1', [cleanKey]);
          });
        } else if (mode === 'supabase') {
          await sbRest(env, `kongposh_rate_limits?key=eq.${encodeURIComponent(cleanKey)}`, {
            method: 'DELETE',
          });
        }
      } catch {}
    },
  };
}

async function handleApiRequest(request, env, url) {
  const pathname = url.pathname;
  const method = request.method.toUpperCase();
  const db = getAdapter(env);
  const secret = getSessionSecret(env);
  const isHttps = url.protocol === 'https:';
  const crossSite = isCrossSiteHttps(request, url);
  const clientIp = getClientIp(request);

  if (
    !isCsrfSafeRequest(
      method,
      request.headers.get('origin'),
      request.headers.get('referer'),
      url.host
    )
  ) {
    return jsonResponse(request, 403, { error: 'Forbidden: untrusted request origin.' });
  }

  if (method === 'GET' && pathname === '/api/health') {
    try {
      const [products, orders] = await Promise.all([db.getProducts(), db.getAllOrders()]);
      return jsonResponse(request, 200, {
        ok: true,
        service: 'Kongposh Heritage Storefront Worker API',
        runtime: 'cloudflare-workers',
        database: db.mode,
        emailProvider: getEmailProvider(env).provider,
        productsCount: products.length,
        ordersCount: orders.length,
      });
    } catch {
      return jsonResponse(request, 200, {
        ok: false,
        service: 'Kongposh Heritage Storefront Worker API',
        runtime: 'cloudflare-workers',
        database: 'connection-error',
        emailProvider: getEmailProvider(env).provider,
        error: 'Database connection unavailable.',
      });
    }
  }

  if (method === 'GET' && pathname === '/api/products') {
    const products = await db.getProducts();
    const items = filterProducts(products, {
      q: url.searchParams.get('q') || '',
      category: url.searchParams.get('category') || 'all',
    });
    return jsonResponse(request, 200, { products: items, database: db.mode });
  }

  if (method === 'GET' && pathname.startsWith('/api/batches/')) {
    const code = decodeURIComponent(pathname.replace('/api/batches/', '')).trim().toUpperCase();
    const batch = await db.getBatch(code);
    if (!batch) {
      return jsonResponse(request, 404, {
        verified: false,
        error: `Batch #${code || 'UNKNOWN'} not found in Autumn 2026 registry. Try PK-24, KP-24, or KP-SHAWL-09.`,
      });
    }
    return jsonResponse(request, 200, { verified: true, batch });
  }

  if (method === 'POST' && pathname === '/api/orders') {
    const rl = await db.checkRateLimit(`order:${clientIp}`, 12, 15 * 60 * 1000);
    if (!rl.allowed) {
      return jsonResponse(
        request,
        429,
        { error: `Too many order attempts. Please wait ${rl.retryAfterSec}s.` },
        { 'Retry-After': String(rl.retryAfterSec) }
      );
    }
    const authUser = await getVerifiedSessionUser(request, env, db);
    if (!authUser) {
      return jsonResponse(request, 401, {
        error: 'Please Login or Sign Up with a verified account before placing an order.',
        code: 'AUTH_REQUIRED',
      });
    }
    const parsed = await readJsonLimited(request);
    if (parsed.error) return jsonResponse(request, parsed.status, { error: parsed.error });
    const body = parsed.data;
    const products = await db.getProducts();
    const built = validateAndBuildOrder(body, products, authUser.id);
    if (built.error) {
      return jsonResponse(request, built.status, { error: built.error });
    }
    if (!built.order.customer.email && authUser && authUser.email) {
      built.order.customer.email = authUser.email;
    }
    const createdOrder = await db.createOrder(built.order);
    await sendOrderConfirmationEmail(env, createdOrder).catch(() => {});
    return jsonResponse(request, 201, {
      success: true,
      order: {
        ...createdOrder,
        timeline: buildTimeline(createdOrder.status, createdOrder.date),
      },
    });
  }

  if (method === 'GET' && pathname === '/api/orders/track') {
    const rl = await db.checkRateLimit(`track:${clientIp}`, 30, 15 * 60 * 1000);
    if (!rl.allowed) {
      return jsonResponse(
        request,
        429,
        { error: `Too many tracking lookups. Please wait ${rl.retryAfterSec}s.` },
        { 'Retry-After': String(rl.retryAfterSec) }
      );
    }
    const orderId = (url.searchParams.get('orderId') || '').trim().toUpperCase();
    if (!orderId) return jsonResponse(request, 400, { error: 'Order ID is required' });
    const order = await db.getOrderById(orderId);
    if (!order) {
      return jsonResponse(request, 404, { error: `No order found with ID "${orderId}".` });
    }
    const authUser = await getVerifiedSessionUser(request, env, db);
    const isOwnerOrAdmin = Boolean(
      authUser &&
        (authUser.role === 'ADMIN' ||
          (order.userId && order.userId === authUser.id) ||
          (authUser.email &&
            order.customer &&
            order.customer.email &&
            authUser.email.toLowerCase() === order.customer.email.toLowerCase()))
    );
    return jsonResponse(request, 200, {
      order: sanitizeOrderForPublicTrack(order, isOwnerOrAdmin),
    });
  }

  if (method === 'POST' && pathname === '/api/auth/register/request-otp') {
    const rl = await db.checkRateLimit(`otp_ip:${clientIp}`, 6, 15 * 60 * 1000);
    if (!rl.allowed) {
      return jsonResponse(
        request,
        429,
        { error: `Too many verification requests. Please wait ${rl.retryAfterSec}s.` },
        { 'Retry-After': String(rl.retryAfterSec) }
      );
    }
    const parsed = await readJsonLimited(request);
    if (parsed.error) return jsonResponse(request, parsed.status, { error: parsed.error });
    const { name, email, phone, password, address, city, pin } = parsed.data;
    const cleanEmail = String(email || '').trim().toLowerCase();
    const cleanPhone = phone ? normalizePhone(phone) : '';

    if (!name || !isValidEmail(cleanEmail) || !password) {
      return jsonResponse(request, 400, {
        error: 'Full name, a valid email address, and password are required.',
      });
    }
    const pwErr = validatePasswordStrength(password, { isAdmin: false });
    if (pwErr) {
      return jsonResponse(request, 400, { error: pwErr });
    }

    const existing = await db.findUserByIdentifier({ email: cleanEmail, phone: cleanPhone });
    if (existing) {
      return jsonResponse(request, 409, {
        error: 'An account with this email or mobile already exists.',
      });
    }

    const prevOtp = await db.getEmailOtp(cleanEmail);
    if (prevOtp && prevOtp.created_at) {
      const elapsedMs = Date.now() - new Date(prevOtp.created_at).getTime();
      if (elapsedMs < 30000) {
        const waitSec = Math.ceil((30000 - elapsedMs) / 1000);
        return jsonResponse(request, 429, {
          error: `Please wait ${waitSec}s before requesting another verification code.`,
        });
      }
    }

    if (getEmailProvider(env).provider === 'none') {
      return jsonResponse(request, 503, {
        error:
          'Email service is not configured yet.',
      });
    }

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
      await sendVerificationOtpEmail(env, {
        toEmail: cleanEmail,
        toName: payload.name,
        code: otp,
      });
    } catch (err) {
      console.error('[KONGPOSH WORKER OTP EMAIL ERROR]', err);
      await db.deleteEmailOtp(cleanEmail).catch(() => {});
      return jsonResponse(request, 502, {
        error: 'Could not send verification email right now. Please try again shortly.',
      });
    }

    return jsonResponse(request, 200, {
      success: true,
      email: cleanEmail,
      expiresInSeconds: 600,
    });
  }

  if (method === 'POST' && pathname === '/api/auth/register/verify-otp') {
    const rl = await db.checkRateLimit(`verify_ip:${clientIp}`, 15, 15 * 60 * 1000);
    if (!rl.allowed) {
      return jsonResponse(
        request,
        429,
        { error: `Too many verification attempts. Please wait ${rl.retryAfterSec}s.` },
        { 'Retry-After': String(rl.retryAfterSec) }
      );
    }
    const parsed = await readJsonLimited(request);
    if (parsed.error) return jsonResponse(request, parsed.status, { error: parsed.error });
    const body = parsed.data;
    const cleanEmail = String(body.email || '').trim().toLowerCase();
    const code = String(body.code || '').trim();

    if (!isValidEmail(cleanEmail) || !/^\d{6}$/.test(code)) {
      return jsonResponse(request, 400, {
        error: 'Enter your email and the 6-digit verification code.',
      });
    }

    const record = await db.getEmailOtp(cleanEmail);
    if (!record) {
      return jsonResponse(request, 400, {
        error: 'No pending verification found. Please request a new code.',
      });
    }

    if (new Date(record.expires_at).getTime() < Date.now()) {
      await db.deleteEmailOtp(cleanEmail);
      return jsonResponse(request, 400, {
        error: 'Verification code expired. Please request a new code.',
      });
    }

    if ((record.attempts || 0) >= 5) {
      await db.deleteEmailOtp(cleanEmail);
      return jsonResponse(request, 429, {
        error: 'Too many failed attempts. Please request a new verification code.',
      });
    }

    if (!verifyEmailOtpHash(cleanEmail, code, record.code_hash, secret)) {
      await db.incrementEmailOtpAttempts(cleanEmail);
      const remaining = Math.max(0, 4 - (record.attempts || 0));
      return jsonResponse(request, 400, {
        error: `Invalid verification code. ${remaining} attempt(s) remaining.`,
      });
    }

    const p = record.payload || {};
    const existing = await db.findUserByIdentifier({ email: cleanEmail, phone: p.phone || '' });
    if (existing) {
      await db.deleteEmailOtp(cleanEmail);
      return jsonResponse(request, 409, {
        error: 'An account with this email or mobile already exists.',
      });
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

    const token = signSession(
      {
        userId: newUser.id,
        role: newUser.role,
        name: newUser.name,
        pwv: getPasswordFingerprint(newUser.passwordHash),
      },
      secret
    );
    return jsonResponse(
      request,
      201,
      { success: true, user: sanitizeUser(newUser) },
      { 'Set-Cookie': buildSessionCookie(token, undefined, crossSite, isHttps) }
    );
  }

  if (method === 'POST' && pathname === '/api/auth/register') {
    return jsonResponse(request, 400, {
      error: 'Email verification is required. Please request and verify a 6-digit OTP first.',
    });
  }

  if (method === 'POST' && pathname === '/api/auth/forgot-password/request-otp') {
    const ipRl = await db.checkRateLimit(`forgot_ip:${clientIp}`, 6, 15 * 60 * 1000);
    if (!ipRl.allowed) {
      return jsonResponse(
        request,
        429,
        { error: `Too many reset requests. Please wait ${ipRl.retryAfterSec}s.` },
        { 'Retry-After': String(ipRl.retryAfterSec) }
      );
    }
    const parsed = await readJsonLimited(request);
    if (parsed.error) return jsonResponse(request, parsed.status, { error: parsed.error });
    const cleanEmail = String(parsed.data.email || '').trim().toLowerCase();
    if (!isValidEmail(cleanEmail)) {
      return jsonResponse(request, 400, { error: 'Please enter a valid email address.' });
    }
    const emailRl = await db.checkRateLimit(`forgot_email:${cleanEmail}`, 5, 15 * 60 * 1000);
    if (!emailRl.allowed) {
      return jsonResponse(
        request,
        429,
        { error: `Too many reset requests for this email. Please wait ${emailRl.retryAfterSec}s.` },
        { 'Retry-After': String(emailRl.retryAfterSec) }
      );
    }

    const user = await db.findUserByIdentifier({ email: cleanEmail });
    if (!user) {
      return jsonResponse(request, 404, {
        error: 'No account found with this email address. Please Sign Up first.',
      });
    }
    if (user.role === 'ADMIN') {
      return jsonResponse(request, 403, {
        error: 'Admin passwords must be changed inside Atelier Admin.',
      });
    }

    const otpKey = `reset:${cleanEmail}`;
    const prevOtp = await db.getEmailOtp(otpKey);
    if (prevOtp && prevOtp.created_at) {
      const elapsedMs = Date.now() - new Date(prevOtp.created_at).getTime();
      if (elapsedMs < 30000) {
        const waitSec = Math.ceil((30000 - elapsedMs) / 1000);
        return jsonResponse(request, 429, {
          error: `Please wait ${waitSec}s before requesting another reset code.`,
        });
      }
    }

    if (getEmailProvider(env).provider === 'none') {
      return jsonResponse(request, 503, { error: 'Email service is not configured yet.' });
    }

    const otp = generateEmailOtp();
    const expiresAt = new Date(Date.now() + 10 * 60 * 1000).toISOString();
    await db.saveEmailOtp({
      email: otpKey,
      codeHash: hashEmailOtp(otpKey, otp, secret),
      payload: { purpose: 'pw_reset', userId: user.id, email: cleanEmail },
      expiresAt,
    });

    try {
      await sendPasswordResetOtpEmail(env, {
        toEmail: cleanEmail,
        toName: user.name,
        code: otp,
      });
    } catch (err) {
      console.error('[KONGPOSH WORKER RESET OTP ERROR]', err);
      await db.deleteEmailOtp(otpKey).catch(() => {});
      return jsonResponse(request, 502, {
        error: 'Could not send password reset email right now. Please try again shortly.',
      });
    }

    return jsonResponse(request, 200, {
      success: true,
      email: cleanEmail,
      expiresInSeconds: 600,
    });
  }

  if (method === 'POST' && pathname === '/api/auth/forgot-password/verify-otp') {
    const rl = await db.checkRateLimit(`forgot_verify_ip:${clientIp}`, 15, 15 * 60 * 1000);
    if (!rl.allowed) {
      return jsonResponse(
        request,
        429,
        { error: `Too many verification attempts. Please wait ${rl.retryAfterSec}s.` },
        { 'Retry-After': String(rl.retryAfterSec) }
      );
    }
    const parsed = await readJsonLimited(request);
    if (parsed.error) return jsonResponse(request, parsed.status, { error: parsed.error });
    const cleanEmail = String(parsed.data.email || '').trim().toLowerCase();
    const code = String(parsed.data.code || '').trim();

    if (!isValidEmail(cleanEmail) || !/^\d{6}$/.test(code)) {
      return jsonResponse(request, 400, {
        error: 'Enter your email and the 6-digit verification code.',
      });
    }

    const otpKey = `reset:${cleanEmail}`;
    const record = await db.getEmailOtp(otpKey);
    if (!record) {
      return jsonResponse(request, 400, {
        error: 'No active reset code found. Please request a new code.',
      });
    }
    if (new Date(record.expires_at).getTime() < Date.now()) {
      await db.deleteEmailOtp(otpKey);
      return jsonResponse(request, 400, {
        error: 'Reset code expired. Please request a new code.',
      });
    }
    if ((record.attempts || 0) >= 5) {
      await db.deleteEmailOtp(otpKey);
      return jsonResponse(request, 429, {
        error: 'Too many failed attempts. Please request a new reset code.',
      });
    }

    if (!verifyEmailOtpHash(otpKey, code, record.code_hash, secret)) {
      await db.incrementEmailOtpAttempts(otpKey);
      const remaining = Math.max(0, 4 - (record.attempts || 0));
      return jsonResponse(request, 400, {
        error: `Invalid verification code. ${remaining} attempt(s) remaining.`,
      });
    }

    const user = await db.findUserByIdentifier({ email: cleanEmail });
    if (!user || user.role === 'ADMIN') {
      await db.deleteEmailOtp(otpKey);
      return jsonResponse(request, 404, { error: 'Account unavailable for reset.' });
    }

    await db.deleteEmailOtp(otpKey);
    const resetToken = signSession(
      {
        purpose: 'pw_reset',
        userId: user.id,
        email: cleanEmail,
        pwv: getPasswordFingerprint(user.passwordHash),
      },
      secret,
      10 * 60 * 1000
    );
    return jsonResponse(request, 200, {
      success: true,
      email: cleanEmail,
      resetToken,
    });
  }

  if (method === 'POST' && pathname === '/api/auth/forgot-password/reset') {
    const rl = await db.checkRateLimit(`forgot_reset_ip:${clientIp}`, 10, 15 * 60 * 1000);
    if (!rl.allowed) {
      return jsonResponse(
        request,
        429,
        { error: `Too many password reset attempts. Please wait ${rl.retryAfterSec}s.` },
        { 'Retry-After': String(rl.retryAfterSec) }
      );
    }
    const parsed = await readJsonLimited(request);
    if (parsed.error) return jsonResponse(request, parsed.status, { error: parsed.error });
    const { resetToken, newPassword, confirmPassword } = parsed.data;
    const tokenData = verifySession(resetToken, secret);
    if (!tokenData || tokenData.purpose !== 'pw_reset' || !tokenData.userId || !tokenData.pwv) {
      return jsonResponse(request, 401, {
        error: 'Reset session expired or invalid. Please verify a fresh code.',
      });
    }
    if (String(newPassword || '') !== String(confirmPassword || '')) {
      return jsonResponse(request, 400, { error: 'New password and confirm password do not match.' });
    }
    const pwErr = validatePasswordStrength(newPassword, { isAdmin: false });
    if (pwErr) {
      return jsonResponse(request, 400, { error: pwErr });
    }

    const user = await db.getUserById(tokenData.userId);
    if (!user || user.role === 'ADMIN' || getPasswordFingerprint(user.passwordHash) !== tokenData.pwv) {
      return jsonResponse(request, 401, {
        error: 'Reset link already used or expired. Please request a new code.',
      });
    }

    const updated = await db.updateUserPassword(user.id, hashPassword(newPassword));
    if (!updated) {
      return jsonResponse(request, 500, { error: 'Could not update password.' });
    }
    await db.resetRateLimit(`login:${clientIp}:${(user.email || '').toLowerCase()}`);

    return jsonResponse(request, 200, {
      success: true,
      email: updated.email,
      message: 'Password updated successfully! Please Login with your new password.',
    });
  }

  if (method === 'POST' && pathname === '/api/auth/login') {
    const parsed = await readJsonLimited(request);
    if (parsed.error) return jsonResponse(request, parsed.status, { error: parsed.error });
    const { identifier, password } = parsed.data;
    if (!identifier || !password) {
      return jsonResponse(request, 400, { error: 'Email/phone and password are required.' });
    }
    const clean = String(identifier).trim();
    const idRl = await db.checkRateLimit(`login:${clientIp}:${clean.toLowerCase()}`, 8, 15 * 60 * 1000);
    const ipRl = await db.checkRateLimit(`login_ip:${clientIp}`, 25, 15 * 60 * 1000);
    if (!idRl.allowed || !ipRl.allowed) {
      const waitSec = Math.max(idRl.retryAfterSec || 0, ipRl.retryAfterSec || 0, 60);
      return jsonResponse(
        request,
        429,
        { error: `Too many login attempts. Please wait ${waitSec}s and try again.` },
        { 'Retry-After': String(waitSec) }
      );
    }

    const cleanEmail = clean.includes('@') ? clean.toLowerCase() : '';
    const cleanPhone = !clean.includes('@') ? normalizePhone(clean) : '';
    const user = await db.findUserByIdentifier({ email: cleanEmail, phone: cleanPhone, raw: clean });
    if (!user || !verifyPassword(password, user.passwordHash)) {
      return jsonResponse(request, 401, { error: 'Invalid credentials. Please try again.' });
    }
    await db.resetRateLimit(`login:${clientIp}:${clean.toLowerCase()}`);

    const token = signSession(
      {
        userId: user.id,
        role: user.role,
        name: user.name,
        pwv: getPasswordFingerprint(user.passwordHash),
      },
      secret
    );
    return jsonResponse(
      request,
      200,
      { success: true, user: sanitizeUser(user) },
      { 'Set-Cookie': buildSessionCookie(token, undefined, crossSite, isHttps) }
    );
  }

  if (method === 'POST' && pathname === '/api/auth/logout') {
    return jsonResponse(
      request,
      200,
      { success: true },
      { 'Set-Cookie': buildSessionCookie('', 0, crossSite, isHttps) }
    );
  }

  if (method === 'GET' && pathname === '/api/auth/me') {
    const user = await getVerifiedSessionUser(request, env, db);
    if (!user) {
      return jsonResponse(request, 200, { authenticated: false, user: null, orders: [] });
    }
    const userOrders = await db.getUserOrders(user);
    return jsonResponse(request, 200, {
      authenticated: true,
      user: sanitizeUser(user),
      orders: userOrders,
    });
  }

  if (pathname.startsWith('/api/admin/')) {
    const authUser = await getVerifiedSessionUser(request, env, db);
    if (!authUser || authUser.role !== 'ADMIN') {
      return jsonResponse(request, 403, { error: 'Forbidden. Admin login required.' });
    }

    if (method === 'GET' && pathname === '/api/admin/overview') {
      const [orders, products] = await Promise.all([db.getAllOrders(), db.getProducts()]);
      const totalRevenue = orders
        .filter((o) => o.status !== 'Cancelled')
        .reduce((sum, o) => sum + o.total, 0);
      const pendingCod = orders.filter(
        (o) => o.status !== 'Delivered' && o.status !== 'Cancelled'
      ).length;
      return jsonResponse(request, 200, {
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
      const parsed = await readJsonLimited(request);
      if (parsed.error) return jsonResponse(request, parsed.status, { error: parsed.error });
      const { status } = parsed.data;
      if (!ORDER_STATUSES.includes(status)) {
        return jsonResponse(request, 400, { error: 'Invalid status value.' });
      }
      const order = await db.updateOrderStatus(orderId, status);
      if (!order) return jsonResponse(request, 404, { error: 'Order not found.' });
      return jsonResponse(request, 200, { success: true, order });
    }

    if (method === 'PATCH' && pathname.match(/^\/api\/admin\/products\/[^/]+\/stock$/)) {
      const productId = decodeURIComponent(pathname.split('/')[4]);
      const parsed = await readJsonLimited(request);
      if (parsed.error) return jsonResponse(request, parsed.status, { error: parsed.error });
      const { stock } = parsed.data;
      const parsedStock = parseInt(stock, 10);
      if (Number.isNaN(parsedStock) || parsedStock < 0) {
        return jsonResponse(request, 400, { error: 'Stock must be a non-negative integer.' });
      }
      const product = await db.updateProductStock(productId, parsedStock);
      if (!product) return jsonResponse(request, 404, { error: 'Product not found.' });
      return jsonResponse(request, 200, { success: true, product });
    }

    if (method === 'POST' && pathname === '/api/admin/change-password') {
      const parsed = await readJsonLimited(request);
      if (parsed.error) return jsonResponse(request, parsed.status, { error: parsed.error });
      const { currentPassword, newPassword } = parsed.data;
      if (!currentPassword || !verifyPassword(currentPassword, authUser.passwordHash)) {
        return jsonResponse(request, 401, { error: 'Current password is incorrect.' });
      }
      const pwErr = validatePasswordStrength(newPassword, { isAdmin: true });
      if (pwErr) {
        return jsonResponse(request, 400, { error: pwErr });
      }
      const updated = await db.updateUserPassword(authUser.id, hashPassword(newPassword));
      if (!updated) {
        return jsonResponse(request, 500, { error: 'Failed to update password.' });
      }
      const freshToken = signSession(
        {
          userId: updated.id,
          role: updated.role,
          name: updated.name,
          pwv: getPasswordFingerprint(updated.passwordHash),
        },
        secret
      );
      return jsonResponse(
        request,
        200,
        { success: true, message: 'Admin password updated and prior sessions revoked.' },
        { 'Set-Cookie': buildSessionCookie(freshToken, undefined, crossSite, isHttps) }
      );
    }
  }

  return jsonResponse(request, 404, { error: 'Endpoint not found' });
}

export default {
  async fetch(request, env) {
    const url = new URL(request.url);
    const isHttps = url.protocol === 'https:';
    if (request.method.toUpperCase() === 'OPTIONS' && url.pathname.startsWith('/api/')) {
      return new Response(null, {
        status: 204,
        headers: {
          ...getSecurityHeaders({ isHttps, isHtml: false }),
          ...getCorsHeaders(request),
        },
      });
    }

    if (url.pathname.startsWith('/api/')) {
      try {
        return await handleApiRequest(request, env, url);
      } catch (err) {
        console.error('[KONGPOSH WORKER ERROR]', err);
        return jsonResponse(request, 500, { error: 'Internal server error' });
      }
    }

    if (env.ASSETS) {
      const assetRes = await env.ASSETS.fetch(request);
      const headers = new Headers(assetRes.headers);
      const ctype = headers.get('content-type') || '';
      const isHtml =
        ctype.includes('text/html') ||
        url.pathname === '/' ||
        url.pathname.endsWith('.html') ||
        url.pathname === '/admin';
      const secHeaders = getSecurityHeaders({ isHttps, isHtml });
      Object.entries(secHeaders).forEach(([k, v]) => headers.set(k, v));
      return new Response(assetRes.body, {
        status: assetRes.status,
        statusText: assetRes.statusText,
        headers,
      });
    }
    return new Response('Assets binding missing', {
      status: 500,
      headers: getSecurityHeaders({ isHttps, isHtml: false }),
    });
  },
};
