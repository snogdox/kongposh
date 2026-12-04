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
  signSession,
  verifySession,
  parseCookieHeader,
  buildSessionCookie,
  isValidEmail,
  generateEmailOtp,
  hashEmailOtp,
  verifyEmailOtpHash,
  getEmailProvider,
  sendVerificationOtpEmail,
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
  const headers = {
    'Access-Control-Allow-Methods': 'GET, POST, PATCH, OPTIONS',
    'Access-Control-Allow-Headers': 'Content-Type',
  };
  if (origin) {
    headers['Access-Control-Allow-Origin'] = origin;
    headers['Access-Control-Allow-Credentials'] = 'true';
    headers['Vary'] = 'Origin';
  } else {
    headers['Access-Control-Allow-Origin'] = '*';
  }
  return headers;
}

function jsonResponse(request, statusCode, payload, extraHeaders = {}) {
  return new Response(JSON.stringify(payload), {
    status: statusCode,
    headers: {
      'Content-Type': 'application/json; charset=utf-8',
      'X-Content-Type-Options': 'nosniff',
      'Cache-Control': 'no-store',
      ...getCorsHeaders(request),
      ...extraHeaders,
    },
  });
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
  const cleanUrl = connStr.replace(/([?&])sslmode=[^&]*(&?)/i, (m, p1, p2) => (p2 ? p1 : ''));
  const useHyperdrive = Boolean(env.HYPERDRIVE && env.HYPERDRIVE.connectionString);
  const client = new Client({
    connectionString: cleanUrl,
    ssl: useHyperdrive ? undefined : { rejectUnauthorized: false },
  });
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
  const hasPg = Boolean(getDbConnectionString(env));
  const hasRest = getSupabaseRestConfig(env).enabled;
  const mode = hasPg ? 'postgres' : hasRest ? 'supabase' : 'unconfigured';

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
            params.push(email);
            clauses.push(`email = $${params.length}`);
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
  };
}

