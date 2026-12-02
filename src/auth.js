const crypto = require('crypto');

const SESSION_SECRET = process.env.SESSION_SECRET || 'kongposh_heritage_craft_secret_2026_kashmir';
const COOKIE_NAME = 'kongposh_session';

/**
 * Hash a plaintext password using salted Node.js crypto.scryptSync (0 dependencies).
 */
function hashPassword(password) {
  const salt = crypto.randomBytes(16).toString('hex');
  const derived = crypto.scryptSync(String(password), salt, 64).toString('hex');
  return `${salt}:${derived}`;
}

/**
 * Verify plaintext password against stored salt:hash using timingSafeEqual.
 */
function verifyPassword(password, storedHash) {
  if (!storedHash || !storedHash.includes(':')) return false;
  const [salt, key] = storedHash.split(':');
  const keyBuffer = Buffer.from(key, 'hex');
  const derivedBuffer = crypto.scryptSync(String(password), salt, 64);
  if (keyBuffer.length !== derivedBuffer.length) return false;
  return crypto.timingSafeEqual(keyBuffer, derivedBuffer);
}

/**
 * Sign a session payload using HMAC-SHA256.
 */
function signSession(payload) {
  const data = {
    ...payload,
    exp: Date.now() + 30 * 24 * 60 * 60 * 1000, // 30 days
  };
  const encoded = Buffer.from(JSON.stringify(data)).toString('base64url');
  const sig = crypto
    .createHmac('sha256', SESSION_SECRET)
    .update(encoded)
    .digest('base64url');
  return `${encoded}.${sig}`;
}

/**
 * Verify and decode a signed session token.
 */
function verifySession(token) {
  if (!token || typeof token !== 'string' || !token.includes('.')) return null;
  const [encoded, sig] = token.split('.');
  const expectedSig = crypto
    .createHmac('sha256', SESSION_SECRET)
    .update(encoded)
    .digest('base64url');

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

/**
 * Parse cookies from incoming HTTP request headers.
 */
function parseCookies(req) {
  const header = req.headers.cookie || '';
  const cookies = {};
  header.split(';').forEach((part) => {
    const idx = part.indexOf('=');
    if (idx > -1) {
      const key = part.slice(0, idx).trim();
      const val = decodeURIComponent(part.slice(idx + 1).trim());
      cookies[key] = val;
    }
  });
  return cookies;
}

function getSessionFromRequest(req) {
  const cookies = parseCookies(req);
  const token = cookies[COOKIE_NAME];
  return verifySession(token);
}

function makeSessionCookie(token, maxAgeSeconds = 30 * 24 * 60 * 60, crossSiteHttps = false) {
  const sameSite = crossSiteHttps ? 'SameSite=None; Secure' : 'SameSite=Lax';
  return `${COOKIE_NAME}=${encodeURIComponent(token)}; HttpOnly; ${sameSite}; Path=/; Max-Age=${maxAgeSeconds}`;
}

function clearSessionCookie(crossSiteHttps = false) {
  const sameSite = crossSiteHttps ? 'SameSite=None; Secure' : 'SameSite=Lax';
  return `${COOKIE_NAME}=; HttpOnly; ${sameSite}; Path=/; Max-Age=0`;
}

module.exports = {
  hashPassword,
  verifyPassword,
  signSession,
  verifySession,
  getSessionFromRequest,
  makeSessionCookie,
  clearSessionCookie,
};
