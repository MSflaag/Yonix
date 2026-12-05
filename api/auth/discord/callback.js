// api/auth/discord/callback.js
// Reçoit le code OAuth2 Discord, récupère le profil utilisateur et génère la session Yonix

import Stripe from 'stripe';
import crypto from 'crypto';
import { buildSessionToken, findUserAccount, saveUserAccount } from '../send-link.js';

const DISCORD_CLIENT_ID = process.env.DISCORD_CLIENT_ID || '';
const DISCORD_CLIENT_SECRET = process.env.DISCORD_CLIENT_SECRET || '';
const AUTH_SECRET = process.env.AUTH_SECRET || 'changeme-32-chars-secret-key-here';

const stripeKey = (process.env.STRIPE_SECRET_KEY || '').trim();
const isRealStripeKey =
  Boolean(stripeKey) &&
  (stripeKey.startsWith('sk_live_') || stripeKey.startsWith('sk_test_')) &&
  !stripeKey.includes('...');

const stripe = isRealStripeKey
  ? new Stripe(stripeKey, { apiVersion: '2023-10-16' })
  : null;

function getSiteUrl(req) {
  const envUrl = (process.env.SITE_URL || '').trim().replace(/\/$/, '');
  if (envUrl && !envUrl.includes('your-project.vercel.app') && !envUrl.includes('localhost')) {
    return envUrl;
  }
  const proto = req?.headers?.['x-forwarded-proto'] || (req?.socket?.encrypted ? 'https' : 'http');
  const host = req?.headers?.['x-forwarded-host'] || req?.headers?.host;
  if (host) return `${proto}://${host}`;
  return envUrl || 'http://localhost:3000';
}

export default async function handler(req, res) {
  const { code, error } = req.query || {};

  if (error || !code) {
    return res.redirect('/login.html?error=' + encodeURIComponent('Connexion Discord annulée ou échouée.'));
  }

  if (!DISCORD_CLIENT_ID || !DISCORD_CLIENT_SECRET) {
    return res.redirect('/login.html?error=' + encodeURIComponent('Identifiants Discord OAuth non configurés.'));
  }

  try {
    const siteUrl = getSiteUrl(req);
    const redirectUri = `${siteUrl}/api/auth/discord/callback`;

    // 1. Échange du code contre un Access Token Discord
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
      console.error('[discord] Token exchange error:', tokenData);
      return res.redirect('/login.html?error=' + encodeURIComponent('Impossible de récupérer le token Discord.'));
    }

    // 2. Récupération des informations du compte Discord (@me)
    const userRes = await fetch('https://discord.com/api/users/@me', {
      headers: { Authorization: `Bearer ${tokenData.access_token}` },
    });

    const discordUser = await userRes.json();
    if (!userRes.ok || !discordUser.id) {
      return res.redirect('/login.html?error=' + encodeURIComponent('Impossible de lire le profil Discord.'));
    }

    // Email Discord ou fallback unique basé sur l'ID Discord
    const email = (discordUser.email || `${discordUser.id}@discord.yonix.store`).toLowerCase().trim();
    const discordTag = discordUser.discriminator && discordUser.discriminator !== '0'
      ? `${discordUser.username}#${discordUser.discriminator}`
      : discordUser.username;
    const avatarUrl = discordUser.avatar
      ? `https://cdn.discordapp.com/avatars/${discordUser.id}/${discordUser.avatar}.png?size=128`
      : '';

    // 3. Liaison ou création du compte dans Yonix
    let account = await findUserAccount(email);
    if (!account) {
      const salt = crypto.randomBytes(16).toString('hex');
      const hash = crypto.randomBytes(32).toString('hex');
      await saveUserAccount(email, salt, hash);
      account = await findUserAccount(email);
    }

    // Mise à jour des metadata Discord dans Stripe Customer si présent
    if (stripe && account?.customer?.id) {
      try {
        await stripe.customers.update(account.customer.id, {
          metadata: {
            ...(account.customer.metadata || {}),
            discordId: discordUser.id,
            discordTag: discordTag,
            displayName: discordUser.global_name || discordUser.username,
            avatarUrl: avatarUrl || (account.customer.metadata?.avatarUrl || ''),
            discordLinked: 'true',
            updatedAt: new Date().toISOString()
          }
        });
      } catch (err) {
        console.warn('[discord] Error updating customer metadata:', err.message);
      }
    }

    // 4. Session cookie longue durée (365 jours)
    const SESSION_MAX_AGE = 365 * 24 * 60 * 60;
    const sessionToken = buildSessionToken(email, SESSION_MAX_AGE);
    const isHttps = req.headers?.['x-forwarded-proto'] === 'https' || Boolean(req.socket?.encrypted);

    res.setHeader('Set-Cookie', [
      `yonix_session=${sessionToken}; Path=/; HttpOnly; SameSite=Lax; Max-Age=${SESSION_MAX_AGE}${isHttps ? '; Secure' : ''}`
    ]);

    // Redirection vers l'accueil avec jeton en URL pour que le client l'enregistre en localStorage
    return res.redirect(302, `/?token=${encodeURIComponent(sessionToken)}&email=${encodeURIComponent(email)}&auth=discord_success`);
  } catch (err) {
    console.error('[discord] OAuth exception:', err);
    return res.redirect('/login.html?error=' + encodeURIComponent('Erreur lors de la connexion Discord.'));
  }
}