async function handleApiRequest(request, env, url) {
  const pathname = url.pathname;
  const method = request.method.toUpperCase();
  const db = getAdapter(env);
  const secret = getSessionSecret(env);
  const crossSite = isCrossSiteHttps(request, url);

  if (method === 'GET' && pathname === '/api/health') {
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
    const body = await request.json().catch(() => null);
    if (!body) return jsonResponse(request, 400, { error: 'Invalid JSON payload' });
    const products = await db.getProducts();
    const session = getSession(request, env);
    const built = validateAndBuildOrder(body, products, session ? session.userId : null);
    if (built.error) {
      return jsonResponse(request, built.status, { error: built.error });
    }
    if (!built.order.customer.email && session) {
      const acct = await db.getUserById(session.userId).catch(() => null);
      if (acct && acct.email) built.order.customer.email = acct.email;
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
    const orderId = (url.searchParams.get('orderId') || '').trim().toUpperCase();
    if (!orderId) return jsonResponse(request, 400, { error: 'Order ID is required' });
    const order = await db.getOrderById(orderId);
    if (!order) {
      return jsonResponse(request, 404, { error: `No order found with ID "${orderId}".` });
    }
    return jsonResponse(request, 200, {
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

  if (method === 'POST' && pathname === '/api/auth/register/request-otp') {
    const body = await request.json().catch(() => ({}));
    const { name, email, phone, password, address, city, pin } = body;
    const cleanEmail = String(email || '').trim().toLowerCase();
    const cleanPhone = phone ? normalizePhone(phone) : '';

    if (!name || !isValidEmail(cleanEmail) || !password) {
      return jsonResponse(request, 400, {
        error: 'Full name, a valid email address, and password are required.',
      });
    }
    if (String(password).length < 6) {
      return jsonResponse(request, 400, { error: 'Password must be at least 6 characters.' });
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
          'Email service is not configured yet. Set RESEND_API_KEY secret via Wrangler.',
      });
    }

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
      await sendVerificationOtpEmail(env, {
        toEmail: cleanEmail,
        toName: payload.name,
        code: otp,
      });
    } catch (err) {
      await db.deleteEmailOtp(cleanEmail).catch(() => {});
      return jsonResponse(request, 502, { error: err.message });
    }

    return jsonResponse(request, 200, {
      success: true,
      email: cleanEmail,
      expiresInSeconds: 600,
    });
  }

  if (method === 'POST' && pathname === '/api/auth/register/verify-otp') {
    const body = await request.json().catch(() => ({}));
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

    const token = signSession({ userId: newUser.id, role: newUser.role, name: newUser.name }, secret);
    return jsonResponse(
      request,
      201,
      { success: true, user: sanitizeUser(newUser) },
      { 'Set-Cookie': buildSessionCookie(token, undefined, crossSite) }
    );
  }

  if (method === 'POST' && pathname === '/api/auth/register') {
    return jsonResponse(request, 400, {
      error: 'Email verification is required. Please request and verify a 6-digit OTP first.',
    });
  }

  if (method === 'POST' && pathname === '/api/auth/login') {
    const body = await request.json().catch(() => ({}));
    const { identifier, password } = body;
    if (!identifier || !password) {
      return jsonResponse(request, 400, { error: 'Email/phone and password are required.' });
    }
    const clean = String(identifier).trim();
    const cleanEmail = clean.includes('@') ? clean.toLowerCase() : '';
    const cleanPhone = !clean.includes('@') ? normalizePhone(clean) : '';
    const user = await db.findUserByIdentifier({ email: cleanEmail, phone: cleanPhone, raw: clean });
    if (!user || !verifyPassword(password, user.passwordHash)) {
      return jsonResponse(request, 401, { error: 'Invalid credentials. Please try again.' });
    }
    const token = signSession({ userId: user.id, role: user.role, name: user.name }, secret);
    return jsonResponse(
      request,
      200,
      { success: true, user: sanitizeUser(user) },
      { 'Set-Cookie': buildSessionCookie(token, undefined, crossSite) }
    );
  }

  if (method === 'POST' && pathname === '/api/auth/logout') {
    return jsonResponse(
      request,
      200,
      { success: true },
      { 'Set-Cookie': buildSessionCookie('', 0, crossSite) }
    );
  }

  if (method === 'GET' && pathname === '/api/auth/me') {
    const session = getSession(request, env);
    if (!session) {
      return jsonResponse(request, 200, { authenticated: false, user: null, orders: [] });
    }
    const user = await db.getUserById(session.userId);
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
    const session = getSession(request, env);
    if (!session || session.role !== 'ADMIN') {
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
      const { status } = await request.json().catch(() => ({}));
      if (!ORDER_STATUSES.includes(status)) {
        return jsonResponse(request, 400, { error: 'Invalid status value.' });
      }
      const order = await db.updateOrderStatus(orderId, status);
      if (!order) return jsonResponse(request, 404, { error: 'Order not found.' });
      return jsonResponse(request, 200, { success: true, order });
    }

    if (method === 'PATCH' && pathname.match(/^\/api\/admin\/products\/[^/]+\/stock$/)) {
      const productId = decodeURIComponent(pathname.split('/')[4]);
      const { stock } = await request.json().catch(() => ({}));
      const parsedStock = parseInt(stock, 10);
      if (Number.isNaN(parsedStock) || parsedStock < 0) {
        return jsonResponse(request, 400, { error: 'Stock must be a non-negative integer.' });
      }
      const product = await db.updateProductStock(productId, parsedStock);
      if (!product) return jsonResponse(request, 404, { error: 'Product not found.' });
      return jsonResponse(request, 200, { success: true, product });
    }
  }

  return jsonResponse(request, 404, { error: 'Endpoint not found' });
}

export default {
  async fetch(request, env) {
    const url = new URL(request.url);
    if (request.method.toUpperCase() === 'OPTIONS' && url.pathname.startsWith('/api/')) {
      return new Response(null, { status: 204, headers: getCorsHeaders(request) });
    }

    if (url.pathname.startsWith('/api/')) {
      try {
        return await handleApiRequest(request, env, url);
      } catch (err) {
        return jsonResponse(request, 500, { error: err.message || 'Internal server error' });
      }
    }

    if (env.ASSETS) {
      return env.ASSETS.fetch(request);
    }
    return new Response('Assets binding missing', { status: 500 });
  },
};
