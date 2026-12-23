// api/account/orders.js
// GET  → Retourne le profil complet, les cartes bancaires, et les commandes + produits livrés de l'utilisateur connecté
// POST → Actions Utilisateur (profil, photo, sécurité 06, cartes bancaires, mot de passe) + Actions Admin (livraison directe)

import Stripe from 'stripe';
import crypto from 'crypto';
import { findUserAccount, saveUserAccount, hashPassword, getAuthenticatedEmail } from '../auth/send-link.js';
import { sendOwnerDM } from '../../lib/notify.js';
import { handleAccountExtraOp } from '../../lib/accountExtras.js';
import { computeStreakState, claimDailyStreak } from '../../lib/streakStore.js';

const AUTH_SECRET = process.env.AUTH_SECRET || 'changeme-32-chars-secret-key-here';
const ADMIN_SECRET = process.env.ADMIN_PASSWORD || process.env.ADMIN_SECRET || 'yonix-admin-2026';
const ADMIN_EMAIL = (process.env.ADMIN_EMAIL || '').toLowerCase().trim();
const SITE_URL = (process.env.SITE_URL || 'http://localhost:3000').replace(/\/$/, '');

const stripeKey = (process.env.STRIPE_SECRET_KEY || '').trim();
const isRealStripeKey =
  Boolean(stripeKey) &&
  (stripeKey.startsWith('sk_live_') || stripeKey.startsWith('sk_test_')) &&
  !stripeKey.includes('...');

const stripe = isRealStripeKey
  ? new Stripe(stripeKey, { apiVersion: '2023-10-16' })
  : null;

// Caches en mémoire (en complément des metadata Stripe Customers & Checkout Sessions)
const localOrders = globalThis.__yonixOrders || (globalThis.__yonixOrders = new Map());
const localDeliveries = globalThis.__yonixDeliveries || (globalThis.__yonixDeliveries = new Map());
const localProfiles = globalThis.__yonixProfiles || (globalThis.__yonixProfiles = new Map());
const adminHiddenOrders = globalThis.__yonixAdminHiddenOrders || (globalThis.__yonixAdminHiddenOrders = new Set());
const phoneCodes = globalThis.__yonixPhoneCodes || (globalThis.__yonixPhoneCodes = new Map());
const liveReviews = globalThis.__yonixReviews || (globalThis.__yonixReviews = []);

function shortOrderHash(id) {
  return crypto.createHash('sha256').update(String(id || '')).digest('hex').slice(0, 12);
}

function parseHiddenHashes(meta) {
  const out = new Set();
  const raw = String(meta?.hiddenOrderHashes || '');
  if (raw) raw.split(',').filter(Boolean).forEach((h) => out.add(h));
  const raw2 = String(meta?.hiddenOrderHashes2 || '');
  if (raw2) raw2.split(',').filter(Boolean).forEach((h) => out.add(h));
  return out;
}

function packHiddenHashes(arr) {
  const uniq = [...new Set((arr || []).filter(Boolean))].slice(-74);
  const joined = uniq.join(',');
  return {
    hiddenOrderHashes: joined.slice(0, 490),
    hiddenOrderHashes2: joined.slice(490, 980),
  };
}

async function loadAdminHiddenOrders() {
  if (!stripe) return adminHiddenOrders;
  try {
    const custs = await stripe.customers.list({ email: 'admin-hidden@yonix.store', limit: 5 });
    const c = custs.data.find((x) => x.description === 'YONIX_ADMIN_HIDDEN_ORDERS_V1');
    if (c?.metadata) {
      parseHiddenHashes(c.metadata).forEach((h) => adminHiddenOrders.add(h));
    }
  } catch (err) {
    console.warn('[orders] admin hidden load warning:', err.message);
  }
  return adminHiddenOrders;
}

async function persistAdminHiddenOrders() {
  if (!stripe) return;
  try {
    const meta = { ...packHiddenHashes([...adminHiddenOrders]), updatedAt: new Date().toISOString() };
    const custs = await stripe.customers.list({ email: 'admin-hidden@yonix.store', limit: 5 });
    const c = custs.data.find((x) => x.description === 'YONIX_ADMIN_HIDDEN_ORDERS_V1');
    if (c) {
      await stripe.customers.update(c.id, { metadata: meta });
    } else {
      await stripe.customers.create({
        email: 'admin-hidden@yonix.store',
        name: 'YONIX Admin Hidden Orders',
        description: 'YONIX_ADMIN_HIDDEN_ORDERS_V1',
        metadata: meta,
      });
    }
  } catch (err) {
    console.warn('[orders] admin hidden save warning:', err.message);
  }
}

function getSiteOrigin(req) {
  if (process.env.SITE_URL && !process.env.SITE_URL.includes('your-project.vercel.app')) {
    return process.env.SITE_URL.replace(/\/$/, '');
  }
  const proto = req?.headers?.['x-forwarded-proto'] || (req?.socket?.encrypted ? 'https' : 'http');
  const host = req?.headers?.['x-forwarded-host'] || req?.headers?.host || 'localhost:3000';
  return `${proto}://${host}`;
}

function escapeHtml(s) {
  return String(s || '').replace(/[&<>"']/g, (c) => ({
    '&': '&amp;',
    '<': '&lt;',
    '>': '&gt;',
    '"': '&quot;',
    "'": '&#39;',
  }[c]));
}

export function resolveProductLogoPath(serviceIdOrName, fallbackPath) {
  if (fallbackPath && String(fallbackPath).startsWith('/logos/') && !String(fallbackPath).includes('/logos/Yonix.png')) return fallbackPath;
  const q = String(serviceIdOrName || '').toLowerCase();
  if (q.includes('gta')) return '/logos/gta6.png';
  if (q.includes('basic') || q.includes('fit')) return '/logos/basicfit.png';
  if (q.includes('photoshop') || q.includes('adobe')) return '/logos/adobe.png';
  if (q.includes('tacos')) return '/logos/otacos.png';
  if (q.includes('spotify')) return '/logos/spotify.png';
  if (q.includes('netflix')) return '/logos/netflix.png';
  if (q.includes('crunchyroll')) return '/logos/crunchyroll.png';
  if (q.includes('canva')) return '/logos/canva.png';
  if (q.includes('disney')) return '/logos/disneyplus.png';
  if (q.includes('deezer')) return '/logos/deezer.png';
  if (q.includes('apple') && (q.includes('music') || q.includes('musique'))) return '/logos/apple-music.png';
  if (q.includes('apple') && q.includes('tv')) return '/logos/apple-tv.png';
  if (q.includes('sncf')) return '/logos/sncf.png';
  if (q.includes('twitch')) return '/logos/twitch-prime.png';
  if (q.includes('prime') || q.includes('amazon')) return '/logos/prime-video.png';
  if (q.includes('fortnite')) return '/logos/fortnite.png';
  if (q.includes('duolingo')) return '/logos/duolingo.png';
  if (q.includes('vbuck') || q.includes('v-buck')) return '/logos/vbucks.png';
  if (q.includes('booking')) return '/logos/booking.png';
  if (q.includes('iptv')) return '/logos/iptv.png';
  if (q.includes('domino') || q.includes('pizza')) return '/logos/dominos.png';
  if (q.includes('snapchat') || q.includes('snap')) return '/logos/snapchat.png';
  if (q.includes('nitro') || q.includes('discord')) return '/logos/nitro_boost.png';
  if (q.includes('claude')) return '/logos/claude.png';
  if (q.includes('gemini')) return '/logos/gemini.png';
  if (q.includes('chatgpt') || q.includes('gpt')) return '/logos/chatgpt.png';
  if (q.includes('grok')) return '/logos/grok.png';
  if (q.includes('deepseek')) return '/logos/deepseek.png';
  if (q.includes('kimi')) return '/logos/kimi.png';
  if (q.includes('qwen')) return '/logos/qwen.png';
  if (q.includes('glm')) return '/logos/glm.png';
  if (q.includes('arena')) return '/logos/arena.png';
  return '/logos/Yonix.png?v=8';
}

