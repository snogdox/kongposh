const fs = require('fs');
const path = require('path');

const ROOT = path.join(__dirname, '..');
const DIST = path.join(ROOT, 'dist');

fs.rmSync(DIST, { recursive: true, force: true });
fs.mkdirSync(DIST, { recursive: true });

fs.copyFileSync(
  path.join(ROOT, 'kongposh_storefront.html'),
  path.join(DIST, 'index.html')
);
fs.copyFileSync(
  path.join(ROOT, 'kongposh_storefront.html'),
  path.join(DIST, 'kongposh_storefront.html')
);
fs.copyFileSync(
  path.join(ROOT, 'admin.html'),
  path.join(DIST, 'admin.html')
);

const assetsDir = path.join(ROOT, 'assets');
if (fs.existsSync(assetsDir)) {
  fs.cpSync(assetsDir, path.join(DIST, 'assets'), { recursive: true });
}

console.log('Built static Cloudflare assets in ./dist');
