// api/auth/verify.js
// Vérifie le token de session, pose le cookie de session, redirige vers /profile
// Env: AUTH_SECRET, SITE_URL

import { verifySessionToken, buildSessionToken } from './send-link.js';

const SITE_URL = (process.env.SITE_URL || 'http://localhost:3000').replace(/\/$/, '');
const SESSION_MAX_AGE = 30 * 24 * 60 * 60; // secondes

export default async function handler(req, res) {
  const { token } = req.query || {};

  if (!token) {
    return res.redirect(302, `${SITE_URL}/login?error=missing`);
  }

  const email = verifySessionToken(token);
  if (!email) {
    return res.redirect(302, `${SITE_URL}/login?error=expired`);
  }

  const sessionToken = buildSessionToken(email, SESSION_MAX_AGE);
  const isProd = process.env.NODE_ENV === 'production' || SITE_URL.startsWith('https');

  res.setHeader('Set-Cookie', [
    `yonix_session=${sessionToken}; Path=/; HttpOnly; SameSite=Lax; Max-Age=${SESSION_MAX_AGE}${isProd ? '; Secure' : ''}`,
  ]);

  return res.redirect(302, `${SITE_URL}/profile`);
}
