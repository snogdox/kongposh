-- ============================================================================
-- KONGPOSH HERITAGE STOREFRONT — SUPABASE POSTGRESQL SCHEMA & SEED
-- Paste and run this once in your Supabase Dashboard -> SQL Editor (Free Tier)
-- ============================================================================

CREATE EXTENSION IF NOT EXISTS "uuid-ossp";

-- 1. PRODUCTS TABLE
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

-- 2. GI AUTHENTICITY BATCH REGISTRY
CREATE TABLE IF NOT EXISTS public.kongposh_batches (
  code TEXT PRIMARY KEY,
  product TEXT NOT NULL,
  origin TEXT NOT NULL,
  harvest TEXT NOT NULL,
  lab_report TEXT NOT NULL,
  verified BOOLEAN NOT NULL DEFAULT TRUE,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

-- 3. USERS & PATRON ACCOUNTS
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

ALTER TABLE public.kongposh_users
  ADD COLUMN IF NOT EXISTS email_verified BOOLEAN NOT NULL DEFAULT FALSE;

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

CREATE INDEX IF NOT EXISTS idx_kongposh_users_email ON public.kongposh_users (email);
CREATE INDEX IF NOT EXISTS idx_kongposh_users_phone ON public.kongposh_users (phone);

-- 4. ORDERS TABLE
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
);

CREATE INDEX IF NOT EXISTS idx_kongposh_orders_user_id ON public.kongposh_orders (user_id);
CREATE INDEX IF NOT EXISTS idx_kongposh_orders_created_at ON public.kongposh_orders (created_at DESC);
CREATE INDEX IF NOT EXISTS idx_kongposh_orders_upper_id ON public.kongposh_orders (UPPER(order_id));
CREATE INDEX IF NOT EXISTS idx_kongposh_batches_upper_code ON public.kongposh_batches (UPPER(code));

-- 5. ROW LEVEL SECURITY (RLS)
ALTER TABLE public.kongposh_products ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.kongposh_batches ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.kongposh_users ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.kongposh_orders ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.kongposh_email_otps ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.kongposh_rate_limits ENABLE ROW LEVEL SECURITY;

-- Public read access for products & GI batches
DROP POLICY IF EXISTS "Public read products" ON public.kongposh_products;
CREATE POLICY "Public read products" ON public.kongposh_products
  FOR SELECT USING (true);

DROP POLICY IF EXISTS "Public read batches" ON public.kongposh_batches;
CREATE POLICY "Public read batches" ON public.kongposh_batches
  FOR SELECT USING (true);

-- Note: kongposh_users and kongposh_orders are accessed securely via your Node.js server
-- using SUPABASE_SERVICE_ROLE_KEY (never exposed to browser clients).

