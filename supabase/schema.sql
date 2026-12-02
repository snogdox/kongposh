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
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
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

-- 5. ROW LEVEL SECURITY (RLS)
ALTER TABLE public.kongposh_products ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.kongposh_batches ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.kongposh_users ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.kongposh_orders ENABLE ROW LEVEL SECURITY;

-- Public read access for products & GI batches
DROP POLICY IF EXISTS "Public read products" ON public.kongposh_products;
CREATE POLICY "Public read products" ON public.kongposh_products
  FOR SELECT USING (true);

DROP POLICY IF EXISTS "Public read batches" ON public.kongposh_batches;
CREATE POLICY "Public read batches" ON public.kongposh_batches
  FOR SELECT USING (true);

-- Note: kongposh_users and kongposh_orders are accessed securely via your Node.js server
-- using SUPABASE_SERVICE_ROLE_KEY (never exposed to browser clients).

-- 6. SEED INITIAL KONGPOSH HERITAGE CATALOG & GI BATCHES
INSERT INTO public.kongposh_products (
  id, category, category_label, badge, title, subtitle, origin, description, image, gst_rate, stock, variants, default_variant
) VALUES
(
  'saffron-mongra',
  'saffron',
  'Pampore Saffron',
  'GI Certified • Batch #PK-24',
  'Grade A1 Pampore Mongra Saffron',
  'Pure crimson stigmas, ISO 3632 crocin-verified, hand-harvested in Pampore.',
  'Pampore Karewa Highlands, Kashmir (GI Tag #214)',
  'Harvested at dawn during the brief October bloom in Pampore. Only the deep crimson top stigmas (Mongra) are separated, lab-verified for high crocin (>260 coloring strength), picrocrocin, and safranal aroma.',
  'https://images.unsplash.com/photo-1564057779901-11451bfca03b?auto=format&fit=crop&w=1080&q=85',
  5,
  48,
  '[{"label":"1g","price":760},{"label":"2g","price":1450},{"label":"5g","price":3490}]'::jsonb,
  '2g'
),
(
  'kani-pashmina',
  'pashmina',
  'Kani & Pashmina',
  'GI Handloom',
  'Hand-Spun Kani Pashmina Stole',
  'Hand-spun Changthangi cashmere woven with wooden Kani bobbins in Srinagar.',
  'Kanihama & Srinagar Karkhanas, Kashmir',
  'Crafted from 14-micron Ladakhi Changthangi underfleece, spun by hand on a traditional yinder wheel and woven thread-by-thread using miniature wooden spools (kanis) over 4 months.',
  'https://upload.wikimedia.org/wikipedia/commons/2/27/Embroidered-pashmina-shawl.jpg',
  5,
  9,
  '[{"label":"200×70 cm","price":18500}]'::jsonb,
  '200×70 cm'
),
(
  'mamra-almonds',
  'dryfruits',
  'Kashmiri Mamra & Walnuts',
  'Single-Orchard',
  'Kashmiri Mamra Almonds',
  'Unbleached, oil-rich heirloom kernels from rain-fed Pulwama orchards.',
  'Pulwama & Shopian Orchards, Kashmir',
  'Naturally sweet, nutrient-dense Mamra kernels containing up to 45% natural almond oil. Sun-dried without bleaching or chemical polishing.',
  'https://images.unsplash.com/photo-1608797178974-15b35a64ede9?auto=format&fit=crop&w=900&q=85',
  5,
  64,
  '[{"label":"250g","price":890},{"label":"500g","price":1680}]'::jsonb,
  '250g'
),
(
  'walnut-tray',
  'woodwork',
  'Walnut Woodwork',
  'GI Walnut Craft',
  'Chinar-Carved Walnut Tray',
  'Seasoned Kashmir walnut, hand-chiseled in Srinagar.',
  'Srinagar Heritage Guild, Kashmir',
  'Carved from naturally seasoned Juglans regia walnut heartwood featuring traditional deep-relief Chinar leaf motifs, finished with natural beeswax.',
  'https://upload.wikimedia.org/wikipedia/commons/4/42/Walnut_wood_carving.jpg',
  12,
  15,
  '[{"label":"14×10 in","price":4200}]'::jsonb,
  '14×10 in'
)
ON CONFLICT (id) DO NOTHING;

INSERT INTO public.kongposh_batches (code, product, origin, harvest, lab_report, verified) VALUES
('PK-24', 'Grade A1 Pampore Mongra Saffron', 'Pampore Karewa, Pulwama (GI Tag #214)', 'Autumn 2026', 'ISO 3632 Grade I • Crocin: 268 • Picrocrocin: 96 • Safranal: 41', TRUE),
('KP-24', 'Pampore Saffron Reserve', 'Lethpora, Pampore (GI Tag #214)', 'Autumn 2026', 'ISO 3632 Grade I • Crocin: 264', TRUE),
('KP-SHAWL-09', 'Hand-Spun Kani Pashmina Stole', 'Kanihama Craft Guild, Srinagar (GI #119)', 'Winter Loom Batch 2026', '100% Pure Changthangi Cashmere • 14.2 Micron Certified', TRUE)
ON CONFLICT (code) DO NOTHING;
