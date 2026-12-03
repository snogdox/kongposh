const crypto = require('node:crypto');

const COOKIE_NAME = 'kongposh_session';
const ORDER_STATUSES = [
  'Confirmed',
  'GI Inspected',
  'Dispatched',
  'Out for Delivery',
  'Delivered',
  'Cancelled',
];

const DEFAULT_PRODUCTS = [
  {
    id: 'grand-saffron-reserve',
    category: 'saffron',
    categoryLabel: 'Saffron & Spices',
    badge: 'Royal Reserve',
    title: 'Grand Saffron Reserve',
    subtitle: '5g Pampore Mongra Grade A1',
    origin: 'Pampore Karewa Highlands, Kashmir (GI Tag #214)',
    description:
      'Deep crimson hand-plucked stigmas sealed in a royal brass and sapphire-enamel coffer.',
    image:
      'https://lh3.googleusercontent.com/aida/ALJJyrBOvOek2yFMugIrv5cTfeprflyVfNbEs29KSkZDIbgQN_zeto4gxM0ht7lzoYhT4oLzFn7M5oNDmz2FOHdtgBfeVF-lv_7NAqXN0TcNJSufG6uAxM18dbj0ymVk4Op49TOn6E3uqtcSBx_4ZwuI4oXC9ImzjkJ9RzrgQzTNUq1cZhbECO3tG4BxFU5kR0mWwMGMaCMVtn546tfCrktnV2YqyGgNTIxSNJH8HbaVSynPosbonDgR6t-QfSBTvT6uPA',
    gstRate: 5,
    stock: 42,
    variants: [{ label: '5g Reserve Tin', price: 2450 }],
    defaultVariant: '5g Reserve Tin',
  },
  {
    id: 'kani-pashmina',
    category: 'textiles',
    categoryLabel: 'Pashmina & Stoles',
    badge: 'Heirloom Weave',
    title: 'Kani Pashmina',
    subtitle: 'Pure Changthangi Cashmere',
    origin: 'Kanihama & Srinagar Karkhanas, Kashmir',
    description:
      'Loom-woven with wooden kani bobbins in jewel-toned sapphire, crimson, and saffron paisley.',
    image:
      'https://lh3.googleusercontent.com/aida/ALJJyrBwQYWQzTBseP2g0502PGHHIcuALpr3807gPtG8EX6MXfK0UQMFjxQj2OuJ3q7B_hZks6Z6iKZlA0uhPMnx0uATl4ng4q1zJ0UkP2Vb7B5Gt1cdwh_-k0LVTaUhQXI5Upb35KV_kzlHhImJIxE8Mo_3BATuIq77tXg3ufst9HdWchht4MPJqSiua-IAWXwijr5odglT95jmgzRGARp7YENXbAznsZE2JPBMctvZQ7GBNGv4j26nQtWKQInMUVU',
    gstRate: 5,
    stock: 9,
    variants: [{ label: '200×70 cm', price: 18900 }],
    defaultVariant: '200×70 cm',
  },
  {
    id: 'shahi-saffron-kahwa',
    category: 'teas',
    categoryLabel: 'Kahwa & Honey',
    badge: 'GI Certified',
    title: 'Shahi Saffron Kahwa',
    subtitle: '150g Copper Caddy (40 Cups)',
    origin: 'Pampore & Srinagar Tea Atelier, Kashmir',
    description:
      'Whole green tea leaves blended with Pampore saffron, crushed cardamom, and Damascus rose petals.',
    image:
      'https://lh3.googleusercontent.com/aida/ALJJyrDWHmosCisJl53BPCD-5vwFDv7hsnHVyVUGYlO0eJtmOfBBAln7vYzbV-kqFU-gmHYmcBaSLj3urMj3yhyzU4jVxtQywA_jka3vhPZMvRe_xKL6GphIjoCfDA0XZvKzIgs7z8xvMV96SaKS8kB5h_IYaSNUPjhuN4W4Urx77szT7HB6nRcA9NXY-g0jC5m5qTZwH_qaoEBl6IGgcYFC2Ju9y5vdzuzDMFH0NA52YmHXmczrR23RV7x58Q',
    gstRate: 5,
    stock: 56,
    variants: [{ label: '150g Caddy', price: 890 }],
    defaultVariant: '150g Caddy',
  },
  {
    id: 'chinar-lacquer-vase',
    category: 'crafts',
    categoryLabel: 'Royal Crafts',
    badge: 'Artisan Guild',
    title: 'Chinar Lacquer Vase',
    subtitle: '10-Inch 24k Gold Leaf Finish',
    origin: 'Srinagar Naqqash Atelier, Kashmir',
    description:
      'Hand-painted by master naqqash artisans in vibrant sapphire, emerald, and crimson motifs.',
    image:
      'https://lh3.googleusercontent.com/aida/ALJJyrDDo5U-79S_W8Se9k4yTYkOL1aFen5ucih7vEoYpkC_hVmP56HcUs2tf76uQr658PdCrwv6gizXR4TuGwUq5VlIZrotwV3ELkwiG8Uh9jA5qNRk-w_4_-3FwYmWHKcrwoVnCSwKuw65lWDnHfjIfEPnVZWIJEH0O2ewa2-urBNLERDUI_iwchYWcmndJHbPrSSt_eTbXefYfB-VsBAUS1XYJMJIjbodUSMK4qp5U5B_NnuaPy_J9ff2vrSOjbKpDg',
    gstRate: 12,
    stock: 14,
    variants: [{ label: '10-Inch', price: 4600 }],
    defaultVariant: '10-Inch',
  },
  {
    id: 'saffron-acacia-honey',
    category: 'teas',
    categoryLabel: 'Kahwa & Honey',
    badge: 'Pure Harvest',
    title: 'Saffron Acacia Honey',
    subtitle: '350g Faceted Crystal Jar',
    origin: 'Pulwama & Himalayan Foothills, Kashmir',
    description:
      'Raw Himalayan white acacia nectar steeped with whole Mongra saffron threads for 30 days.',
    image:
      'https://lh3.googleusercontent.com/aida/ALJJyrCLKl1wO4uB0mklnnL2ZTLhrBjj_u51tgCpgchiGqaQsI63sWuy8UrdyOD33NMrZ48r4peQc96m2qBC-zBCWfa0hlAxBs7MYDYdQghrOf0KKX9TOTDW5LRvThAxsRuy8pzLP4KQZ4Ekp_OTWJjStx72Uln4FReyX_K8iVL1dVgoNuLG5robX4l6AduOrpMvuzDAM97_-j5zdVCeLjF49gSpt44VMXFH6MEak7hMUjUH9piwbYZXIKQoTUds',
    gstRate: 5,
    stock: 38,
    variants: [{ label: '350g Jar', price: 1250 }],
    defaultVariant: '350g Jar',
  },
  {
    id: 'walnut-brass-coffer',
    category: 'crafts',
    categoryLabel: 'Royal Crafts',
    badge: 'Festive Coffer',
    title: 'Walnut Brass Coffer',
    subtitle: '500g Mamra Almonds & Walnuts',
    origin: 'Srinagar & Pulwama Heritage Guild, Kashmir',
    description:
      'Hand-carved Kashmiri walnut wood box lined with crimson velvet and filled with orchard harvests.',
    image:
      'https://lh3.googleusercontent.com/aida/ALJJyrAUOZ8-qM80o6v3HTBuqZTlzVzegsi3031olPmwJYPNOlfPwysmzV7yQ2iM4wSh6rvkhNB7j7fiq_VGpB-oKXc3P-Z2_5jz48_ANTHejZPRtj7wJ4rwUPBDJmINAu56Ff8du4hdubwDZfoXnH7cePOG80OK5l2pIIUpZ_oszKJy4pK_XKOxLPcC6V2hCEIVaHXtDD4fE47pZ4VxXiv45-YO0jPhJ0q_14IABOKuN1Dzjd5EWeWZXChQqO8',
    gstRate: 12,
    stock: 24,
    variants: [{ label: '500g Coffer', price: 3850 }],
    defaultVariant: '500g Coffer',
  },
];

