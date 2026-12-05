// api/auth/discord/login.js
// Initie la connexion OAuth2 Discord

const DISCORD_CLIENT_ID = process.env.DISCORD_CLIENT_ID || '';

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
  if (!DISCORD_CLIENT_ID) {
    // Si pas encore de CLIENT_ID Discord configuré, redirection avec explicatif
    return res.redirect('/login.html?error=' + encodeURIComponent('Connexion Discord en cours de configuration. Utilise la connexion par email et mot de passe en attendant.'));
  }

  const siteUrl = getSiteUrl(req);
  const redirectUri = `${siteUrl}/api/auth/discord/callback`;
  const state = Math.random().toString(36).substring(2, 15);

  const discordAuthUrl = `https://discord.com/oauth2/authorize?client_id=${encodeURIComponent(DISCORD_CLIENT_ID)}&redirect_uri=${encodeURIComponent(redirectUri)}&response_type=code&scope=identify%20email&state=${state}`;

  return res.redirect(302, discordAuthUrl);
}
