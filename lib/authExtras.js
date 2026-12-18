// lib/authExtras.js — Consolidated auth operations (logout, verify, Discord OAuth2)
import crypto from 'crypto';

const DISCORD_CLIENT_ID = process.env.DISCORD_CLIENT_ID || '';
const DISCORD_CLIENT_SECRET = process.env.DISCORD_CLIENT_SECRET || '';
const VERIFY_SESSION_MAX_AGE = 30 * 24 * 60 * 60;
const DISCORD_SESSION_MAX_AGE = 365 * 24 * 60 * 60;

export function getAuthSiteUrl(req) {
  const envUrl = (process.env.SITE_URL || '').trim().replace(/\/$/, '');
  if (envUrl && !envUrl.includes('your-project.vercel.app') && !envUrl.includes('localhost')) {
    return envUrl;
  }
  const proto = req?.headers?.['x-forwarded-proto'] || (req?.socket?.encrypted ? 'https' : 'http');
  const host = req?.headers?.['x-forwarded-host'] || req?.headers?.host;
  if (host) return `${proto}://${host}`;
  return envUrl || 'http://localhost:3000';
}

export async function handleAuthExtraOp(op, req, res, deps) {
  const { stripe, buildSessionToken, verifySessionToken, findUserAccount, saveUserAccount } = deps;
  const siteUrl = getAuthSiteUrl(req);

  if (op === 'logout') {
    res.setHeader('Set-Cookie', [
      'yonix_session=; Path=/; HttpOnly; SameSite=Lax; Max-Age=0; Expires=Thu, 01 Jan 1970 00:00:00 GMT',
    ]);
    return res.redirect(302, `${siteUrl}/`);
  }

  if (op === 'verify') {
    const { token } = req.query || {};
    if (!token) return res.redirect(302, `${siteUrl}/login?error=missing`);
    const email = verifySessionToken(token);
    if (!email) return res.redirect(302, `${siteUrl}/login?error=expired`);

    const sessionToken = buildSessionToken(email, VERIFY_SESSION_MAX_AGE);
    const isProd = process.env.NODE_ENV === 'production' || siteUrl.startsWith('https');
    res.setHeader('Set-Cookie', [
      `yonix_session=${sessionToken}; Path=/; HttpOnly; SameSite=Lax; Max-Age=${VERIFY_SESSION_MAX_AGE}${isProd ? '; Secure' : ''}`,
    ]);
    return res.redirect(302, `${siteUrl}/profile`);
  }

  if (op === 'discord_login') {
    if (!DISCORD_CLIENT_ID) {
      return res.redirect('/login.html?error=' + encodeURIComponent('Connexion Discord en cours de configuration. Utilise la connexion par email et mot de passe en attendant.'));
    }
    const redirectUri = `${siteUrl}/api/auth/discord/callback`;
    const state = crypto.randomBytes(8).toString('hex');
    const discordAuthUrl = `https://discord.com/oauth2/authorize?client_id=${encodeURIComponent(DISCORD_CLIENT_ID)}&redirect_uri=${encodeURIComponent(redirectUri)}&response_type=code&scope=identify%20email&state=${state}`;
    return res.redirect(302, discordAuthUrl);
  }

  if (op === 'discord_callback') {
    const { code, error } = req.query || {};
    if (error || !code) {
      return res.redirect('/login.html?error=' + encodeURIComponent('Connexion Discord annulée ou échouée.'));
    }
    if (!DISCORD_CLIENT_ID || !DISCORD_CLIENT_SECRET) {
      return res.redirect('/login.html?error=' + encodeURIComponent('Identifiants Discord OAuth non configurés.'));
    }

    try {
      const redirectUri = `${siteUrl}/api/auth/discord/callback`;
      const tokenRes = await fetch('https://discord.com/api/oauth2/token', {
        method: 'POST',
        headers: { 'Content-Type': 'application/x-www-form-urlencoded' },
        body: new URLSearchParams({
          client_id: DISCORD_CLIENT_ID,
          client_secret: DISCORD_CLIENT_SECRET,
          grant_type: 'authorization_code',
          code: String(code),
          redirect_uri: redirectUri,
        }),
      });
      const tokenData = await tokenRes.json();
      if (!tokenRes.ok || !tokenData.access_token) {
        return res.redirect('/login.html?error=' + encodeURIComponent('Impossible de récupérer le token Discord.'));
      }

      const userRes = await fetch('https://discord.com/api/users/@me', {
        headers: { Authorization: `Bearer ${tokenData.access_token}` },
      });
      const discordUser = await userRes.json();
      if (!userRes.ok || !discordUser.id) {
        return res.redirect('/login.html?error=' + encodeURIComponent('Impossible de lire le profil Discord.'));
      }

      const email = (discordUser.email || `${discordUser.id}@discord.yonix.store`).toLowerCase().trim();
      const discordTag = discordUser.discriminator && discordUser.discriminator !== '0'
        ? `${discordUser.username}#${discordUser.discriminator}`
        : discordUser.username;
      const avatarUrl = discordUser.avatar
        ? `https://cdn.discordapp.com/avatars/${discordUser.id}/${discordUser.avatar}.png?size=128`
        : '';

      let account = await findUserAccount(email);
      if (!account) {
        const salt = crypto.randomBytes(16).toString('hex');
        const hash = crypto.randomBytes(32).toString('hex');
        await saveUserAccount(email, salt, hash);
        account = await findUserAccount(email);
      }

      if (stripe && account?.customer?.id) {
        try {
          await stripe.customers.update(account.customer.id, {
            metadata: {
              ...(account.customer.metadata || {}),
              discordId: discordUser.id,
              discordTag,
              displayName: discordUser.global_name || discordUser.username,
              avatarUrl: avatarUrl || (account.customer.metadata?.avatarUrl || ''),
              discordLinked: 'true',
              updatedAt: new Date().toISOString(),
            },
          });
        } catch (_) {}
      }

      const sessionToken = buildSessionToken(email, DISCORD_SESSION_MAX_AGE);
      const isHttps = req.headers?.['x-forwarded-proto'] === 'https' || Boolean(req.socket?.encrypted);
      res.setHeader('Set-Cookie', [
        `yonix_session=${sessionToken}; Path=/; HttpOnly; SameSite=Lax; Max-Age=${DISCORD_SESSION_MAX_AGE}${isHttps ? '; Secure' : ''}`,
      ]);
      return res.redirect(302, `/?token=${encodeURIComponent(sessionToken)}&email=${encodeURIComponent(email)}&auth=discord_success`);
    } catch (_) {
      return res.redirect('/login.html?error=' + encodeURIComponent('Erreur lors de la connexion Discord.'));
    }
  }

  return res.status(400).json({ error: 'Opération auth inconnue.' });
}