export function buildProductDeliveryEmail({
  origin,
  customerEmail,
  serviceId,
  serviceName,
  serviceCategory,
  serviceImage,
  customMessage,
  deliveredProduct,
  deliveredFile,
  sessionId,
}) {
  const site = (origin || SITE_URL).replace(/\/$/, '');
  const logoRel = resolveProductLogoPath(serviceId || serviceName, serviceImage);
  const absProductImg = logoRel.startsWith('http') ? logoRel : `${site}${logoRel}`;
  const absYonixLogo = `${site}/logos/Yonix.png?v=8`;
  const absMiaoussHero = `${site}/logos/miaouss/miaouss-happy.png`;
  const absMiaoussAvatar = `${site}/logos/miaouss/miaouss-2.png`;
  const discordUrl = 'https://discord.gg/hWxTCnyVka';
  const storeUrl = `${site}/#boutique`;
  const gamesUrl = `${site}/minijeux`;
  const profileUrl = `${site}/profile.html`;
  const defaultMsg = `Ton service ${serviceName || 'YONIX'} est prêt et activé ! Miaouss te remercie pour ta confiance. Besoin d'un coup de main ? Notre support Discord est ouvert 24/7.`;
  const msgText = (customMessage || defaultMsg).trim();
  return `<!DOCTYPE html>
<html lang="fr">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width,initial-scale=1">
<title>Ta commande ${escapeHtml(serviceName)} — YONIX</title>
</head>
<body style="margin:0;padding:0;background-color:#EEF3FF;font-family:-apple-system,BlinkMacSystemFont,'SF Pro Display','Segoe UI',Roboto,Helvetica,Arial,sans-serif;color:#0F172A;">
  <table role="presentation" width="100%" cellspacing="0" cellpadding="0" style="background:linear-gradient(180deg,#EEF3FF 0%,#DCE6FF 100%);padding:34px 14px;">
    <tr>
      <td align="center">
        <table role="presentation" width="100%" cellspacing="0" cellpadding="0" style="max-width:600px;background-color:#FFFFFF;border:1px solid #CBD9FE;border-radius:26px;overflow:hidden;box-shadow:0 24px 60px rgba(37,99,235,0.14);">
          <!-- Header Liquid Glass Bleu + Miaouss -->
          <tr>
            <td style="background:linear-gradient(135deg,#0B1224 0%,#1E3A8A 55%,#2563EB 100%);padding:26px 26px 24px;">
              <table role="presentation" width="100%" cellspacing="0" cellpadding="0">
                <tr>
                  <td align="left" valign="middle" style="width:72%;">
                    <table role="presentation" cellspacing="0" cellpadding="0">
                      <tr>
                        <td valign="middle" style="padding-right:12px;">
                          <img src="${escapeHtml(absYonixLogo)}" alt="YONIX" width="46" height="46" style="display:block;width:46px;height:46px;object-fit:cover;border-radius:12px;border:1px solid rgba(255,255,255,0.28);box-shadow:0 8px 18px rgba(0,0,0,0.32);">
                        </td>
                        <td valign="middle">
                          <div style="font-size:21px;font-weight:900;letter-spacing:-0.03em;color:#FFFFFF;line-height:1.05;">YONIX</div>
                          <div style="font-size:12px;color:#BFDBFE;margin-top:3px;font-weight:600;">Livraison &amp; Activation officielle</div>
                        </td>
                      </tr>
                    </table>
                  </td>
                  <td align="right" valign="middle" style="width:28%;">
                    <img src="${escapeHtml(absMiaoussHero)}" alt="Miaouss" width="76" height="76" style="display:block;width:76px;height:76px;object-fit:contain;margin-left:auto;">
                  </td>
                </tr>
              </table>
            </td>
          </tr>

          <!-- Status Pill + Product Card -->
          <tr>
            <td style="padding:26px 26px 10px;">
              <table role="presentation" width="100%" cellspacing="0" cellpadding="0" style="background:linear-gradient(180deg,#F5F8FF 0%,#EBF1FF 100%);border:1px solid #C7D7FE;border-radius:20px;padding:22px 20px;text-align:center;">
                <tr>
                  <td align="center">
                    <div style="display:inline-block;padding:5px 14px;border-radius:999px;background:#DCFCE7;border:1px solid #86EFAC;color:#15803D;font-size:11px;font-weight:800;text-transform:uppercase;letter-spacing:0.06em;margin-bottom:14px;">
                      ${escapeHtml(serviceCategory || 'Service Officiel')} · Livré &amp; Activé
                    </div>
                    <table role="presentation" cellspacing="0" cellpadding="0" style="margin:0 auto 14px;">
                      <tr>
                        <td align="center" valign="middle" style="width:94px;height:94px;border-radius:22px;background:#FFFFFF;border:1px solid #DBEAFE;box-shadow:0 12px 28px rgba(37,99,235,0.14);padding:10px;">
                          <img src="${escapeHtml(absProductImg)}" alt="${escapeHtml(serviceName)}" width="74" height="74" style="display:block;margin:0 auto;max-width:74px;max-height:74px;object-fit:contain;border-radius:12px;">
                        </td>
                      </tr>
                    </table>
                    <div style="font-size:21px;font-weight:900;color:#0F172A;letter-spacing:-0.02em;margin-bottom:4px;">${escapeHtml(serviceName || 'Produit YONIX')}</div>
                    ${customerEmail ? `<div style="font-size:12.5px;color:#475569;">Destinataire : <strong style="color:#1E3A8A;">${escapeHtml(customerEmail)}</strong></div>` : ''}
                  </td>
                </tr>
              </table>
            </td>
          </tr>

          <!-- Message Bubble from Yonix & Miaouss -->
          <tr>
            <td style="padding:12px 26px 8px;">
              <table role="presentation" width="100%" cellspacing="0" cellpadding="0" style="background:#F8FAFC;border:1px solid #E2E8F0;border-left:4px solid #2563EB;border-radius:16px;padding:15px 16px;">
                <tr>
                  <td valign="top" style="width:42px;padding-right:11px;">
                    <img src="${escapeHtml(absMiaoussAvatar)}" alt="Miaouss" width="38" height="38" style="display:block;width:38px;height:38px;object-fit:contain;border-radius:50%;background:#FEF3C7;border:1px solid #FDE68A;padding:2px;">
                  </td>
                  <td valign="top">
                    <div style="font-size:11px;font-weight:800;text-transform:uppercase;letter-spacing:0.05em;color:#2563EB;margin-bottom:4px;">Message de Yonix &amp; Miaouss</div>
                    <div style="font-size:14.5px;line-height:1.58;color:#1E293B;font-weight:500;">
                      ${escapeHtml(msgText).replace(/\n/g, '<br>')}
                    </div>
                  </td>
                </tr>
              </table>
            </td>
          </tr>

          <!-- Delivered Credentials / Access Box -->
          ${deliveredProduct ? `
          <tr>
            <td style="padding:12px 26px 8px;">
              <div style="font-size:11px;font-weight:800;text-transform:uppercase;letter-spacing:0.06em;color:#1D4ED8;margin-bottom:7px;">
                Tes accès / Informations de livraison
              </div>
              <pre style="margin:0;white-space:pre-wrap;word-break:break-word;font-family:ui-monospace,SFMono-Regular,Menlo,Consolas,monospace;font-size:13.5px;line-height:1.58;color:#F8FAFC;background:#0B1224;padding:15px 16px;border-radius:14px;border:1px solid #1E3A8A;">${escapeHtml(deliveredProduct)}</pre>
            </td>
          </tr>` : ''}

          ${deliveredFile ? `
          <tr>
            <td style="padding:8px 26px 4px;">
              <div style="background:#EFF6FF;border:1px solid #BFDBFE;border-radius:12px;padding:10px 14px;font-size:12.5px;color:#1E40AF;font-weight:700;">
                Fichier joint disponible sur ton compte : <span style="font-family:ui-monospace,monospace;">${escapeHtml(deliveredFile)}</span>
              </div>
            </td>
          </tr>` : ''}

          <!-- CTA Buttons -->
          <tr>
            <td style="padding:20px 26px 26px;text-align:center;">
              <div style="margin-bottom:12px;">
                <a href="${escapeHtml(profileUrl)}" style="display:inline-block;background:linear-gradient(135deg,#2563EB 0%,#4E7CFF 100%);background-color:#2563EB;color:#FFFFFF;font-weight:800;font-size:14.5px;text-decoration:none;padding:13px 28px;border-radius:999px;box-shadow:0 10px 24px rgba(37,99,235,0.32);">
                  Accéder à mon compte YONIX
                </a>
              </div>
              <div>
                <a href="${escapeHtml(storeUrl)}" style="display:inline-block;background:#F1F5F9;color:#0F172A;border:1px solid #CBD5E1;font-weight:700;font-size:12.5px;text-decoration:none;padding:9px 16px;border-radius:999px;margin:4px;">
                  Boutique
                </a>
                <a href="${escapeHtml(gamesUrl)}" style="display:inline-block;background:#FEF3C7;color:#92400E;border:1px solid #FDE68A;font-weight:800;font-size:12.5px;text-decoration:none;padding:9px 16px;border-radius:999px;margin:4px;">
                  Mini-Jeux &amp; Boxes
                </a>
                <a href="${escapeHtml(discordUrl)}" style="display:inline-block;background:#EEF2FF;color:#3730A3;border:1px solid #C7D2FE;font-weight:700;font-size:12.5px;text-decoration:none;padding:9px 16px;border-radius:999px;margin:4px;">
                  Support Discord 24/7
                </a>
              </div>
            </td>
          </tr>

          <!-- Footer -->
          <tr>
            <td style="background:#F8FAFC;border-top:1px solid #E2E8F0;padding:16px 26px;text-align:center;font-size:12px;color:#64748B;">
              © 2026 YONIX · <a href="${escapeHtml(site)}" style="color:#2563EB;text-decoration:none;font-weight:700;">yonix.store</a> · Livraison instantanée &amp; Support Discord 24/7${sessionId ? ` · Réf: ${escapeHtml(String(sessionId).slice(-10))}` : ''}
            </td>
          </tr>
        </table>
      </td>
    </tr>
  </table>
</body>
</html>`;
}

async function sendEmailViaResend({ to, subject, html }) {
  const apiKey = (process.env.RESEND_API_KEY || '').trim();
  if (!apiKey || apiKey === 're_...' || !apiKey.startsWith('re_')) {
    return { sent: false, reason: 'RESEND_API_KEY non configurée (aperçu direct généré)' };
  }
  const from = (process.env.RESEND_FROM || 'Yonix <onboarding@resend.dev>').trim();
  try {
    const resp = await fetch('https://api.resend.com/emails', {
      method: 'POST',
      headers: {
        Authorization: `Bearer ${apiKey}`,
        'Content-Type': 'application/json',
      },
      body: JSON.stringify({
        from,
        to: [to],
        subject,
        html,
      }),
    });
    if (!resp.ok) {
      const errText = await resp.text();
      console.warn('[orders:email] Resend API warning:', errText);
      return { sent: false, reason: `Resend (${resp.status})` };
    }
    const data = await resp.json();
    return { sent: true, id: data.id };
  } catch (err) {
    console.warn('[orders:email] Resend network error:', err.message);
    return { sent: false, reason: err.message };
  }
}

