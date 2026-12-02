const fs = require('fs');
const path = require('path');
const { hashPassword } = require('./auth');

const DATA_DIR = path.join(__dirname, '..', 'data');
const DB_FILE = path.join(DATA_DIR, 'db.json');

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

function ensureDb() {
  if (!fs.existsSync(DATA_DIR)) {
    fs.mkdirSync(DATA_DIR, { recursive: true });
  }
  if (!fs.existsSync(DB_FILE)) {
    const initial = getDefaultData();
    fs.writeFileSync(DB_FILE, JSON.stringify(initial, null, 2), 'utf8');
    return initial;
  }
  const raw = fs.readFileSync(DB_FILE, 'utf8');
  return JSON.parse(raw);
}

function readDb() {
  return ensureDb();
}

function writeDb(data) {
  if (!fs.existsSync(DATA_DIR)) {
    fs.mkdirSync(DATA_DIR, { recursive: true });
  }
  const tmpFile = `${DB_FILE}.tmp`;
  fs.writeFileSync(tmpFile, JSON.stringify(data, null, 2), 'utf8');
  fs.renameSync(tmpFile, DB_FILE);
}

module.exports = {
  readDb,
  writeDb,
  DB_FILE,
};