const DEFAULT_BATCHES = [
  {
    code: 'KP-2026-PMP09',
    product: 'Grand Saffron Reserve',
    origin: 'Pampore Karewa, Pulwama (GI Tag #214)',
    harvest: 'Autumn 2026',
    labReport: 'ISO 3632 Grade I • Crocin: 268 • Picrocrocin: 96 • Safranal: 41',
    verified: true,
  },
  {
    code: 'PK-24',
    product: 'Grand Saffron Reserve',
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
    product: 'Kani Pashmina',
    origin: 'Kanihama Craft Guild, Srinagar (GI #119)',
    harvest: 'Winter Loom Batch 2026',
    labReport: '100% Pure Changthangi Cashmere • 14.2 Micron Certified',
    verified: true,
  },
];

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

function filterProducts(products, { q = '', category = 'all' } = {}) {
  const cleanQ = String(q).trim().toLowerCase();
  const cleanCat = String(category || 'all').trim().toLowerCase();
  return products.filter((p) => {
    if (cleanCat && cleanCat !== 'all' && p.category.toLowerCase() !== cleanCat) {
      return false;
    }
    if (cleanQ) {
      return (
        p.title.toLowerCase().includes(cleanQ) ||
        p.subtitle.toLowerCase().includes(cleanQ) ||
        p.categoryLabel.toLowerCase().includes(cleanQ) ||
        p.origin.toLowerCase().includes(cleanQ)
      );
    }
    return true;
  });
}