function getEmailFromCookie(cookieHeader) {
  if (!cookieHeader) return null;
  const match = cookieHeader.match(/yonix_session=([^;]+)/);
  if (!match) return null;

  try {
    const token = match[1];
    const decoded = Buffer.from(token, 'base64url').toString('utf8');
    const parts = decoded.split('|');
    if (parts.length !== 3) return null;

    const [email, expiresStr, hmac] = parts;
    const expires = parseInt(expiresStr, 10);
    if (Date.now() > expires) return null;

    const payload = `${email}|${expires}`;
    const expected = crypto
      .createHmac('sha256', AUTH_SECRET)
      .update(payload)
      .digest('hex');

    if (!crypto.timingSafeEqual(Buffer.from(hmac), Buffer.from(expected))) return null;
    return email;
  } catch {
    return null;
  }
}

export function isAuthorizedAdmin(email, providedKey) {
  if (ADMIN_EMAIL && email && email.toLowerCase() === ADMIN_EMAIL) return true;
  if (providedKey && String(providedKey).trim() === ADMIN_SECRET) return true;
  if (providedKey && String(providedKey).trim() === AUTH_SECRET) return true;
  return false;
}

function normalizeFrenchPhone(raw) {
  const digits = String(raw || '').replace(/[^\d+]/g, '');
  let clean = digits;
  if (clean.startsWith('+33')) {
    clean = '0' + clean.slice(3);
  } else if (clean.startsWith('0033')) {
    clean = '0' + clean.slice(4);
  } else if (clean.startsWith('33') && clean.length === 11) {
    clean = '0' + clean.slice(2);
  }
  if (!/^0[67]\d{8}$/.test(clean)) {
    return null;
  }
  const formatted = clean.replace(/(\d{2})(?=\d)/g, '$1 ').trim();
  return { raw: clean, formatted, e164: '+33' + clean.slice(1) };
}

export async function getOrCreateProfileData(email) {
  const key = email.toLowerCase().trim();
  const mem = localProfiles.get(key) || {};
  let stripeCust = null;

  if (stripe) {
    try {
      const acct = await findUserAccount(key);
      stripeCust = acct?.customer || null;
    } catch (err) {
      console.warn('[profile] Stripe customer read warning:', err.message);
    }
  }

  const m = stripeCust?.metadata || {};

  // Reconstruct avatar from Stripe metadata chunks if not in memory
  let metaAvatar = '';
  for (let i = 0; i < 8; i++) {
    if (m[`avatar_${i}`]) metaAvatar += m[`avatar_${i}`];
  }

  let savedCards = [];
  if (Array.isArray(mem.cards)) {
    savedCards = mem.cards;
  } else if (m.savedCardsJson) {
    try {
      savedCards = JSON.parse(m.savedCardsJson);
    } catch {
      savedCards = [];
    }
  }

  // Fetch attached Stripe PaymentMethods (if any) and merge
  if (stripe && stripeCust?.id) {
    try {
      const pms = await stripe.paymentMethods.list({
        customer: stripeCust.id,
        type: 'card',
      });
      for (const pm of pms.data) {
        if (pm.card && !savedCards.some(c => c.id === pm.id || (c.last4 === pm.card.last4 && c.brand === (pm.card.brand || '').toUpperCase()))) {
          const expMonth = String(pm.card.exp_month || 1).padStart(2, '0');
          const expYear = String(pm.card.exp_year || 28).slice(-2);
          savedCards.unshift({
            id: pm.id,
            brand: (pm.card.brand || 'CARD').toUpperCase(),
            last4: pm.card.last4,
            exp: `${expMonth}/${expYear}`,
            name: pm.billing_details?.name || stripeCust.name || email.split('@')[0].toUpperCase(),
            isDefault: savedCards.length === 0,
            source: 'stripe',
          });
        }
      }
    } catch (pmErr) {
      console.warn('[profile] Stripe PM list warning:', pmErr.message);
    }
  }

  const defaultName = email.split('@')[0].replace(/[._-]+/g, ' ').replace(/\b\w/g, l => l.toUpperCase());

  const profile = {
    displayName: mem.displayName !== undefined ? mem.displayName : (m.displayName || stripeCust?.name || defaultName),
    discordId: mem.discordId !== undefined ? mem.discordId : (m.discordId || ''),
    discordTag: mem.discordTag !== undefined ? mem.discordTag : (m.discordTag || ''),
    bio: mem.bio !== undefined ? mem.bio : (m.bio || 'Membre vérifié YONIX'),
    avatarUrl: mem.avatarUrl !== undefined ? mem.avatarUrl : (metaAvatar || ''),
    phone: mem.phone !== undefined ? mem.phone : (m.phone || stripeCust?.phone || ''),
    phoneVerified: mem.phoneVerified !== undefined ? mem.phoneVerified : (m.phoneVerified === 'true'),
    twoFactorPhone: mem.twoFactorPhone !== undefined ? mem.twoFactorPhone : (m.twoFactorPhone === 'true'),
    walletBalance: parseFloat(Number(mem.walletBalance !== undefined ? mem.walletBalance : (m.walletBalance || 0)).toFixed(2)),
    streakLastDate: mem.streakLastDate !== undefined ? mem.streakLastDate : (m.streakLastDate || ''),
    streakDay: parseInt(mem.streakDay !== undefined ? mem.streakDay : (m.streakDay || '0'), 10) || 0,
    streakTotal: parseInt(mem.streakTotal !== undefined ? mem.streakTotal : (m.streakTotal || '0'), 10) || 0,
    streakBest: parseInt(mem.streakBest !== undefined ? mem.streakBest : (m.streakBest || '0'), 10) || 0,
    rouletteBonusSpins: Math.max(0, parseInt(mem.rouletteBonusSpins !== undefined ? mem.rouletteBonusSpins : (m.rouletteBonusSpins || '0'), 10) || 0),
    hiddenOrderHashes: Array.isArray(mem.hiddenOrderHashes) ? mem.hiddenOrderHashes : [...parseHiddenHashes(m)],
    updatedAt: mem.updatedAt || m.updatedAt || null,
  };

  return { profile, cards: savedCards, stripeCust };
}

export async function persistProfileData(email, profile, cards, stripeCust = null) {
  const key = email.toLowerCase().trim();
  const updatedAt = new Date().toISOString();
  const nextProfile = { ...profile, updatedAt };
  localProfiles.set(key, { ...nextProfile, cards });

  if (stripe) {
    try {
      let cust = stripeCust;
      if (!cust) {
        const acct = await findUserAccount(key);
        cust = acct?.customer || null;
      }

      // Split avatarUrl into ≤490-char metadata chunks if small enough (up to 3900 chars)
      const avatarChunks = {};
      const avStr = String(nextProfile.avatarUrl || '');
      if (avStr.length <= 3900) {
        for (let i = 0; i < 8; i++) {
          avatarChunks[`avatar_${i}`] = avStr.slice(i * 490, (i + 1) * 490) || '';
        }
      }

      const cardsJson = JSON.stringify((cards || []).slice(0, 5)).slice(0, 490);

      const metaUpdate = {
        ...(cust?.metadata || {}),
        displayName: String(nextProfile.displayName || '').slice(0, 120),
        discordTag: String(nextProfile.discordTag || '').slice(0, 100),
        bio: String(nextProfile.bio || '').slice(0, 250),
        phone: String(nextProfile.phone || '').slice(0, 40),
        phoneVerified: nextProfile.phoneVerified ? 'true' : 'false',
        twoFactorPhone: nextProfile.twoFactorPhone ? 'true' : 'false',
        walletBalance: String(nextProfile.walletBalance !== undefined ? nextProfile.walletBalance : '0'),
        streakLastDate: String(nextProfile.streakLastDate || '').slice(0, 20),
        streakDay: String(nextProfile.streakDay || 0),
        streakTotal: String(nextProfile.streakTotal || 0),
        streakBest: String(nextProfile.streakBest || 0),
        rouletteBonusSpins: String(Math.max(0, parseInt(nextProfile.rouletteBonusSpins || 0, 10) || 0)),
        ...packHiddenHashes(nextProfile.hiddenOrderHashes || []),
        savedCardsJson: cardsJson,
        updatedAt,
        ...avatarChunks,
      };

      if (cust?.id) {
        await stripe.customers.update(cust.id, {
          name: String(nextProfile.displayName || '').slice(0, 120) || undefined,
          phone: String(nextProfile.phone || '').slice(0, 20) || undefined,
          metadata: metaUpdate,
        });
      } else {
        await stripe.customers.create({
          email: key,
          name: String(nextProfile.displayName || '').slice(0, 120) || undefined,
          phone: String(nextProfile.phone || '').slice(0, 20) || undefined,
          metadata: metaUpdate,
        });
      }
    } catch (err) {
      console.warn('[profile] Stripe persist warning:', err.message);
    }
  }

  return { profile: nextProfile, cards };
}

