const fs = require('fs');
const path = require('path');
const { loadEnv } = require('./env');
const { hashPassword } = require('./auth');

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
    products: [
      {
        id: 'saffron-mongra',
        category: 'saffron',
        categoryLabel: 'Pampore Saffron',
        badge: 'GI Certified • Batch #PK-24',
        title: 'Grade A1 Pampore Mongra Saffron',
        subtitle: 'Pure crimson stigmas, ISO 3632 crocin-verified, hand-harvested in Pampore.',
        origin: 'Pampore Karewa Highlands, Kashmir (GI Tag #214)',
        description:
          'Harvested at dawn during the brief October bloom in Pampore. Only the deep crimson top stigmas (Mongra) are separated, lab-verified for high crocin (>260 coloring strength), picrocrocin, and safranal aroma.',
        image:
          'https://images.unsplash.com/photo-1564057779901-11451bfca03b?auto=format&fit=crop&w=1080&q=85',
        gstRate: 5,
        stock: 48,
        variants: [
          { label: '1g', price: 760 },
          { label: '2g', price: 1450 },
          { label: '5g', price: 3490 },
        ],
        defaultVariant: '2g',
      },
      {
        id: 'kani-pashmina',
        category: 'pashmina',
        categoryLabel: 'Kani & Pashmina',
        badge: 'GI Handloom',
        title: 'Hand-Spun Kani Pashmina Stole',
        subtitle: 'Hand-spun Changthangi cashmere woven with wooden Kani bobbins in Srinagar.',
        origin: 'Kanihama & Srinagar Karkhanas, Kashmir',
        description:
          'Crafted from 14-micron Ladakhi Changthangi underfleece, spun by hand on a traditional yinder wheel and woven thread-by-thread using miniature wooden spools (kanis) over 4 months.',
        image:
          'https://upload.wikimedia.org/wikipedia/commons/2/27/Embroidered-pashmina-shawl.jpg',
        gstRate: 5,
        stock: 9,
        variants: [{ label: '200×70 cm', price: 18500 }],
        defaultVariant: '200×70 cm',
      },
      {
        id: 'mamra-almonds',
        category: 'dryfruits',
        categoryLabel: 'Kashmiri Mamra & Walnuts',
        badge: 'Single-Orchard',
        title: 'Kashmiri Mamra Almonds',
        subtitle: 'Unbleached, oil-rich heirloom kernels from rain-fed Pulwama orchards.',
        origin: 'Pulwama & Shopian Orchards, Kashmir',
        description:
          'Naturally sweet, nutrient-dense Mamra kernels containing up to 45% natural almond oil. Sun-dried without bleaching or chemical polishing.',
        image:
          'https://images.unsplash.com/photo-1608797178974-15b35a64ede9?auto=format&fit=crop&w=900&q=85',
        gstRate: 5,
        stock: 64,
        variants: [
          { label: '250g', price: 890 },
          { label: '500g', price: 1680 },
        ],
        defaultVariant: '250g',
      },
      {
        id: 'walnut-tray',
        category: 'woodwork',
        categoryLabel: 'Walnut Woodwork',
        badge: 'GI Walnut Craft',
        title: 'Chinar-Carved Walnut Tray',
        subtitle: 'Seasoned Kashmir walnut, hand-chiseled in Srinagar.',
        origin: 'Srinagar Heritage Guild, Kashmir',
        description:
          'Carved from naturally seasoned Juglans regia walnut heartwood featuring traditional deep-relief Chinar leaf motifs, finished with natural beeswax.',
        image:
          'https://upload.wikimedia.org/wikipedia/commons/4/42/Walnut_wood_carving.jpg',
        gstRate: 12,
        stock: 15,
        variants: [{ label: '14×10 in', price: 4200 }],
        defaultVariant: '14×10 in',
      },
    ],
    batches: [
      {
        code: 'PK-24',
        product: 'Grade A1 Pampore Mongra Saffron',
        origin: 'Pampore Karewa, Pulwama (GI Tag #214)',
        harvest: 'Autumn 2026',
        labReport: 'ISO 3632 Grade I • Crocin: 268 • Picrocrocin: 96 • Safranal: 41',
        verified: true,
      },
      {
        code: 'KP-24',
        product: 'Pampore Saffron Reserve',
        origin: 'Lethpora, Pampore (GI Tag #214)',
        harvest: 'Autumn 2026',
        labReport: 'ISO 3632 Grade I • Crocin: 264',
        verified: true,
      },
      {
        code: 'KP-SHAWL-09',
        product: 'Hand-Spun Kani Pashmina Stole',
        origin: 'Kanihama Craft Guild, Srinagar (GI #119)',
        harvest: 'Winter Loom Batch 2026',
        labReport: '100% Pure Changthangi Cashmere • 14.2 Micron Certified',
        verified: true,
      },
    ],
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
        createdAt: new Date().toISOString(),
      },
    ],
    orders: [],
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
        (id, name, email, phone, password_hash, role, address, city, pin)
       VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9)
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
    }),
  });
  return mapUserFromRow(rows[0]);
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
  createOrder,
  getOrderById,
  getUserOrders,
  getAllOrders,
  updateOrderStatus,
};