function validateAndBuildOrder(body, products, sessionUserId = null) {
  const { customer, items, paymentMethod } = body || {};
  if (
    !customer ||
    !customer.name ||
    !customer.phone ||
    !customer.address ||
    !customer.city ||
    !customer.pin
  ) {
    return {
      error: 'Complete shipping details (name, phone, address, city, 6-digit PIN) are required.',
      status: 400,
    };
  }
  if (!/^\d{6}$/.test(String(customer.pin).trim())) {
    return { error: 'Please enter a valid 6-digit Indian PIN code.', status: 400 };
  }
  if (!Array.isArray(items) || items.length === 0) {
    return { error: 'Your shopping bag is empty.', status: 400 };
  }

  const verifiedItems = [];
  let subtotal = 0;
  let totalGstIncluded = 0;

  for (const reqItem of items) {
    const product = products.find((p) => p.id === reqItem.productId);
    if (!product) {
      return { error: `Unknown product: ${reqItem.productId}`, status: 400 };
    }
    const variant =
      product.variants.find((v) => v.label === reqItem.variant) || product.variants[0];
    const qty = Math.max(1, Math.min(20, parseInt(reqItem.qty, 10) || 1));

    if (product.stock < qty) {
      return {
        error: `Insufficient stock for ${product.title}. Only ${product.stock} remaining.`,
        status: 400,
      };
    }

    const lineTotal = variant.price * qty;
    const gstRate = product.gstRate || 5;
    const gstPart = Math.round(lineTotal - lineTotal / (1 + gstRate / 100));

    subtotal += lineTotal;
    totalGstIncluded += gstPart;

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

  const now = new Date();
  const formattedDate = now.toLocaleDateString('en-IN', {
    day: 'numeric',
    month: 'short',
    year: 'numeric',
  });

  return {
    order: {
      orderId: `KPG-2026-${crypto.randomInt(1000, 9999)}`,
      userId: sessionUserId,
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
    },
  };
}

function hashPassword(password) {
  const salt = crypto.randomBytes(16).toString('hex');
  const derived = crypto.scryptSync(String(password), salt, 64).toString('hex');
  return `${salt}:${derived}`;
}

function verifyPassword(password, storedHash) {
  if (!storedHash || !storedHash.includes(':')) return false;
  const [salt, key] = storedHash.split(':');
  const keyBuffer = Buffer.from(key, 'hex');
  const derivedBuffer = crypto.scryptSync(String(password), salt, 64);
  if (keyBuffer.length !== derivedBuffer.length) return false;
  return crypto.timingSafeEqual(keyBuffer, derivedBuffer);
}

function signSession(payload, secret) {
  const data = {
    ...payload,
    exp: Date.now() + 30 * 24 * 60 * 60 * 1000,
  };
  const encoded = Buffer.from(JSON.stringify(data)).toString('base64url');
  const sig = crypto.createHmac('sha256', secret).update(encoded).digest('base64url');
  return `${encoded}.${sig}`;
}

function verifySession(token, secret) {
  if (!token || typeof token !== 'string' || !token.includes('.')) return null;
  const [encoded, sig] = token.split('.');
  const expectedSig = crypto.createHmac('sha256', secret).update(encoded).digest('base64url');
  const sigBuf = Buffer.from(sig);
  const expectedBuf = Buffer.from(expectedSig);
  if (sigBuf.length !== expectedBuf.length) return null;
  if (!crypto.timingSafeEqual(sigBuf, expectedBuf)) return null;
  try {
    const parsed = JSON.parse(Buffer.from(encoded, 'base64url').toString('utf8'));
    if (!parsed.exp || parsed.exp < Date.now()) return null;
    return parsed;
  } catch {
    return null;
  }
}

function parseCookieHeader(cookieHeader) {
  const cookies = {};
  (cookieHeader || '').split(';').forEach((part) => {
    const idx = part.indexOf('=');
    if (idx > -1) {
      const key = part.slice(0, idx).trim();
      const val = decodeURIComponent(part.slice(idx + 1).trim());
      cookies[key] = val;
    }
  });
  return cookies;
}

function buildSessionCookie(token, maxAgeSeconds = 30 * 24 * 60 * 60, crossSiteHttps = false) {
  const sameSite = crossSiteHttps ? 'SameSite=None; Secure' : 'SameSite=Lax';
  return `${COOKIE_NAME}=${encodeURIComponent(token)}; HttpOnly; ${sameSite}; Path=/; Max-Age=${maxAgeSeconds}`;
}

module.exports = {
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
};