function formatSessionOrder(s) {
  const m = s.metadata || {};
  const local = localDeliveries.get(s.id) || {};
  const deliveredProduct =
    local.deliveredProduct !== undefined
      ? local.deliveredProduct
      : ((m.deliveredProduct || '') + (m.deliveredProduct2 || '')).trim();
  const downloadFile = local.deliveredFile || m.deliveredFile || m.downloadFile || null;
  const deliveredAt = local.deliveredAt || (m.deliveredAt ? parseInt(m.deliveredAt, 10) : null);
  const serviceId = local.serviceId || m.serviceId || m.productId || '';
  const serviceName = local.serviceName || m.serviceName || m.productName || 'Produit';
  const serviceCategory = local.serviceCategory || m.serviceCategory || 'Service';
  const serviceImage =
    local.serviceImage ||
    m.serviceImage ||
    resolveProductLogoPath(serviceId || serviceName || m.productName, '');
  const customMessage =
    local.customMessage !== undefined
      ? local.customMessage
      : (m.customMessage || '');

  const paymentStatus = s.payment_status || m.payment_status || 'paid';
  const isUnpaidReview = paymentStatus !== 'paid';

  const isExplicitPending =
    isUnpaidReview ||
    (m.deliveryStatus === 'pending' &&
      !deliveredProduct &&
      !customMessage &&
      !local.deliveredAt);

  const deliveryStatus = isExplicitPending
    ? 'pending'
    : (deliveredProduct || downloadFile || customMessage || m.deliveryStatus === 'delivered'
        ? 'delivered'
        : 'pending');

  const customerEmail = (
    local.customerEmail ||
    m.accountEmail ||
    s.customer_details?.email ||
    s.customer_email ||
    m.clientEmail ||
    ''
  ).toLowerCase();

  return {
    id: s.id,
    date: s.created,
    customerEmail,
    productName: m.productName || serviceName || 'Produit',
    tierName: String(m.tierName || '').replace(/\s*\(1\s*Clé\s*\/\s*IP[^)]*\)/gi, '').trim(),
    priceRaw: m.priceRaw || '',
    amount: s.amount_total,
    currency: s.currency || 'eur',
    paymentStatus,
    paymentMethod: s.payment_method || m.payment_method || '',
    paypalNote: m.paypalNote || '',
    paypalEmail: m.paypalEmail || '',
    paypalStatus: m.paypalStatus || '',
    paypalTxId: m.paypalTxId || '',
    paypalPayerEmail: m.paypalPayerEmail || '',
    downloadFile,
    deliveredProduct: deliveredProduct || '',
    deliveredAt,
    deliveryStatus,
    serviceId,
    serviceName,
    serviceCategory,
    serviceImage,
    customMessage,
    clientPrenom: m.clientPrenom || '',
    clientNom: m.clientNom || '',
    clientDOB: m.clientDOB || '',
    clientEmail: m.clientEmail || '',
  };
}

async function loadGlobalReviews() {
  const bySig = new Map();
  const addUnique = (r) => {
    if (!r || !r.msg) return;
    const rawName = String(r.name || '').trim().toLowerCase();
    const rawMsg = String(r.msg || '').trim().toLowerCase();
    if (
      rawName === 'prooftest' ||
      rawName === 'shiki qa' ||
      /^aw test\d*$/.test(rawName) ||
      rawName === 'anon overwrite' ||
      rawMsg.includes('proof image storage test') ||
      rawMsg.includes('api deep wave review test') ||
      rawMsg.includes('email-to-customer mapping check') ||
      rawMsg.includes('customer-id stability check') ||
      rawMsg.includes('anonymous write into an authenticated')
    ) {
      return;
    }
    const normImg = r.proofImage || r.proofImg || '';
    const normProdImg = r.productImage || r.productImg || resolveProductLogoPath(r.serviceId || r.product, '');
    const sig = `${String(r.name || '').trim().toLowerCase()}|${String(r.msg || '').trim().toLowerCase()}`;
    const existing = bySig.get(sig);
    const unified = {
      ...r,
      proofImage: normImg || existing?.proofImage || '',
      proofImg: normImg || existing?.proofImg || '',
      productImage: normProdImg,
      productImg: normProdImg,
      isLive: true,
    };
    if (!existing || (normImg && !existing.proofImage)) {
      bySig.set(sig, unified);
    }
  };

  for (const r of liveReviews) addUnique(r);

  if (stripe) {
    try {
      const custs = await stripe.customers.list({ email: 'review@yonix.store', limit: 40 });
      for (const c of custs.data) {
        if (c.description !== 'YONIX_LIVE_REVIEW' || !c.metadata?.meta) continue;
        try {
          const parsed = JSON.parse(c.metadata.meta);
          let img = '';
          for (let i = 0; i < 45; i++) {
            const chunk = c.metadata[`img_${i}`];
            if (!chunk) break;
            img += chunk;
          }
          addUnique({
            ...parsed,
            stripeCustomerId: c.id,
            proofImage: img || parsed.proofImage || parsed.proofImg || '',
            proofImg: img || parsed.proofImg || parsed.proofImage || '',
          });
        } catch {}
      }
    } catch (err) {
      console.warn('[orders:reviews] Stripe load warning:', err.message);
    }
  }

  const merged = Array.from(bySig.values()).sort((a, b) => (b.createdAt || 0) - (a.createdAt || 0));
  liveReviews.length = 0;
  merged.slice(0, 100).forEach((r) => liveReviews.push(r));
  return liveReviews;
}

async function persistReviewToStripe(review) {
  if (!stripe) return;
  try {
    const { proofImage, proofImg, ...rest } = review;
    const metadata = {
      meta: JSON.stringify(rest).slice(0, 500),
    };
    const imgStr = String(proofImage || proofImg || '');
    if (imgStr.startsWith('data:image/') && imgStr.length <= 22500) {
      const chunks = Math.ceil(imgStr.length / 500);
      for (let i = 0; i < chunks && i < 45; i++) {
        metadata[`img_${i}`] = imgStr.slice(i * 500, (i + 1) * 500);
      }
    }
    await stripe.customers.create({
      email: 'review@yonix.store',
      name: String(review.id || 'rv_' + Date.now()).slice(0, 80),
      description: 'YONIX_LIVE_REVIEW',
      metadata,
    });
  } catch (err) {
    console.warn('[orders:reviews] Stripe persist warning:', err.message);
  }
}


export async function persistCustomOrderToStripe(orderRecord) {
  if (!orderRecord || !orderRecord.id) return;
  localOrders.set(orderRecord.id, orderRecord);
  if (!stripe) return;
  try {
    const m = orderRecord.metadata || {};
    const cleanMeta = {
      orderId: String(orderRecord.id).slice(0, 120),
      created: String(orderRecord.created || Math.floor(Date.now() / 1000)),
      amount_total: String(orderRecord.amount_total || 0),
      currency: String(orderRecord.currency || 'eur').slice(0, 10),
      payment_status: String(orderRecord.payment_status || m.payment_status || 'paid').slice(0, 32),
      payment_method: String(orderRecord.payment_method || m.payment_method || '').slice(0, 60),
      customer_email: String(orderRecord.customer_email || m.accountEmail || m.clientEmail || '').slice(0, 200),
    };
    for (const [k, v] of Object.entries(m)) {
      if (v !== undefined && v !== null && typeof v !== 'object') {
        cleanMeta[String(k).slice(0, 40)] = String(v).slice(0, 490);
      }
    }
    cleanMeta.payment_status = String(orderRecord.payment_status || m.payment_status || 'paid').slice(0, 32);
    if (orderRecord.payment_method) {
      cleanMeta.payment_method = String(orderRecord.payment_method).slice(0, 60);
    }

    const custs = await stripe.customers.list({ email: 'order@yonix.store', limit: 60 });
    const existing = custs.data.find(
      (c) => c.description === 'YONIX_CUSTOM_ORDER' && (c.name === orderRecord.id || c.metadata?.orderId === orderRecord.id)
    );
    if (existing) {
      await stripe.customers.update(existing.id, {
        name: String(orderRecord.id).slice(0, 120),
        metadata: cleanMeta,
      });
    } else {
      await stripe.customers.create({
        email: 'order@yonix.store',
        name: String(orderRecord.id).slice(0, 120),
        description: 'YONIX_CUSTOM_ORDER',
        metadata: cleanMeta,
      });
    }
  } catch (err) {
    console.warn('[orders:custom] Stripe persist warning:', err.message);
  }
}

export async function loadCustomOrdersFromStripe() {
  if (!stripe) return;
  try {
    const custs = await stripe.customers.list({ email: 'order@yonix.store', limit: 80 });
    for (const c of custs.data) {
      if (c.description !== 'YONIX_CUSTOM_ORDER') continue;
      const m = c.metadata || {};
      const sid = m.orderId || c.name;
      if (!sid || !String(sid).startsWith('cs_')) continue;
      const cEmail = (m.customer_email || m.accountEmail || m.clientEmail || '').toLowerCase().trim();
      const createdTs = parseInt(m.created, 10) || c.created || Math.floor(Date.now() / 1000);
      const amountTotal = parseInt(m.amount_total, 10) || 0;
      const reconstructed = {
        id: sid,
        created: createdTs,
        payment_status: m.payment_status || 'paid',
        payment_method: m.payment_method || '',
        amount_total: amountTotal,
        currency: m.currency || 'eur',
        customer_email: cEmail,
        customer_details: { email: cEmail },
        metadata: { ...m },
      };
      const cur = localOrders.get(sid);
      const curPaid = cur?.payment_status === 'paid';
      const recPaid = reconstructed.payment_status === 'paid';
      const curDelivered = cur?.metadata?.deliveryStatus === 'delivered' || Boolean(cur?.metadata?.deliveredProduct);
      const recDelivered = m.deliveryStatus === 'delivered' || Boolean(m.deliveredProduct);
      const curRank = (cur?.metadata?.paypalStatus === 'pending_manual_verification' ? 1 : 0) + (curPaid ? 2 : 0) + (curDelivered ? 4 : 0);
      const recRank = (m.paypalStatus === 'pending_manual_verification' ? 1 : 0) + (recPaid ? 2 : 0) + (recDelivered ? 4 : 0);
      if (!cur || recRank >= curRank) {
        localOrders.set(sid, reconstructed);
      }
    }
  } catch (err) {
    console.warn('[orders:custom] Stripe load warning:', err.message);
  }
}

