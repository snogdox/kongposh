const {
  COOKIE_NAME,
  hashPassword,
  verifyPassword,
  signSession: signToken,
  verifySession: verifyToken,
  parseCookieHeader,
  buildSessionCookie,
} = require('./shared');

const SESSION_SECRET = process.env.SESSION_SECRET || 'kongposh_heritage_craft_secret_2026_kashmir';

function signSession(payload, ttlMs) {
  return signToken(payload, SESSION_SECRET, ttlMs);
}

function verifySession(token) {
  return verifyToken(token, SESSION_SECRET);
}

function getSessionFromRequest(req) {
  const cookies = parseCookieHeader(req.headers.cookie);
  return verifySession(cookies[COOKIE_NAME]);
}

function makeSessionCookie(
  token,
  maxAgeSeconds = 30 * 24 * 60 * 60,
  crossSiteHttps = false,
  isHttps = false
) {
  return buildSessionCookie(token, maxAgeSeconds, crossSiteHttps, isHttps);
}

function clearSessionCookie(crossSiteHttps = false, isHttps = false) {
  return buildSessionCookie('', 0, crossSiteHttps, isHttps);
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