-- 6. SEED INITIAL KONGPOSH ROYAL CATALOG & GI BATCHES
INSERT INTO public.kongposh_products (
  id, category, category_label, badge, title, subtitle, origin, description, image, gst_rate, stock, variants, default_variant
) VALUES
(
  'grand-saffron-reserve',
  'saffron',
  'Saffron & Spices',
  'Royal Reserve',
  'Grand Saffron Reserve',
  '5g Pampore Mongra Grade A1',
  'Pampore Karewa Highlands, Kashmir (GI Tag #214)',
  'Deep crimson hand-plucked stigmas sealed in a royal brass and sapphire-enamel coffer.',
  'https://lh3.googleusercontent.com/aida/ALJJyrBOvOek2yFMugIrv5cTfeprflyVfNbEs29KSkZDIbgQN_zeto4gxM0ht7lzoYhT4oLzFn7M5oNDmz2FOHdtgBfeVF-lv_7NAqXN0TcNJSufG6uAxM18dbj0ymVk4Op49TOn6E3uqtcSBx_4ZwuI4oXC9ImzjkJ9RzrgQzTNUq1cZhbECO3tG4BxFU5kR0mWwMGMaCMVtn546tfCrktnV2YqyGgNTIxSNJH8HbaVSynPosbonDgR6t-QfSBTvT6uPA',
  5,
  42,
  '[{"label":"5g Reserve Tin","price":2450}]'::jsonb,
  '5g Reserve Tin'
),
(
  'kani-pashmina',
  'textiles',
  'Pashmina & Stoles',
  'Heirloom Weave',
  'Kani Pashmina',
  'Pure Changthangi Cashmere',
  'Kanihama & Srinagar Karkhanas, Kashmir',
  'Loom-woven with wooden kani bobbins in jewel-toned sapphire, crimson, and saffron paisley.',
  'https://lh3.googleusercontent.com/aida/ALJJyrBwQYWQzTBseP2g0502PGHHIcuALpr3807gPtG8EX6MXfK0UQMFjxQj2OuJ3q7B_hZks6Z6iKZlA0uhPMnx0uATl4ng4q1zJ0UkP2Vb7B5Gt1cdwh_-k0LVTaUhQXI5Upb35KV_kzlHhImJIxE8Mo_3BATuIq77tXg3ufst9HdWchht4MPJqSiua-IAWXwijr5odglT95jmgzRGARp7YENXbAznsZE2JPBMctvZQ7GBNGv4j26nQtWKQInMUVU',
  5,
  9,
  '[{"label":"200×70 cm","price":18900}]'::jsonb,
  '200×70 cm'
),
(
  'shahi-saffron-kahwa',
  'teas',
  'Kahwa & Honey',
  'GI Certified',
  'Shahi Saffron Kahwa',
  '150g Copper Caddy (40 Cups)',
  'Pampore & Srinagar Tea Atelier, Kashmir',
  'Whole green tea leaves blended with Pampore saffron, crushed cardamom, and Damascus rose petals.',
  'https://lh3.googleusercontent.com/aida/ALJJyrDWHmosCisJl53BPCD-5vwFDv7hsnHVyVUGYlO0eJtmOfBBAln7vYzbV-kqFU-gmHYmcBaSLj3urMj3yhyzU4jVxtQywA_jka3vhPZMvRe_xKL6GphIjoCfDA0XZvKzIgs7z8xvMV96SaKS8kB5h_IYaSNUPjhuN4W4Urx77szT7HB6nRcA9NXY-g0jC5m5qTZwH_qaoEBl6IGgcYFC2Ju9y5vdzuzDMFH0NA52YmHXmczrR23RV7x58Q',
  5,
  56,
  '[{"label":"150g Caddy","price":890}]'::jsonb,
  '150g Caddy'
),
(
  'chinar-lacquer-vase',
  'crafts',
  'Royal Crafts',
  'Artisan Guild',
  'Chinar Lacquer Vase',
  '10-Inch 24k Gold Leaf Finish',
  'Srinagar Naqqash Atelier, Kashmir',
  'Hand-painted by master naqqash artisans in vibrant sapphire, emerald, and crimson motifs.',
  'https://lh3.googleusercontent.com/aida/ALJJyrDDo5U-79S_W8Se9k4yTYkOL1aFen5ucih7vEoYpkC_hVmP56HcUs2tf76uQr658PdCrwv6gizXR4TuGwUq5VlIZrotwV3ELkwiG8Uh9jA5qNRk-w_4_-3FwYmWHKcrwoVnCSwKuw65lWDnHfjIfEPnVZWIJEH0O2ewa2-urBNLERDUI_iwchYWcmndJHbPrSSt_eTbXefYfB-VsBAUS1XYJMJIjbodUSMK4qp5U5B_NnuaPy_J9ff2vrSOjbKpDg',
  12,
  14,
  '[{"label":"10-Inch","price":4600}]'::jsonb,
  '10-Inch'
),
(
  'saffron-acacia-honey',
  'teas',
  'Kahwa & Honey',
  'Pure Harvest',
  'Saffron Acacia Honey',
  '350g Faceted Crystal Jar',
  'Pulwama & Himalayan Foothills, Kashmir',
  'Raw Himalayan white acacia nectar steeped with whole Mongra saffron threads for 30 days.',
  'https://lh3.googleusercontent.com/aida/ALJJyrCLKl1wO4uB0mklnnL2ZTLhrBjj_u51tgCpgchiGqaQsI63sWuy8UrdyOD33NMrZ48r4peQc96m2qBC-zBCWfa0hlAxBs7MYDYdQghrOf0KKX9TOTDW5LRvThAxsRuy8pzLP4KQZ4Ekp_OTWJjStx72Uln4FReyX_K8iVL1dVgoNuLG5robX4l6AduOrpMvuzDAM97_-j5zdVCeLjF49gSpt44VMXFH6MEak7hMUjUH9piwbYZXIKQoTUds',
  5,
  38,
  '[{"label":"350g Jar","price":1250}]'::jsonb,
  '350g Jar'
),
(
  'walnut-brass-coffer',
  'crafts',
  'Royal Crafts',
  'Festive Coffer',
  'Walnut Brass Coffer',
  '500g Mamra Almonds & Walnuts',
  'Srinagar & Pulwama Heritage Guild, Kashmir',
  'Hand-carved Kashmiri walnut wood box lined with crimson velvet and filled with orchard harvests.',
  'https://lh3.googleusercontent.com/aida/ALJJyrAUOZ8-qM80o6v3HTBuqZTlzVzegsi3031olPmwJYPNOlfPwysmzV7yQ2iM4wSh6rvkhNB7j7fiq_VGpB-oKXc3P-Z2_5jz48_ANTHejZPRtj7wJ4rwUPBDJmINAu56Ff8du4hdubwDZfoXnH7cePOG80OK5l2pIIUpZ_oszKJy4pK_XKOxLPcC6V2hCEIVaHXtDD4fE47pZ4VxXiv45-YO0jPhJ0q_14IABOKuN1Dzjd5EWeWZXChQqO8',
  12,
  24,
  '[{"label":"500g Coffer","price":3850}]'::jsonb,
  '500g Coffer'
)
ON CONFLICT (id) DO NOTHING;

INSERT INTO public.kongposh_batches (code, product, origin, harvest, lab_report, verified) VALUES
('KP-2026-PMP09', 'Grand Saffron Reserve', 'Pampore Karewa, Pulwama (GI Tag #214)', 'Autumn 2026', 'ISO 3632 Grade I • Crocin: 268 • Picrocrocin: 96 • Safranal: 41', TRUE),
('PK-24', 'Grand Saffron Reserve', 'Pampore Karewa, Pulwama (GI Tag #214)', 'Autumn 2026', 'ISO 3632 Grade I • Crocin: 268 • Picrocrocin: 96 • Safranal: 41', TRUE),
('KP-24', 'Pampore Saffron Reserve', 'Lethpora, Pampore (GI Tag #214)', 'Autumn 2026', 'ISO 3632 Grade I • Crocin: 264', TRUE),
('KP-SHAWL-09', 'Kani Pashmina', 'Kanihama Craft Guild, Srinagar (GI #119)', 'Winter Loom Batch 2026', '100% Pure Changthangi Cashmere • 14.2 Micron Certified', TRUE)
ON CONFLICT (code) DO NOTHING;