function getClientIp(req) {
  const xff = req?.headers?.['x-forwarded-for'];
  if (xff) {
    const first = String(xff).split(',')[0].trim();
    if (first) return first.replace(/^::ffff:/, '');
  }
  const realIp = req?.headers?.['x-real-ip'] || req?.headers?.['cf-connecting-ip'] || req?.socket?.remoteAddress || '127.0.0.1';
  const clean = String(realIp).trim().replace(/^::ffff:/, '');
  return clean === '::1' ? '127.0.0.1' : clean;
}

export default async function handler(req, res) {
  const email = getAuthenticatedEmail(req);
  const urlPath = String(req.url || '').split('?')[0];
  let op = String(req.query?.op || '').trim();
  if (!op) {
    if (urlPath.endsWith('/download')) op = 'download';
    else if (urlPath.endsWith('/serve')) op = 'serve';
    else if (urlPath.endsWith('/portal')) op = 'portal';
  }
  if (op && ['download', 'serve', 'portal'].includes(op)) {
    return handleAccountExtraOp(op, req, res, { stripe, getAuthenticatedEmail, email });
  }
  const clientIp = getClientIp(req);


  // ── GET public : Liste des avis clients en direct (?action=reviews) ──
  if (req.method === 'GET' && req.query?.action === 'reviews') {
    const allReviews = await loadGlobalReviews();
    res.setHeader('Cache-Control', 'no-store, max-age=0');
    return res.status(200).json({
      ok: true,
      reviews: allReviews.slice(0, 100),
    });
  }

  // ── POST : Actions Publiques (Avis en direct), Utilisateur & Administration ──
  if (req.method === 'POST') {
    const body = req.body || {};
    const { action, adminKey } = body;


    // 0. Action publique / client : Ajouter un avis en direct
    if (action === 'add_review') {
      const rawName = String(body.name || email?.split('@')[0] || 'Client Vérifié').trim().slice(0, 40);
      const rawMsg = String(body.msg || '').trim().slice(0, 500);
      const rawProduct = String(body.product || 'Basic Fit Ultimate').trim().slice(0, 80);
      const rawServiceId = String(body.serviceId || '').trim().slice(0, 50);
      const rawTag = String(body.tag || '').trim();
      const rawStars = Math.max(1, Math.min(5, parseInt(body.stars, 10) || 5));
      const incomingImg = body.proofImage || body.proofImg || '';
      const rawProofImg = incomingImg && String(incomingImg).startsWith('data:image/')
        ? String(incomingImg).slice(0, 350000)
        : '';
      const productImg = resolveProductLogoPath(rawServiceId || rawProduct, body.productImage || body.productImg);

      if (!rawMsg || rawMsg.length < 2) {
        return res.status(400).json({ error: 'Écris un court message pour publier ton avis.' });
      }

      const now = new Date();
      let dateStr = body.date ? String(body.date).trim().slice(0, 32) : '';
      if (!dateStr) {
        try {
          dateStr = now.toLocaleDateString('fr-FR', { timeZone: 'Europe/Paris' }) + ' ' +
            now.toLocaleTimeString('fr-FR', { timeZone: 'Europe/Paris', hour: '2-digit', minute: '2-digit' });
        } catch {
          const pad = (n) => String(n).padStart(2, '0');
          dateStr = `${pad(now.getDate())}/${pad(now.getMonth() + 1)}/${now.getFullYear()} ${pad(now.getHours())}:${pad(now.getMinutes())}`;
        }
      }
      const initials = rawName
        .replace(/[^a-zA-Z0-9]/g, '')
        .slice(0, 2)
        .toUpperCase() || 'YX';

      const clientProvidedId = body.id && String(body.id).startsWith('rev_')
        ? String(body.id).slice(0, 60)
        : 'rev_' + Date.now() + '_' + crypto.randomBytes(3).toString('hex');

      const newReview = {
        id: clientProvidedId,
        name: rawName,
        date: dateStr,
        msg: rawMsg,
        product: rawProduct,
        serviceId: rawServiceId,
        productImg,
        productImage: productImg,
        tag: rawTag || (rawProduct.toLowerCase().includes('basic') ? 'green' : 'purple'),
        stars: rawStars,
        av: initials,
        proof: `Avis vérifié en direct · ${rawProduct}`,
        proofImg: rawProofImg,
        proofImage: rawProofImg,
        isLive: true,
        createdAt: Date.now(),
      };

      // Deduplicate in-memory list by id OR (name + msg)
      const sig = `${rawName.toLowerCase()}|${rawMsg.toLowerCase()}`;
      for (let i = liveReviews.length - 1; i >= 0; i--) {
        const r = liveReviews[i];
        const rSig = `${String(r.name || '').trim().toLowerCase()}|${String(r.msg || '').trim().toLowerCase()}`;
        if (r.id === newReview.id || rSig === sig) {
          liveReviews.splice(i, 1);
        }
      }

      liveReviews.unshift(newReview);
      if (liveReviews.length > 100) liveReviews.length = 100;

      await persistReviewToStripe(newReview);
      const allReviews = await loadGlobalReviews();

      sendOwnerDM(
        `⭐ **NOUVEL AVIS CLIENT EN DIRECT — YONIX**\n` +
        `👤 **Pseudo :** ${rawName}\n` +
        `📦 **Service / Produit :** ${rawProduct}\n` +
        `🌟 **Note :** ${'★'.repeat(rawStars)} (${rawStars}/5)\n` +
        `💬 **Avis :** ${rawMsg}`
      ).catch(() => {});

      return res.status(200).json({
        ok: true,
        review: newReview,
        reviews: allReviews.slice(0, 100),
      });
    }

    // 1. Actions d'administration (list_all, deliver, send_service_email, delete_review, admin_credit_wallet, admin_delete_order, admin_clear_orders, admin_confirm_paypal)
    if (
      action === 'list_all' ||
      action === 'deliver' ||
      action === 'send_service_email' ||
      action === 'delete_review' ||
      action === 'admin_credit_wallet' ||
      action === 'admin_delete_order' ||
      action === 'admin_clear_orders' ||
      action === 'admin_confirm_paypal'
    ) {
      if (!isAuthorizedAdmin(email, adminKey)) {
        return res.status(403).json({ error: 'Code administrateur invalide.' });
      }

      if (action === 'admin_confirm_paypal') {
        const orderId = String(body.orderId || '').trim();
        if (!orderId.startsWith('cs_pp_')) {
          return res.status(400).json({ error: 'Identifiant de commande PayPal invalide.' });
        }
        await loadCustomOrdersFromStripe();
        const ord = localOrders.get(orderId);
        if (!ord) {
          return res.status(404).json({ error: 'Commande PayPal introuvable.' });
        }
        ord.payment_status = 'paid';
        ord.payment_method = 'PayPal';
        ord.metadata = {
          ...(ord.metadata || {}),
          payment_status: 'paid',
          payment_method: 'PayPal',
          paypalStatus: 'verified_manual',
          paypalVerifiedAt: new Date().toISOString(),
        };
        localOrders.set(orderId, ord);
        await persistCustomOrderToStripe(ord);
        sendOwnerDM(
          `✅ **Paiement PayPal validé manuellement — YONIX**\n` +
          `• Commande : \`${orderId}\`\n` +
          `• Note : \`${ord.metadata?.paypalNote || '-'}\`\n` +
          `• Client : \`${ord.customer_email || '-'}\`\n` +
          `• Montant : **${ord.metadata?.priceRaw || ((ord.amount_total || 0) / 100).toFixed(2) + ' €'}**`
        ).catch(() => {});
        return res.status(200).json({ ok: true, order: formatSessionOrder(ord) });
      }

      if (action === 'admin_delete_order' || action === 'admin_clear_orders') {
        const ids = action === 'admin_clear_orders'
          ? (Array.isArray(body.orderIds) ? body.orderIds : [])
          : [body.orderId];
        const cleanIds = ids.map((x) => String(x || '').trim()).filter(Boolean);
        if (!cleanIds.length) {
          return res.status(400).json({ error: 'Identifiant de commande manquant.' });
        }
        await loadAdminHiddenOrders();
        for (const id of cleanIds) {
          adminHiddenOrders.add(shortOrderHash(id));
          localOrders.delete(id);
          localDeliveries.delete(id);
        }
        await persistAdminHiddenOrders();
        if (stripe) {
          try {
            const custs = await stripe.customers.list({ email: 'order@yonix.store', limit: 80 });
            for (const c of custs.data) {
              if (cleanIds.includes(c.name) || cleanIds.includes(c.metadata?.sessionId)) {
                await stripe.customers.del(c.id).catch(() => {});
              }
            }
          } catch {}
        }
        return res.status(200).json({ ok: true, deleted: cleanIds });
      }

      if (action === 'delete_review') {
        const { reviewId } = body;
        const idx = liveReviews.findIndex((r) => r.id === reviewId);
        if (idx !== -1) liveReviews.splice(idx, 1);
        if (stripe && reviewId) {
          try {
            const custs = await stripe.customers.list({ email: 'review@yonix.store', limit: 40 });
            for (const c of custs.data) {
              if (c.name === reviewId || (c.metadata?.meta && c.metadata.meta.includes(reviewId))) {
                await stripe.customers.del(c.id);
              }
            }
          } catch {}
        }
        const allReviews = await loadGlobalReviews();
        return res.status(200).json({ ok: true, reviews: allReviews.slice(0, 100) });
      }

      if (action === 'admin_credit_wallet') {
        const targetEmail = String(body.targetEmail || '').toLowerCase().trim();
        const amount = parseFloat(body.amount);
        const operation = body.operation === 'remove' || body.operation === 'subtract' ? 'remove' : 'add';
        const reason = String(body.reason || (operation === 'remove' ? 'Ajustement / Retrait solde' : 'Remboursement commande')).trim();

        if (!targetEmail || !targetEmail.includes('@')) {
          return res.status(400).json({ error: 'Adresse email du client invalide.' });
        }
        if (isNaN(amount) || amount <= 0) {
          return res.status(400).json({ error: 'Montant invalide. Entre un montant supérieur à 0€.' });
        }

        const { profile: targetProfile, cards: targetCards, stripeCust } = await getOrCreateProfileData(targetEmail);
        const currentBalance = parseFloat(targetProfile.walletBalance || 0);
        const rawNext = operation === 'remove' ? (currentBalance - amount) : (currentBalance + amount);
        const newBalance = Math.max(0, parseFloat(rawNext.toFixed(2)));
        const delta = parseFloat((newBalance - currentBalance).toFixed(2));

        await persistProfileData(targetEmail, {
          ...targetProfile,
          walletBalance: newBalance
        }, targetCards, stripeCust);

        try {
          const sign = delta >= 0 ? '+' : '';
          await sendOwnerDM(
            `💰 **Ajustement Portefeuille Effectué (${operation === 'remove' ? 'Retrait' : 'Ajout'})**\n• Client : \`${targetEmail}\`\n• Variation : **${sign}${delta.toFixed(2)}€**\n• Nouveau Solde : **${newBalance.toFixed(2)}€**\n• Motif : ${reason}`
          );
        } catch (err) {}

        return res.status(200).json({
          ok: true,
          email: targetEmail,
          operation,
          addedAmount: delta,
          newBalance,
          message: `Solde de ${targetEmail} mis à jour (${delta >= 0 ? '+' : ''}${delta.toFixed(2)}€) -> ${newBalance.toFixed(2)}€`
        });
      }

      if (action === 'list_all') {
        await loadCustomOrdersFromStripe();
        await loadAdminHiddenOrders();
        const notHidden = (o) => !adminHiddenOrders.has(shortOrderHash(o.id));
        const isVisibleOrder = (s) =>
          s.payment_status === 'paid' ||
          s.payment_status === 'pending_verification' ||
          s.metadata?.paypalStatus === 'pending_manual_verification';
        const directList = Array.from(localOrders.values())
          .filter(isVisibleOrder)
          .map(formatSessionOrder)
          .filter(notHidden);

        if (!stripe) {
          directList.sort((a, b) => (b.date || 0) - (a.date || 0));
          return res.status(200).json({ ok: true, orders: directList, reviews: liveReviews.slice(0, 50) });
        }

        try {
          const sessions = await stripe.checkout.sessions.list({ limit: 100 });
          const stripeOrders = sessions.data
            .filter((s) => s.payment_status === 'paid')
            .map(formatSessionOrder)
            .filter(notHidden);
          const seenIds = new Set(stripeOrders.map((o) => o.id));
          const merged = [
            ...directList.filter((o) => !seenIds.has(o.id)),
            ...stripeOrders,
          ].sort((a, b) => (b.date || 0) - (a.date || 0));
          return res.status(200).json({ ok: true, orders: merged, reviews: liveReviews.slice(0, 50) });
        } catch (err) {
          console.error('[orders:list_all] Stripe error:', err.message);
          return res.status(200).json({ ok: true, orders: directList, reviews: liveReviews.slice(0, 50) });
        }
      }

      if (action === 'send_service_email') {
        const targetEmail = String(body.customerEmail || '').trim().toLowerCase();
        const serviceId = String(body.serviceId || 'basic-fit').trim();
        const serviceName = String(body.serviceName || 'Basic Fit Ultimate').trim();
        const serviceCategory = String(body.serviceCategory || 'Services Premium').trim();
        const serviceImage = resolveProductLogoPath(serviceId || serviceName, body.serviceImage);
        const customMessage = String(
          body.customMessage ||
          `Ton service ${serviceName} est prêt et activé ! Miaouss te remercie pour ta confiance. Notre support Discord est ouvert 24/7.`
        ).trim();
        const deliveredProduct = String(body.deliveredProduct || '').trim();
        const deliveredFile = String(body.deliveredFile || '').trim();

        if (!targetEmail || !targetEmail.includes('@')) {
          return res.status(400).json({ error: 'Indique une adresse email client valide.' });
        }

        const origin = getSiteOrigin(req);
        const emailSubject = `Ton service ${serviceName} est activé — YONIX`;
        const emailHtml = buildProductDeliveryEmail({
          origin,
          customerEmail: targetEmail,
          serviceId,
          serviceName,
          serviceCategory,
          serviceImage,
          customMessage,
          deliveredProduct,
          deliveredFile,
          sessionId: body.sessionId || '',
        });

        const emailResult = await sendEmailViaResend({
          to: targetEmail,
          subject: emailSubject,
          html: emailHtml,
        });

        // Crée également une commande livrée sur le profil du client si aucune sessionId n'était fournie
        const sid = body.sessionId && String(body.sessionId).startsWith('cs_')
          ? String(body.sessionId)
          : `cs_live_${Date.now()}_${crypto.randomBytes(3).toString('hex')}`;
        const nowTs = Math.floor(Date.now() / 1000);

        localDeliveries.set(sid, {
          customerEmail: targetEmail,
          serviceId,
          serviceName,
          serviceCategory,
          serviceImage,
          customMessage,
          deliveredProduct,
          deliveredFile: deliveredFile || null,
          deliveredAt: nowTs,
        });

        if (!localOrders.has(sid)) {
          localOrders.set(sid, {
            id: sid,
            created: nowTs,
            payment_status: 'paid',
            amount_total: 0,
            currency: 'eur',
            customer_email: targetEmail,
            customer_details: { email: targetEmail },
            metadata: {
              accountEmail: targetEmail,
              productName: serviceName,
              tierName: serviceCategory,
              priceRaw: 'Activé',
              serviceId,
              serviceName,
              serviceCategory,
              serviceImage,
              customMessage: customMessage.slice(0, 490),
              deliveredProduct: deliveredProduct.slice(0, 490),
              deliveryStatus: 'delivered',
              deliveredAt: String(nowTs),
            },
          });
        }

        await persistCustomOrderToStripe(localOrders.get(sid));

        return res.status(200).json({
          ok: true,
          emailSent: emailResult.sent,
          emailReason: emailResult.reason || null,
          emailSubject,
          emailTo: targetEmail,
          emailHtml,
          order: formatSessionOrder(localOrders.get(sid)),
        });
      }

      if (action === 'deliver') {
        const {
          sessionId,
          deliveredProduct,
          deliveredFile,
          serviceId: rawServiceId,
          serviceName: rawServiceName,
          serviceCategory: rawServiceCategory,
          serviceImage: rawServiceImage,
          customMessage: rawCustomMessage,
          customerEmail: rawCustomerEmail,
          sendEmail = true,
        } = body;

        if (!sessionId || !String(sessionId).startsWith('cs_')) {
          return res.status(400).json({ error: 'Identifiant de commande (sessionId) invalide.' });
        }
        const productText = String(deliveredProduct || '').trim();
        const fileText = String(deliveredFile || '').trim();
        const customMessage = String(rawCustomMessage || '').trim();
        if (!productText && !fileText && !customMessage) {
          return res.status(400).json({ error: 'Entre le message ou le produit (clé, accès, lien) à envoyer au client.' });
        }

        const isCustomSession = /^cs_(direct|live|pp)_/.test(String(sessionId));
        if (!localOrders.has(sessionId) && isCustomSession) {
          await loadCustomOrdersFromStripe();
        }

        const directOrd = localOrders.get(sessionId);
        const fallbackProdName =
          directOrd?.metadata?.productName ||
          'Service YONIX';
        const serviceName = String(rawServiceName || fallbackProdName).trim();
        const serviceId = String(rawServiceId || serviceName).trim();
        const serviceCategory = String(rawServiceCategory || 'Service Activé').trim();
        const serviceImage = resolveProductLogoPath(serviceId || serviceName, rawServiceImage);
        const targetEmail = String(
          rawCustomerEmail ||
          directOrd?.metadata?.accountEmail ||
          directOrd?.customer_email ||
          ''
        ).trim().toLowerCase();

        const nowTs = Math.floor(Date.now() / 1000);
        localDeliveries.set(sessionId, {
          customerEmail: targetEmail,
          serviceId,
          serviceName,
          serviceCategory,
          serviceImage,
          customMessage,
          deliveredProduct: productText,
          deliveredFile: fileText || null,
          deliveredAt: nowTs,
        });

        const origin = getSiteOrigin(req);
        const emailSubject = `Ton service ${serviceName} est activé — YONIX`;
        const emailHtml = buildProductDeliveryEmail({
          origin,
          customerEmail: targetEmail,
          serviceId,
          serviceName,
          serviceCategory,
          serviceImage,
          customMessage:
            customMessage ||
            `Ton service ${serviceName} est prêt et activé ! Miaouss te remercie pour ta confiance. Notre support Discord est ouvert 24/7.`,
          deliveredProduct: productText,
          deliveredFile: fileText,
          sessionId,
        });

        let emailResult = { sent: false, reason: 'Email non demandé' };
        if (sendEmail && targetEmail && targetEmail.includes('@')) {
          emailResult = await sendEmailViaResend({
            to: targetEmail,
            subject: emailSubject,
            html: emailHtml,
          });
        }

        const saveAndReturnCustomOrder = async (baseOrd) => {
          const tsMatch = String(sessionId).match(/^cs_(?:direct|live)_(\d{10,13})_/);
          const inferredCreated = tsMatch
            ? (tsMatch[1].length === 13 ? Math.floor(parseInt(tsMatch[1], 10) / 1000) : parseInt(tsMatch[1], 10))
            : nowTs;
          const ordObj = baseOrd || {
            id: sessionId,
            created: inferredCreated,
            payment_status: 'paid',
            amount_total: 0,
            currency: 'eur',
            customer_email: targetEmail,
            customer_details: { email: targetEmail },
            metadata: {
              accountEmail: targetEmail,
              clientEmail: targetEmail,
              productName: fallbackProdName,
              tierName: serviceCategory,
              priceRaw: '',
            },
          };
          ordObj.customer_email = targetEmail || ordObj.customer_email || '';
          ordObj.customer_details = { ...(ordObj.customer_details || {}), email: ordObj.customer_email };
          ordObj.metadata = {
            ...(ordObj.metadata || {}),
            ...(targetEmail ? { accountEmail: targetEmail, clientEmail: targetEmail } : {}),
            deliveryStatus: 'delivered',
            serviceId: serviceId.slice(0, 100),
            serviceName: serviceName.slice(0, 150),
            serviceCategory: serviceCategory.slice(0, 100),
            serviceImage: serviceImage.slice(0, 200),
            customMessage: customMessage.slice(0, 490),
            deliveredProduct: productText.slice(0, 490),
            deliveredProduct2: productText.slice(490, 980),
            deliveredAt: String(nowTs),
            ...(fileText ? { deliveredFile: fileText.slice(0, 490), downloadFile: fileText.slice(0, 490) } : {}),
          };
          localOrders.set(sessionId, ordObj);
          await persistCustomOrderToStripe(ordObj);
          return res.status(200).json({
            ok: true,
            order: formatSessionOrder(ordObj),
            emailSent: emailResult.sent,
            emailReason: emailResult.reason || null,
            emailSubject,
            emailTo: targetEmail,
            emailHtml,
          });
        };

        if (directOrd || isCustomSession) {
          return await saveAndReturnCustomOrder(directOrd);
        }

        if (!stripe) {
          return await saveAndReturnCustomOrder(null);
        }

        try {
          const currentSession = await stripe.checkout.sessions.retrieve(sessionId);
          const existingMeta = currentSession.metadata || {};
          const resolvedEmail =
            targetEmail ||
            (
              existingMeta.accountEmail ||
              currentSession.customer_details?.email ||
              currentSession.customer_email ||
              existingMeta.clientEmail ||
              ''
            ).toLowerCase();

          if (sendEmail && !emailResult.sent && resolvedEmail && resolvedEmail.includes('@') && !targetEmail) {
            emailResult = await sendEmailViaResend({
              to: resolvedEmail,
              subject: emailSubject,
              html: emailHtml,
            });
          }

          const part1 = productText.slice(0, 490);
          const part2 = productText.slice(490, 980);

          const updatedMeta = {
            ...existingMeta,
            deliveryStatus: 'delivered',
            serviceId: serviceId.slice(0, 100),
            serviceName: serviceName.slice(0, 150),
            serviceCategory: serviceCategory.slice(0, 100),
            serviceImage: serviceImage.slice(0, 200),
            customMessage: customMessage.slice(0, 490),
            deliveredProduct: part1,
            deliveredProduct2: part2,
            deliveredAt: String(nowTs),
            ...(fileText ? { deliveredFile: fileText.slice(0, 490) } : {}),
          };

          const updatedSession = await stripe.checkout.sessions.update(sessionId, {
            metadata: updatedMeta,
          });

          return res.status(200).json({
            ok: true,
            order: formatSessionOrder(updatedSession),
            emailSent: emailResult.sent,
            emailReason: emailResult.reason || null,
            emailSubject,
            emailTo: resolvedEmail,
            emailHtml,
          });
        } catch (err) {
          return await saveAndReturnCustomOrder(directOrd);
        }
      }
    }

    // 2. Actions Utilisateur (connexion requise)
    if (!email) {
      return res.status(401).json({ error: 'Tu dois être connecté pour modifier ton profil.' });
    }

    if (action === 'delete_order' || action === 'clear_orders') {
      const ids = action === 'clear_orders'
        ? (Array.isArray(body.orderIds) ? body.orderIds : [])
        : [body.orderId];
      const cleanIds = ids.map((x) => String(x || '').trim()).filter(Boolean);
      if (!cleanIds.length) {
        return res.status(400).json({ error: 'Identifiant de commande manquant.' });
      }
      const { profile, cards, stripeCust } = await getOrCreateProfileData(email);
      const nextHashes = new Set(profile.hiddenOrderHashes || []);
      for (const id of cleanIds) nextHashes.add(shortOrderHash(id));
      await persistProfileData(email, { ...profile, hiddenOrderHashes: [...nextHashes] }, cards, stripeCust);
      return res.status(200).json({ ok: true, deleted: cleanIds });
    }

    if (action === 'claim_streak') {
      const result = await claimDailyStreak({
        email,
        getOrCreateProfileData,
        persistProfileData,
      });
      if (!result.ok) {
        return res.status(result.status || 400).json({ error: result.error, streak: result.streak });
      }
      return res.status(200).json(result);
    }

    const { profile, cards, stripeCust } = await getOrCreateProfileData(email);

    // ── Action : Modifier le profil (nom, pseudo Discord, bio, photo de profil) ──
    if (action === 'update_profile') {
      const displayName = body.displayName !== undefined ? String(body.displayName).trim().slice(0, 60) : profile.displayName;
      const discordTag = body.discordTag !== undefined ? String(body.discordTag).trim().slice(0, 60) : profile.discordTag;
      const bio = body.bio !== undefined ? String(body.bio).trim().slice(0, 160) : profile.bio;
      const avatarUrl = body.avatarUrl !== undefined ? String(body.avatarUrl).trim() : profile.avatarUrl;

      if (!displayName) {
        return res.status(400).json({ error: 'Le nom ou pseudo du profil ne peut pas être vide.' });
      }

      const saved = await persistProfileData(
        email,
        { ...profile, displayName, discordTag, bio, avatarUrl },
        cards,
        stripeCust
      );

      return res.status(200).json({ ok: true, profile: saved.profile });
    }

    // ── Action : Envoyer un code de sécurité sur le 06 / 07 ──
    if (action === 'send_phone_code') {
      const parsed = normalizeFrenchPhone(body.phone);
      if (!parsed) {
        return res.status(400).json({
          error: 'Entre un numéro mobile valide commençant par 06 ou 07 (10 chiffres, ex: 06 12 34 56 78).',
        });
      }

      const code = String(crypto.randomInt(100000, 999999));
      phoneCodes.set(email.toLowerCase(), {
        phone: parsed.formatted,
        e164: parsed.e164,
        code,
        expiresAt: Date.now() + 10 * 60 * 1000,
      });

      // Notification optionnelle Discord
      sendOwnerDM(`🔐 **Vérification Sécurité 06 YONIX**\nCompte : \`${email}\`\nNuméro : \`${parsed.formatted}\`\nCode généré : **${code}**`).catch(() => {});

      return res.status(200).json({
        ok: true,
        formattedPhone: parsed.formatted,
        verificationCode: code,
        message: `Code de sécurité généré pour le ${parsed.formatted}.`,
      });
    }

    // ── Action : Vérifier le code 06 et activer la double sécurité ──
    if (action === 'verify_phone_code') {
      const pending = phoneCodes.get(email.toLowerCase());
      const submittedCode = String(body.code || '').replace(/\s/g, '');

      if (!pending || Date.now() > pending.expiresAt) {
        return res.status(400).json({ error: 'Le code a expiré. Demande un nouveau code.' });
      }
      if (submittedCode !== pending.code) {
        return res.status(400).json({ error: 'Code de vérification incorrect.' });
      }

      phoneCodes.delete(email.toLowerCase());
      const saved = await persistProfileData(
        email,
        {
          ...profile,
          phone: pending.formatted,
          phoneVerified: true,
          twoFactorPhone: true,
        },
        cards,
        stripeCust
      );

      return res.status(200).json({
        ok: true,
        profile: saved.profile,
        message: 'Numéro 06 vérifié et sécurité renforcée activée !',
      });
    }

    // ── Action : Activer / Désactiver la double sécurité 06 ──
    if (action === 'toggle_2fa_phone') {
      if (!profile.phone || !profile.phoneVerified) {
        return res.status(400).json({ error: 'Vérifie d\'abord ton numéro 06 avant d\'activer cette option.' });
      }
      const nextState = body.enabled !== undefined ? Boolean(body.enabled) : !profile.twoFactorPhone;
      const saved = await persistProfileData(
        email,
        { ...profile, twoFactorPhone: nextState },
        cards,
        stripeCust
      );
      return res.status(200).json({ ok: true, profile: saved.profile });
    }

    // ── Action : Supprimer le numéro 06 ──
    if (action === 'remove_phone') {
      const saved = await persistProfileData(
        email,
        { ...profile, phone: '', phoneVerified: false, twoFactorPhone: false },
        cards,
        stripeCust
      );
      return res.status(200).json({ ok: true, profile: saved.profile });
    }

    // ── Action : Modifier le mot de passe du compte ──
    if (action === 'change_password') {
      const { currentPassword, newPassword } = body;
      if (!newPassword || String(newPassword).length < 6) {
        return res.status(400).json({ error: 'Le nouveau mot de passe doit contenir au moins 6 caractères.' });
      }

      const acct = await findUserAccount(email.toLowerCase());
      if (acct && acct.passwordHash && acct.passwordSalt && currentPassword) {
        const currentHash = hashPassword(currentPassword, acct.passwordSalt);
        const a = Buffer.from(currentHash, 'hex');
        const b = Buffer.from(acct.passwordHash, 'hex');
        if (a.length !== b.length || !crypto.timingSafeEqual(a, b)) {
          return res.status(401).json({ error: 'Mot de passe actuel incorrect.' });
        }
      }

      const newSalt = crypto.randomBytes(16).toString('hex');
      const newHash = hashPassword(newPassword, newSalt);
      await saveUserAccount(email.toLowerCase(), newSalt, newHash, acct?.customer || stripeCust);

      return res.status(200).json({ ok: true, message: 'Mot de passe mis à jour avec succès.' });
    }

    // ── Action : Enregistrer une carte bancaire sur le compte ──
    if (action === 'save_card') {
      const rawNum = String(body.cardNumber || '').replace(/\D/g, '');
      const exp = String(body.exp || '').trim();
      const cvv = String(body.cvv || '').replace(/\D/g, '');
      const holderName = String(body.name || '').trim().toUpperCase();

      if (rawNum.length < 15 || rawNum.length > 19) {
        return res.status(400).json({ error: 'Numéro de carte bancaire invalide (15 à 16 chiffres requis).' });
      }
      const expMatch = exp.match(/^(0[1-9]|1[0-2])\/(\d{2})$/);
      if (!expMatch) {
        return res.status(400).json({ error: 'Date d\'expiration invalide (format MM/AA requis).' });
      }
      const expMonth = parseInt(expMatch[1], 10);
      const expYear = 2000 + parseInt(expMatch[2], 10);
      const now = new Date();
      if (expYear < now.getFullYear() || (expYear === now.getFullYear() && expMonth < now.getMonth() + 1)) {
        return res.status(400).json({ error: 'Cette carte bancaire est expirée.' });
      }
      if (cvv.length < 3 || cvv.length > 4) {
        return res.status(400).json({ error: 'Code CVV invalide (3 ou 4 chiffres).' });
      }
      if (!holderName || holderName.length < 2) {
        return res.status(400).json({ error: 'Indique le nom figurant sur la carte bancaire.' });
      }

      const brand = rawNum.startsWith('4')
        ? 'VISA'
        : /^5[1-5]/.test(rawNum) || /^2[2-7]/.test(rawNum)
        ? 'MASTERCARD'
        : /^3[47]/.test(rawNum)
        ? 'AMEX'
        : 'CB';

      const last4 = rawNum.slice(-4);
      const cardId = 'card_' + crypto.randomBytes(6).toString('hex');

      const filtered = cards.filter(c => !(c.last4 === last4 && c.brand === brand));
      const newCard = {
        id: cardId,
        brand,
        last4,
        exp,
        name: holderName,
        isDefault: true,
        source: 'account',
      };

      const nextCards = [
        newCard,
        ...filtered.map(c => ({ ...c, isDefault: false })),
      ];

      const saved = await persistProfileData(email, profile, nextCards, stripeCust);
      return res.status(200).json({ ok: true, cards: saved.cards });
    }

    // ── Action : Définir une carte bancaire par défaut ──
    if (action === 'set_default_card') {
      const { cardId } = body;
      const nextCards = cards.map(c => ({
        ...c,
        isDefault: c.id === cardId,
      }));
      const saved = await persistProfileData(email, profile, nextCards, stripeCust);
      return res.status(200).json({ ok: true, cards: saved.cards });
    }

    // ── Action : Supprimer une carte bancaire ──
    if (action === 'delete_card') {
      const { cardId } = body;
      if (stripe && String(cardId || '').startsWith('pm_')) {
        try {
          await stripe.paymentMethods.detach(cardId);
        } catch (e) {
          console.warn('[profile] Stripe PM detach warning:', e.message);
        }
      }
      const nextCards = cards.filter(c => c.id !== cardId);
      if (nextCards.length > 0 && !nextCards.some(c => c.isDefault)) {
        nextCards[0].isDefault = true;
      }
      const saved = await persistProfileData(email, profile, nextCards, stripeCust);
      return res.status(200).json({ ok: true, cards: saved.cards });
    }

    // ── Action : Ouvrir une session Stripe Setup sécurisée (3D Secure) pour lier une carte ──
    if (action === 'create_setup_session') {
      if (!stripe) {
        return res.status(500).json({ error: 'Stripe n\'est pas configuré sur le serveur.' });
      }
      try {
        let custId = stripeCust?.id;
        if (!custId) {
          const created = await stripe.customers.create({
            email: email.toLowerCase(),
            name: profile.displayName || undefined,
            phone: profile.phone || undefined,
            metadata: { accountVerified: 'true' },
          });
          custId = created.id;
        }
        const setupSession = await stripe.checkout.sessions.create({
          payment_method_types: ['card'],
          mode: 'setup',
          customer: custId,
          success_url: `${SITE_URL}/profile?card_saved=1`,
          cancel_url: `${SITE_URL}/profile?tab=payment`,
        });
        return res.status(200).json({ ok: true, url: setupSession.url });
      } catch (err) {
        console.error('[orders:create_setup_session] Stripe error:', err.message);
        return res.status(500).json({ error: err.message });
      }
    }

    return res.status(400).json({ error: 'Action invalide.' });
  }

  // ── GET : Récupération du profil, des cartes bancaires et des commandes du client connecté ──
  if (req.method !== 'GET') {
    return res.status(405).json({ error: 'Method not allowed' });
  }

  if (!email) {
    return res.status(401).json({ error: 'Non authentifié.' });
  }

  const { profile, cards } = await getOrCreateProfileData(email);
  const hiddenSet = new Set(profile.hiddenOrderHashes || []);
  const target = email.toLowerCase().trim();
  await loadCustomOrdersFromStripe();

  const isVisibleUserOrder = (s) =>
    s.payment_status === 'paid' ||
    s.payment_status === 'pending_verification' ||
    s.metadata?.paypalStatus === 'pending_manual_verification';

  const directUserOrders = Array.from(localOrders.values())
    .filter((s) => {
      if (!isVisibleUserOrder(s)) return false;
      const mEmail = (s.metadata?.accountEmail || '').toLowerCase().trim();
      const cEmail = (s.customer_details?.email || s.customer_email || '').toLowerCase().trim();
      return mEmail === target || cEmail === target;
    })
    .map(formatSessionOrder)
    .filter((o) => !hiddenSet.has(shortOrderHash(o.id)));

  if (!stripe) {
    directUserOrders.sort((a, b) => (b.date || 0) - (a.date || 0));
    return res.status(200).json({
      email,
      isAdmin: isAuthorizedAdmin(email, null),
      walletBalance: Number(profile.walletBalance || 0),
      profile,
      streak: computeStreakState(profile),
      cards,
      orders: directUserOrders,
    });
  }

  try {
    const sessions = await stripe.checkout.sessions.list({
      limit: 100,
    });

    const stripeOrders = sessions.data
      .filter((s) => {
        if (s.payment_status !== 'paid') return false;
        const mEmail = (s.metadata?.accountEmail || '').toLowerCase().trim();
        const cEmail = (s.customer_details?.email || s.customer_email || '').toLowerCase().trim();
        return mEmail === target || cEmail === target;
      })
      .map(formatSessionOrder)
      .filter((o) => !hiddenSet.has(shortOrderHash(o.id)));

    const seenIds = new Set(stripeOrders.map((o) => o.id));
    const orders = [
      ...directUserOrders.filter((o) => !seenIds.has(o.id)),
      ...stripeOrders,
    ].sort((a, b) => (b.date || 0) - (a.date || 0));

    return res.status(200).json({
      email,
      isAdmin: isAuthorizedAdmin(email, null),
      walletBalance: Number(profile.walletBalance || 0),
      profile,
      streak: computeStreakState(profile),
      cards,
      orders,
    });
  } catch (err) {
    console.error('[orders] Stripe error:', err.message);
    return res.status(200).json({
      email,
      isAdmin: isAuthorizedAdmin(email, null),
      walletBalance: Number(profile.walletBalance || 0),
      profile,
      streak: computeStreakState(profile),
      cards,
      orders: directUserOrders,
    });
  }
}
