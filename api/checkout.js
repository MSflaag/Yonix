// api/checkout.js — Paiement Direct par Carte Bancaire + Stripe Checkout + Discord notify
// Connexion obligatoire (yonix_session ou x-yonix-token) + domaine email vérifié
// Supporte le paiement direct par Carte Bancaire sur le site (avec ou sans STRIPE_SECRET_KEY) et Stripe Checkout

import Stripe from 'stripe';
import crypto from 'crypto';
import { buildOrderMessage, sendOwnerDM } from '../lib/notify.js';
import { getAuthenticatedEmail, validateVerifiedEmail, findUserAccount } from './auth/send-link.js';
import { validateUserRouletteCode, markUserRouletteCodeUsed } from './roulette.js';
import { getOrCreateProfileData, persistProfileData, persistCustomOrderToStripe, loadCustomOrdersFromStripe } from './account/orders.js';
import {
  PAYPAL_EMAIL,
  PAYPAL_ME_HANDLE,
  buildPayPalMeUrl,
  isPayPalApiConfigured,
  isPayPalGmailConfigured,
  verifyPayPalGmailSecret,
  isOfficialPayPalSender,
  extractPayPalNoteFromText,
  parseEurAmountCentsFromText,
  isOutgoingPayPalEmail,
  generatePayPalNote,
  findMatchingPayPalTransaction,
} from '../lib/paypal.js';

const stripeKey = (process.env.STRIPE_SECRET_KEY || '').trim();
const isRealStripeKey =
  Boolean(stripeKey) &&
  (stripeKey.startsWith('sk_live_') || stripeKey.startsWith('sk_test_')) &&
  !stripeKey.includes('...');

const stripe = isRealStripeKey
  ? new Stripe(stripeKey, { apiVersion: '2023-10-16' })
  : null;

// Stores partagés en mémoire pour les commandes et profils (en complément de Stripe)
const localOrders = globalThis.__yonixOrders || (globalThis.__yonixOrders = new Map());
const localProfiles = globalThis.__yonixProfiles || (globalThis.__yonixProfiles = new Map());
const claimedPaypalTx = globalThis.__yonixPaypalClaimedTx || (globalThis.__yonixPaypalClaimedTx = new Set());
const claimedPaypalGmailIds = globalThis.__yonixPaypalGmailIds || (globalThis.__yonixPaypalGmailIds = new Set());

function syncClaimedPaypalTxFromOrders() {
  for (const ord of localOrders.values()) {
    const txId = String(ord?.metadata?.paypalTxId || '').trim();
    if (txId) claimedPaypalTx.add(txId);
    const gmId = String(ord?.metadata?.paypalGmailMsgId || '').trim();
    if (gmId) claimedPaypalGmailIds.add(gmId);
  }
}

function collectExistingPaypalNotes() {
  const notes = new Set();
  for (const ord of localOrders.values()) {
    const n = String(ord?.metadata?.paypalNote || '').trim().toUpperCase();
    if (n) notes.add(n);
  }
  return notes;
}

function isStripeAccountRestrictedError(err) {
  if (!err) return false;
  const msg = String(err.message || '').toLowerCase();
  const code = String(err.code || err.raw?.code || '').toLowerCase();
  return (
    msg.includes('cannot currently make live charges') ||
    msg.includes('charges_disabled') ||
    msg.includes('account_invalid') ||
    code === 'account_invalid' ||
    code === 'charges_disabled'
  );
}

function sendStripeMaintenanceResponse(res) {
  return res.status(503).json({
    error: 'Paiement temporairement indisponible (vérification Stripe en cours).',
    isStripeVerification: true,
    discordUrl: 'https://discord.gg/hWxTCnyVka',
    discordMessage: 'Ouvre un ticket sur notre serveur Discord pour régler immédiatement par PayPal, Crypto, Virement ou Carte.',
  });
}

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

// Parse a French price string like "25€" or "119,99€" → integer cents
function parsePriceCents(raw) {
  if (!raw) return null;
  const str = String(raw);
  const m = str.match(/(\d+(?:[.,]\d+)?)/);
  if (!m) return null;
  const euros = parseFloat(m[1].replace(',', '.'));
  if (!Number.isFinite(euros)) return null;
  return Math.round(euros * 100);
}

export function detectBrand(rawNum) {
  if (rawNum.startsWith('4')) return 'VISA';
  if (/^5[1-5]/.test(rawNum) || /^2[2-7]/.test(rawNum)) return 'MASTERCARD';
  if (/^3[47]/.test(rawNum)) return 'AMEX';
  return 'CB';
}

function isValidLuhn(numStr) {
  const digits = String(numStr || '').replace(/\D/g, '');
  if (digits.length < 15 || digits.length > 19) return false;
  if (/^(\d)\1+$/.test(digits)) return false;
  let sum = 0;
  let shouldDouble = false;
  for (let i = digits.length - 1; i >= 0; i--) {
    let d = parseInt(digits.charAt(i), 10);
    if (shouldDouble) {
      d *= 2;
      if (d > 9) d -= 9;
    }
    sum += d;
    shouldDouble = !shouldDouble;
  }
  return sum % 10 === 0;
}

export function validateCardInput(card) {
  if (!card || typeof card !== 'object') {
    return { ok: false, error: 'Informations de carte bancaire manquantes.' };
  }
  const rawNum = String(card.cardNumber || '').replace(/\D/g, '');
  const exp = String(card.exp || '').trim();
  const cvv = String(card.cvv || '').replace(/\D/g, '');
  const holderName = String(card.name || '').trim().toUpperCase();

  if (rawNum.length < 15 || rawNum.length > 19 || !isValidLuhn(rawNum)) {
    return { ok: false, error: 'Numéro de carte bancaire invalide (vérifie les 16 chiffres de ta carte).' };
  }
  const expMatch = exp.match(/^(0[1-9]|1[0-2])\/(\d{2})$/);
  if (!expMatch) {
    return { ok: false, error: 'Date d\'expiration invalide (format MM/AA requis).' };
  }
  const expMonth = parseInt(expMatch[1], 10);
  const expYear = 2000 + parseInt(expMatch[2], 10);
  const now = new Date();
  if (expYear < now.getFullYear() || (expYear === now.getFullYear() && expMonth < now.getMonth() + 1)) {
    return { ok: false, error: 'Cette carte bancaire est expirée.' };
  }
  if (cvv.length < 3 || cvv.length > 4 || /^0+$/.test(cvv)) {
    return { ok: false, error: 'Code CVV invalide (3 ou 4 chiffres requis).' };
  }
  if (!holderName || holderName.length < 2) {
    return { ok: false, error: 'Indique le nom du titulaire figurant sur la carte bancaire.' };
  }

  return {
    ok: true,
    brand: detectBrand(rawNum),
    last4: rawNum.slice(-4),
    exp,
    name: holderName,
  };
}

export default async function handler(req, res) {
  if (req.method !== 'POST') {
    return res.status(405).json({ error: 'Method not allowed' });
  }

  // 0. Webhook sécurisé Google Apps Script (auto-vérification PayPal Entre proches via Gmail)
  if (req.body && req.body.action === 'paypal_gmail_webhook') {
    if (!isPayPalGmailConfigured()) {
      return res.status(503).json({ ok: false, error: 'PAYPAL_GMAIL_SECRET non configuré sur le serveur.' });
    }
    const providedSecret = req.headers?.['x-yonix-paypal-secret'] || req.body?.secret || '';
    if (!verifyPayPalGmailSecret(providedSecret)) {
      return res.status(401).json({ ok: false, error: 'Secret webhook invalide.' });
    }

    const from = String(req.body.from || '').trim();
    if (!isOfficialPayPalSender(from)) {
      return res.status(200).json({ ok: false, matched: false, reason: 'untrusted_sender' });
    }

    const subject = String(req.body.subject || '').slice(0, 300);
    const bodyText = String(req.body.body || '').slice(0, 12000);
    const combinedText = `${subject}\n${bodyText}`;

    if (isOutgoingPayPalEmail(`${subject}\n${bodyText.slice(0, 1500)}`)) {
      return res.status(200).json({ ok: false, matched: false, reason: 'outgoing_email' });
    }

    const cleanNote =
      extractPayPalNoteFromText(req.body.note || '') ||
      extractPayPalNoteFromText(combinedText);
    if (!cleanNote) {
      return res.status(200).json({ ok: false, matched: false, reason: 'no_note_found' });
    }

    const cleanMsgId = String(req.body.messageId || '').trim().slice(0, 120);
    const cleanTxId = String(req.body.txId || '').trim().replace(/[^A-Za-z0-9_-]/g, '').slice(0, 64);
    const payerEmail = String(req.body.payerEmail || '').trim().toLowerCase().slice(0, 180);

    const amountCents =
      (req.body.amountEur !== undefined && req.body.amountEur !== ''
        ? parseEurAmountCentsFromText(String(req.body.amountEur))
        : null) ||
      parseEurAmountCentsFromText(combinedText);
    if (!amountCents || amountCents < 1) {
      return res.status(200).json({ ok: false, matched: false, reason: 'invalid_eur_amount' });
    }

    await loadCustomOrdersFromStripe();
    syncClaimedPaypalTxFromOrders();

    if ((cleanMsgId && claimedPaypalGmailIds.has(cleanMsgId)) || (cleanTxId && claimedPaypalTx.has(cleanTxId))) {
      return res.status(200).json({ ok: true, matched: false, replay: true, reason: 'already_claimed' });
    }

    const matchedOrder = Array.from(localOrders.values()).find((ord) => {
      if (!ord || !String(ord.id || '').startsWith('cs_pp_')) return false;
      if (ord.payment_status === 'paid') return false;
      return String(ord.metadata?.paypalNote || '').trim().toUpperCase() === cleanNote;
    });

    if (!matchedOrder) {
      return res.status(200).json({ ok: false, matched: false, reason: 'order_not_found', note: cleanNote });
    }

    if (amountCents < Math.max(1, (matchedOrder.amount_total || 0) - 1)) {
      sendOwnerDM(
        `⚠️ **Paiement PayPal Gmail sous-montant — YONIX**\n` +
        `• Commande : \`${matchedOrder.id}\`\n` +
        `• Note : \`${cleanNote}\`\n` +
        `• Reçu : **${(amountCents / 100).toFixed(2)} €** / Attendu : **${((matchedOrder.amount_total || 0) / 100).toFixed(2)} €**\n` +
        `• Email PayPal : \`${payerEmail || '-'}\``
      ).catch(() => {});
      return res.status(200).json({
        ok: false,
        matched: false,
        reason: 'amount_too_low',
        expectedCents: matchedOrder.amount_total,
        receivedCents: amountCents,
      });
    }

    if (cleanMsgId) claimedPaypalGmailIds.add(cleanMsgId);
    if (cleanTxId) claimedPaypalTx.add(cleanTxId);

    const m = matchedOrder.metadata || {};
    matchedOrder.payment_status = 'paid';
    matchedOrder.payment_method = 'PayPal';
    matchedOrder.metadata = {
      ...m,
      payment_status: 'paid',
      payment_method: 'PayPal',
      paypalStatus: 'verified_gmail',
      ...(cleanTxId ? { paypalTxId: cleanTxId } : {}),
      ...(cleanMsgId ? { paypalGmailMsgId: cleanMsgId } : {}),
      ...(payerEmail ? { paypalPayerEmail: payerEmail } : {}),
      paypalVerifiedAt: new Date().toISOString(),
    };
    localOrders.set(matchedOrder.id, matchedOrder);
    await persistCustomOrderToStripe(matchedOrder);
    if (m.promoCode && matchedOrder.customer_email) {
      await markUserRouletteCodeUsed(matchedOrder.customer_email);
    }

    sendOwnerDM(buildOrderMessage({
      accountEmail: matchedOrder.customer_email || m.accountEmail || '',
      productName: (parseInt(m.quantity || '1', 10) || 1) > 1 ? `${m.productName} (×${m.quantity})` : (m.productName || 'Produit'),
      tierName: m.tierName || '',
      priceRaw: m.priceRaw || `${(amountCents / 100).toFixed(2)} €`,
      sessionId: matchedOrder.id,
      paymentMethod: 'PayPal Entre proches (vérifié automatiquement via Gmail)',
      paypalNote: cleanNote,
      paypalEmail: PAYPAL_EMAIL,
      paypalTxId: cleanTxId,
      paypalPayerEmail: payerEmail,
      clientPrenom: m.clientPrenom || '',
      clientNom: m.clientNom || '',
      clientDOB: m.clientDOB || '',
      clientEmail: m.clientEmail || '',
    })).catch(() => {});

    return res.status(200).json({
      ok: true,
      matched: true,
      verified: true,
      sessionId: matchedOrder.id,
      note: cleanNote,
    });
  }

  // 1. Vérification stricte de la connexion client
  const sessionEmail = getAuthenticatedEmail(req);
  if (!sessionEmail) {
    return res.status(401).json({
      error: 'Connexion obligatoire : tu dois te connecter ou créer un compte pour passer commande.',
      requireAuth: true,
    });
  }

  const emailCheck = validateVerifiedEmail(sessionEmail);
  if (!emailCheck.valid) {
    return res.status(403).json({
      error: emailCheck.error,
      requireAuth: true,
    });
  }
  const authEmail = emailCheck.email;

  const {
    action,
    sessionId: reqSessionId,
    payerRef,
    requestManualReview,
    productId,
    productName,
    tierName,
    priceRaw,
    basePriceRaw,
    unitPriceRaw,
    quantity,
    promoCode,
    discountCents: reqDiscountCents,
    stripeFeeCents: reqStripeFeeCents,
    feeLabel: reqFeeLabel,
    downloadFile,
    items,
    paymentMode,
    card,
    savedCard,
    // Basic Fit client fields
    clientPrenom,
    clientNom,
    clientDOB,
    clientEmail,
  } = req.body || {};

  const siteUrl = getSiteUrl(req);
  const clampQty = (q) => Math.min(10, Math.max(1, parseInt(q, 10) || 1));

  // ── PAYPAL : 1) Création de la note unique YNX-XXXXXX ──
  if (action === 'paypal_create') {
    if (!productName || !tierName || !priceRaw) {
      return res.status(400).json({ error: 'Champs de commande manquants.' });
    }
    const ppCents = parsePriceCents(priceRaw);
    if (!ppCents || ppCents < 10) {
      return res.status(400).json({ error: 'Montant invalide.' });
    }
    const rawPromo = String(promoCode || '').trim().toLowerCase();
    let cleanPromo = '';
    let validPromoPct = 0;
    if (rawPromo) {
      const promoCheck = await validateUserRouletteCode(authEmail, rawPromo);
      if (!promoCheck.valid) {
        return res.status(400).json({ error: promoCheck.error || 'Code promo invalide ou expiré.' });
      }
      cleanPromo = promoCheck.code;
      validPromoPct = promoCheck.pct;
    }

    await loadCustomOrdersFromStripe();
    const existingNotes = collectExistingPaypalNotes();
    const paypalNote = generatePayPalNote(existingNotes);
    const sessionId = 'cs_pp_' + crypto.randomBytes(10).toString('hex');
    const createdTs = Math.floor(Date.now() / 1000);
    const finalQty = clampQty(quantity);
    const amountFormatted = (ppCents / 100).toFixed(2).replace('.', ',') + ' €';

    const orderRecord = {
      id: sessionId,
      created: createdTs,
      payment_status: 'unpaid',
      payment_method: 'PayPal',
      amount_total: ppCents,
      currency: 'eur',
      customer_email: authEmail,
      customer_details: { email: authEmail },
      metadata: {
        accountEmail: String(authEmail).slice(0, 320),
        ...(productId ? { productId: String(productId).slice(0, 120) } : {}),
        productName: String(productName).slice(0, 500),
        tierName: String(tierName).slice(0, 500),
        priceRaw: amountFormatted,
        ...(basePriceRaw ? { basePriceRaw: String(basePriceRaw).slice(0, 100) } : {}),
        ...(cleanPromo ? { promoCode: cleanPromo, promoPct: String(validPromoPct), discountCents: String(reqDiscountCents || 0) } : {}),
        quantity: String(finalQty),
        deliveryStatus: 'pending',
        ...(downloadFile ? { downloadFile: String(downloadFile).slice(0, 500) } : {}),
        ...(clientPrenom ? { clientPrenom: String(clientPrenom).slice(0, 200) } : {}),
        ...(clientNom ? { clientNom: String(clientNom).slice(0, 200) } : {}),
        ...(clientDOB ? { clientDOB: String(clientDOB).slice(0, 20) } : {}),
        ...(clientEmail ? { clientEmail: String(clientEmail).slice(0, 320) } : {}),
        payment_status: 'unpaid',
        payment_method: 'PayPal',
        paypalEmail: PAYPAL_EMAIL,
        paypalNote,
        paypalStatus: 'awaiting_payment',
      },
    };

    localOrders.set(sessionId, orderRecord);
    await persistCustomOrderToStripe(orderRecord);

    return res.status(200).json({
      ok: true,
      sessionId,
      paypalNote,
      paypalEmail: PAYPAL_EMAIL,
      paypalMeHandle: PAYPAL_ME_HANDLE,
      paypalMeUrl: buildPayPalMeUrl(ppCents),
      amountCents: ppCents,
      amountFormatted,
      gmailAutoEnabled: isPayPalGmailConfigured(),
      autoVerifyEnabled: isPayPalApiConfigured() || isPayPalGmailConfigured(),
    });
  }

  // ── PAYPAL : 2) Vérification réelle via API PayPal (ou demande de vérification manuelle si API absente) ──
  if (action === 'paypal_verify') {
    const sid = String(reqSessionId || '').trim();
    if (!sid.startsWith('cs_pp_')) {
      return res.status(400).json({ error: 'Session PayPal invalide. Régénère une note unique.' });
    }

    let order = localOrders.get(sid);
    if (!order) {
      await loadCustomOrdersFromStripe();
      order = localOrders.get(sid);
    }
    if (!order) {
      return res.status(404).json({ error: 'Session PayPal introuvable. Clique sur « Régénérer la note ».' });
    }

    const ownerEmail = String(order.customer_email || order.metadata?.accountEmail || '').toLowerCase().trim();
    if (!ownerEmail || ownerEmail !== authEmail.toLowerCase().trim()) {
      return res.status(403).json({ error: 'Cette session PayPal appartient à un autre compte.' });
    }

    // Déjà confirmée (idempotence)
    if (order.payment_status === 'paid') {
      return res.status(200).json({
        ok: true,
        verified: true,
        alreadyPaid: true,
        sessionId: sid,
        url: `${siteUrl}/success?session_id=${encodeURIComponent(sid)}`,
      });
    }

    const m = order.metadata || {};
    const cleanRef = String(payerRef || '').trim().slice(0, 120);
    const isEmailRef = cleanRef.includes('@');
    const payerEmailHint = isEmailRef ? cleanRef.toLowerCase() : String(m.paypalPayerEmail || '').trim();
    const optionalTxId = !isEmailRef && cleanRef ? cleanRef.replace(/[^A-Za-z0-9_-]/g, '') : '';

    await loadCustomOrdersFromStripe();
    syncClaimedPaypalTxFromOrders();

    const submitManualVerification = async (reasonNote = '') => {
      order.payment_status = 'pending_verification';
      order.payment_method = 'PayPal';
      order.metadata = {
        ...m,
        payment_status: 'pending_verification',
        payment_method: 'PayPal',
        paypalStatus: 'pending_manual_verification',
        paypalEmail: PAYPAL_EMAIL,
        ...(payerEmailHint ? { paypalPayerEmail: payerEmailHint } : {}),
        ...(optionalTxId ? { paypalClaimedTxId: optionalTxId } : {}),
        paypalSubmittedAt: new Date().toISOString(),
      };
      const alreadyNotified = order.metadata.paypalManualNotified === 'true';
      if (!alreadyNotified) {
        order.metadata.paypalManualNotified = 'true';
        const ownerId = process.env.DISCORD_OWNER_ID;
        const ping = ownerId ? `<@${ownerId}>` : '@owner';
        sendOwnerDM(
          `${ping} ⏳ **VÉRIFICATION PAYPAL REQUISE — YONIX**\n\n` +
          `📧 **Compte client :** ${authEmail}\n` +
          `📦 **Produit :** ${m.productName || 'Produit'} — ${m.tierName || ''}\n` +
          `💰 **Montant attendu :** ${m.priceRaw || ((order.amount_total || 0) / 100).toFixed(2) + ' €'}\n` +
          `🏦 **Compte PayPal :** \`${PAYPAL_EMAIL}\`\n` +
          `📝 **Note unique attendue :** \`${m.paypalNote || '-'}\`\n` +
          (payerEmailHint ? `👤 **Email PayPal indiqué :** \`${payerEmailHint}\`\n` : '') +
          (optionalTxId ? `🧾 **ID transaction indiqué :** \`${optionalTxId}\`\n` : '') +
          (reasonNote ? `ℹ️ **Mode :** ${reasonNote}\n` : '') +
          `🔗 **Session :** \`${sid}\`\n\n` +
          `Vérifie la réception exacte sur PayPal puis clique **Valider PayPal** dans Admin → Commandes.`
        ).catch(() => {});
      }
      localOrders.set(sid, order);
      await persistCustomOrderToStripe(order);
      return res.status(200).json({
        ok: true,
        verified: false,
        manualReview: true,
        sessionId: sid,
        url: `${siteUrl}/success?session_id=${encodeURIComponent(sid)}`,
        message: 'Demande transmise pour vérification manuelle PayPal.',
      });
    };

    if (!isPayPalApiConfigured()) {
      const modeLabel = isPayPalGmailConfigured()
        ? 'En attente de l’email Gmail PayPal (auto-vérification sous 1–2 min)'
        : 'API PayPal non configurée (vérification manuelle)';
      return await submitManualVerification(modeLabel);
    }

    const searchRes = await findMatchingPayPalTransaction({
      note: m.paypalNote,
      expectedCents: order.amount_total,
      createdTs: order.created,
      claimedTxIds: claimedPaypalTx,
      optionalTxId,
    });

    if (searchRes.found && searchRes.transaction) {
      const tx = searchRes.transaction;
      claimedPaypalTx.add(tx.id);
      order.payment_status = 'paid';
      order.payment_method = 'PayPal';
      order.metadata = {
        ...m,
        payment_status: 'paid',
        payment_method: 'PayPal',
        paypalStatus: 'verified',
        paypalTxId: tx.id,
        paypalPayerEmail: tx.payerEmail || payerEmailHint || '',
        paypalVerifiedAt: new Date().toISOString(),
      };
      localOrders.set(sid, order);
      await persistCustomOrderToStripe(order);
      if (m.promoCode) await markUserRouletteCodeUsed(authEmail);

      sendOwnerDM(buildOrderMessage({
        accountEmail: authEmail,
        productName: (parseInt(m.quantity || '1', 10) || 1) > 1 ? `${m.productName} (×${m.quantity})` : (m.productName || 'Produit'),
        tierName: m.tierName || '',
        priceRaw: m.priceRaw || `${tx.amountValue} €`,
        sessionId: sid,
        paymentMethod: 'PayPal (vérifié automatiquement)',
        paypalNote: m.paypalNote,
        paypalEmail: PAYPAL_EMAIL,
        paypalTxId: tx.id,
        paypalPayerEmail: tx.payerEmail || payerEmailHint || '',
        clientPrenom: m.clientPrenom || '',
        clientNom: m.clientNom || '',
        clientDOB: m.clientDOB || '',
        clientEmail: m.clientEmail || '',
      })).catch(() => {});

      return res.status(200).json({
        ok: true,
        verified: true,
        sessionId: sid,
        transactionId: tx.id,
        url: `${siteUrl}/success?session_id=${encodeURIComponent(sid)}`,
      });
    }

    if (searchRes.apiError) {
      if (requestManualReview) {
        return await submitManualVerification(searchRes.reason || 'API PayPal indisponible');
      }
      return res.status(200).json({
        ok: false,
        verified: false,
        apiError: true,
        error: searchRes.reason || 'Vérification automatique temporairement indisponible.',
      });
    }

    return res.status(200).json({
      ok: false,
      verified: false,
      pending: true,
      error: `Paiement pas encore détecté sur PayPal avec la note ${m.paypalNote}. Vérifie que le montant exact (${m.priceRaw}) et la note ont bien été envoyés à ${PAYPAL_EMAIL}, puis réessaie dans 30 à 60 secondes.`,
    });
  }

  if (!productName || !tierName || !priceRaw) {
    return res.status(400).json({ error: 'Champs de commande manquants.' });
  }

  const amountCents = parsePriceCents(priceRaw);
  if (!amountCents || amountCents < 50) {
    return res.status(400).json({ error: 'Montant invalide.' });
  }

  const rawPromo = String(promoCode || '').trim().toLowerCase();
  let cleanPromo = '';
  let validPromoPct = 0;
  if (rawPromo) {
    const promoCheck = await validateUserRouletteCode(authEmail, rawPromo);
    if (!promoCheck.valid) {
      return res.status(400).json({ error: promoCheck.error || 'Code promo invalide ou expiré.' });
    }
    cleanPromo = promoCheck.code;
    validPromoPct = promoCheck.pct;
  }
  const finalQty = clampQty(quantity);

  // Build metadata
  const metadata = {
    accountEmail: String(authEmail).slice(0, 320),
    ...(productId ? { productId: String(productId).slice(0, 120) } : {}),
    productName: String(productName).slice(0, 500),
    tierName: String(tierName).slice(0, 500),
    priceRaw: String(priceRaw).slice(0, 100),
    ...(basePriceRaw ? { basePriceRaw: String(basePriceRaw).slice(0, 100) } : {}),
    ...(cleanPromo ? { promoCode: cleanPromo, promoPct: String(validPromoPct), discountCents: String(reqDiscountCents || 0) } : {}),
    quantity: String(finalQty).slice(0, 10),
    deliveryStatus: downloadFile ? 'delivered' : 'pending',
    ...(downloadFile ? { downloadFile: String(downloadFile).slice(0, 500) } : {}),
    ...(clientPrenom ? { clientPrenom: String(clientPrenom).slice(0, 200) } : {}),
    ...(clientNom ? { clientNom: String(clientNom).slice(0, 200) } : {}),
    ...(clientDOB ? { clientDOB: String(clientDOB).slice(0, 20) } : {}),
    ...(clientEmail ? { clientEmail: String(clientEmail).slice(0, 320) } : {}),
  };

  // ── PAIEMENT PAR SOLDE / CRÉDITS YONIX (AUCUN COMPLÉMENT POSSIBLE) ──
  if (paymentMode === 'wallet' || req.body?.useWallet) {
    const { profile: walletProfile, cards: walletCards, stripeCust } = await getOrCreateProfileData(authEmail);
    const currentBalance = parseFloat(Number(walletProfile.walletBalance || 0).toFixed(2));
    const currentCents = Math.round(currentBalance * 100);
    const totalEuros = amountCents / 100;

    if (currentCents < amountCents) {
      return res.status(400).json({
        error: `Solde insuffisant : tu disposes de ${currentBalance.toFixed(2)}€ de crédits, mais la commande coûte ${totalEuros.toFixed(2)}€. Impossible de combler avec un autre paiement.`
      });
    }

    // Déduction stricte du solde
    const nextBalance = parseFloat(((currentCents - amountCents) / 100).toFixed(2));
    await persistProfileData(authEmail, {
      ...walletProfile,
      walletBalance: nextBalance,
    }, walletCards, stripeCust);

    // Création et persistance de la session commande
    const sessionId = 'cs_wallet_' + crypto.randomBytes(12).toString('hex');
    const createdTs = Math.floor(Date.now() / 1000);
    const orderRecord = {
      id: sessionId,
      payment_status: 'paid',
      payment_method: 'Solde Crédits Yonix',
      amount_total: amountCents,
      currency: 'eur',
      customer_email: authEmail,
      customer_details: { email: authEmail, name: walletProfile.displayName || authEmail.split('@')[0] },
      created: createdTs,
      metadata: {
        ...metadata,
        paidWithWallet: 'true',
        walletDeducted: `${totalEuros.toFixed(2)}€`,
        newWalletBalance: `${nextBalance.toFixed(2)}€`,
      },
    };
    localOrders.set(sessionId, orderRecord);
    await persistCustomOrderToStripe(orderRecord);
    if (cleanPromo) await markUserRouletteCodeUsed(authEmail);

    // Notification Discord Propriétaire
    sendOwnerDM(buildOrderMessage({
      accountEmail: authEmail,
      productName: finalQty > 1 ? `${productName} (×${finalQty})` : productName,
      tierName,
      priceRaw,
      sessionId,
      clientPrenom,
      clientNom,
      clientDOB,
      clientEmail,
    })).catch(() => {});

    return res.status(200).json({
      ok: true,
      paidWithWallet: true,
      newBalance: nextBalance,
      sessionId,
      url: `${siteUrl}/success?session_id=${encodeURIComponent(sessionId)}`,
    });
  }

  // Validate card input if provided
  let usedCardInfo = null;
  if (savedCard && savedCard.last4) {
    usedCardInfo = {
      id: savedCard.id || 'card_saved',
      brand: String(savedCard.brand || 'CB').toUpperCase(),
      last4: String(savedCard.last4).slice(-4),
      exp: String(savedCard.exp || ''),
      name: String(savedCard.name || authEmail.split('@')[0].toUpperCase()),
    };
  } else if (card) {
    const check = validateCardInput(card);
    if (!check.ok) {
      return res.status(400).json({ error: check.error });
    }
    usedCardInfo = {
      id: 'card_' + crypto.randomBytes(6).toString('hex'),
      brand: check.brand,
      last4: check.last4,
      exp: check.exp,
      name: check.name,
    };

    if (card?.saveCard !== false) {
      const key = authEmail.toLowerCase().trim();
      const mem = localProfiles.get(key) || {};
      const existingCards = Array.isArray(mem.cards) ? mem.cards : [];
      const filtered = existingCards.filter(
        (c) => !(c.last4 === usedCardInfo.last4 && c.brand === usedCardInfo.brand)
      );
      const nextCards = [
        { ...usedCardInfo, isDefault: true, source: 'account' },
        ...filtered.map((c) => ({ ...c, isDefault: false })),
      ];
      localProfiles.set(key, { ...mem, cards: nextCards, updatedAt: new Date().toISOString() });
    }
  }

  // ── MODE STRIPE RÉEL (DÉBIT BANCAIRE & VÉRIFICATION 3D SECURE) ──
  // Lorsque STRIPE_SECRET_KEY est configurée sur le serveur, on ne valide JAMAIS une commande sans débit réel Stripe !
  if (stripe) {
    let stripeCustomerId = null;
    try {
      const userAcct = await findUserAccount(authEmail);
      if (userAcct?.customer?.id) {
        stripeCustomerId = userAcct.customer.id;
      } else {
        const created = await stripe.customers.create({
          email: authEmail,
          metadata: { accountVerified: 'true', createdAt: new Date().toISOString() },
        });
        stripeCustomerId = created.id;
      }
    } catch (custErr) {
      console.warn('[checkout] Customer lookup warning:', custErr.message);
    }

    // Cas 0 : Si le client a saisi une nouvelle carte (card), créer le PaymentMethod Stripe réel
    if (paymentMode !== 'apple_pay' && card && card.cardNumber) {
      try {
        const rawNum = String(card.cardNumber || '').replace(/\D/g, '');
        const expMatch = String(card.exp || '').trim().match(/^(0[1-9]|1[0-2])\/(\d{2})$/);
        if (expMatch && rawNum && isValidLuhn(rawNum)) {
          const expMonth = parseInt(expMatch[1], 10);
          const expYear = 2000 + parseInt(expMatch[2], 10);
          const pm = await stripe.paymentMethods.create({
            type: 'card',
            card: {
              number: rawNum,
              exp_month: expMonth,
              exp_year: expYear,
              cvc: String(card.cvv || '').replace(/\D/g, ''),
            },
            billing_details: {
              name: card.name || authEmail,
              email: authEmail,
            },
          });
          if (pm && pm.id) {
            usedCardInfo = {
              id: pm.id,
              brand: (pm.card?.brand || detectBrand(rawNum)).toUpperCase(),
              last4: pm.card?.last4 || rawNum.slice(-4),
              exp: `${String(expMonth).padStart(2, '0')}/${String(expYear).slice(-2)}`,
              name: card.name || authEmail,
            };
            if (stripeCustomerId) {
              try {
                await stripe.paymentMethods.attach(pm.id, { customer: stripeCustomerId });
              } catch (_) {}
            }
          }
        }
      } catch (pmErr) {
        console.warn('[checkout] Direct PaymentMethod creation failed:', pmErr.message);
        if (isStripeAccountRestrictedError(pmErr)) {
          return sendStripeMaintenanceResponse(res);
        }
        if (pmErr.type === 'StripeCardError') {
          return res.status(402).json({
            error: pmErr.message || 'Ta banque a refusé cette carte bancaire.',
          });
        }
      }
    }

    // Cas 1 : Si le client a une carte Stripe 3DS (pm_xxx), tenter le débit réel immédiat
    if (paymentMode !== 'apple_pay' && usedCardInfo && String(usedCardInfo.id).startsWith('pm_')) {
      try {
        const piParams = {
          amount: amountCents,
          currency: 'eur',
          payment_method: usedCardInfo.id,
          confirm: true,
          return_url: `${siteUrl}/success`,
          metadata: {
            ...metadata,
            cardBrand: usedCardInfo.brand,
            cardLast4: usedCardInfo.last4,
          },
        };
        if (stripeCustomerId) piParams.customer = stripeCustomerId;

        const pi = await stripe.paymentIntents.create(piParams);

        if (pi && pi.status === 'succeeded') {
          const sessionId = 'cs_live_' + pi.id;
          const createdTs = Math.floor(Date.now() / 1000);
          const sessionObj = {
            id: sessionId,
            created: createdTs,
            payment_status: 'paid',
            amount_total: amountCents,
            currency: 'eur',
            customer_email: authEmail,
            customer_details: { email: authEmail, name: usedCardInfo.name },
            metadata: {
              ...metadata,
              stripePaymentIntentId: pi.id,
              cardBrand: usedCardInfo.brand,
              cardLast4: usedCardInfo.last4,
            },
          };
          localOrders.set(sessionId, sessionObj);
          if (cleanPromo) await markUserRouletteCodeUsed(authEmail);
          const profKey = authEmail.toLowerCase().trim();
          const profMem = localProfiles.get(profKey) || {};
          const userOrders = Array.isArray(profMem.orders) ? profMem.orders : [];
          userOrders.unshift(sessionObj);
          localProfiles.set(profKey, { ...profMem, orders: userOrders.slice(0, 50) });

          sendOwnerDM(buildOrderMessage({
            accountEmail: authEmail,
            productName: finalQty > 1 ? `${productName} (×${finalQty})` : productName,
            tierName,
            priceRaw,
            sessionId,
            clientPrenom,
            clientNom,
            clientDOB,
            clientEmail,
          })).catch(() => {});

          return res.status(200).json({
            ok: true,
            debited: true,
            sessionId,
            url: `${siteUrl}/success?session_id=${encodeURIComponent(sessionId)}`,
            card: usedCardInfo,
            order: {
              id: sessionId,
              date: createdTs,
              customerEmail: authEmail,
              productName,
              tierName,
              priceRaw,
              quantity: finalQty,
              amount: amountCents,
              currency: 'eur',
              downloadFile: downloadFile || null,
              deliveredProduct: '',
              deliveryStatus: downloadFile ? 'delivered' : 'pending',
            },
          });
        } else if (pi && pi.status === 'requires_action' && pi.next_action?.redirect_to_url?.url) {
          // Validation 3D Secure obligatoire par la banque du client
          return res.status(200).json({
            ok: true,
            requiresStripeCheckout: true,
            sessionId: 'cs_live_' + pi.id,
            url: pi.next_action.redirect_to_url.url,
          });
        }
      } catch (piErr) {
        console.warn('[checkout] Direct PaymentIntent requires 3DS or checkout session:', piErr.message);
        if (isStripeAccountRestrictedError(piErr)) {
          return sendStripeMaintenanceResponse(res);
        }
        if (piErr.type === 'StripeCardError') {
          return res.status(402).json({
            error: piErr.message || 'Ta banque a refusé le débit sur cette carte bancaire.',
          });
        }
      }
    }

    // Cas 2 : Créer une vraie session Stripe Checkout (Apple Pay / Carte Bancaire 3D Secure vérifié par Stripe)
    const promoMult = validPromoPct > 0 ? (100 - validPromoPct) / 100 : 1;
    const labelSuffix = cleanPromo ? ` (Code ${cleanPromo} -${validPromoPct}%)` : '';
    let lineItems;
    if (Array.isArray(items) && items.length >= 1) {
      const validItems = items
        .map((it) => {
          const c = parsePriceCents(it.unitPriceRaw || it.priceRaw || it.price);
          if (!c || c < 50) return null;
          const itemQty = clampQty(it.quantity);
          const finalUnit = Math.max(50, Math.round(c * promoMult));
          return {
            price_data: {
              currency: 'eur',
              product_data: {
                name: (it.tierName ? `${it.productName} — ${it.tierName}` : String(it.productName || 'Article Yonix')) + labelSuffix,
              },
              unit_amount: finalUnit,
            },
            quantity: itemQty,
          };
        })
        .filter(Boolean);
      if (validItems.length > 0) {
        lineItems = validItems;
      }
    }
    if (!lineItems) {
      const baseUnit = unitPriceRaw
        ? Math.round((parsePriceCents(unitPriceRaw) || Math.round(amountCents / finalQty)) * promoMult)
        : Math.max(50, amountCents);
      lineItems = [
        {
          price_data: {
            currency: 'eur',
            product_data: {
              name: (tierName ? `${productName} — ${tierName}` : productName) + labelSuffix,
            },
            unit_amount: baseUnit,
          },
          quantity: unitPriceRaw ? finalQty : 1,
        },
      ];
    }

    try {
      const sessionParams = {
        mode: 'payment',
        ...(stripeCustomerId ? { customer: stripeCustomerId } : { customer_email: authEmail }),
        line_items: lineItems,
        metadata: {
          ...metadata,
          paymentMethodRequested: paymentMode === 'apple_pay' ? 'apple_pay' : 'card',
        },
        success_url: `${siteUrl}/success?session_id={CHECKOUT_SESSION_ID}`,
        cancel_url: `${siteUrl}/#boutique`,
      };

      if (stripeCustomerId) {
        sessionParams.payment_intent_data = {
          setup_future_usage: 'on_session',
          metadata: {
            ...metadata,
            paymentMethodRequested: paymentMode === 'apple_pay' ? 'apple_pay' : 'card',
          },
        };
      }

      let session;
      try {
        session = await stripe.checkout.sessions.create({
          ...sessionParams,
          automatic_payment_methods: { enabled: true },
        });
      } catch (autoErr) {
        console.warn('[checkout] Primary automatic_payment_methods fallback:', autoErr.message);
        try {
          session = await stripe.checkout.sessions.create({
            ...sessionParams,
            payment_method_types: ['card'],
          });
        } catch (pmTypeErr) {
          console.warn('[checkout] payment_method_types fallback:', pmTypeErr.message);
          session = await stripe.checkout.sessions.create(sessionParams);
        }
      }

      if (cleanPromo) await markUserRouletteCodeUsed(authEmail);

      return res.status(200).json({
        ok: true,
        requiresStripeCheckout: true,
        sessionId: session.id,
        url: session.url,
      });
    } catch (err) {
      console.error('[checkout] Stripe session creation failed:', err.message);
      if (isStripeAccountRestrictedError(err)) {
        return sendStripeMaintenanceResponse(res);
      }
      return res.status(500).json({
        error: 'Erreur de connexion à Stripe : ' + (err.message || 'Réessaie dans un instant.'),
      });
    }
  }

  // ── MODE HORS-LIGNE / DÉVELOPPEMENT LOCAL (uniquement si STRIPE_SECRET_KEY n'est pas configurée) ──
  if (paymentMode === 'apple_pay' && !usedCardInfo) {
    usedCardInfo = {
      id: 'apple_pay_' + crypto.randomBytes(4).toString('hex'),
      brand: 'APPLE PAY',
      last4: 'APAY',
      exp: '',
      name: authEmail.split('@')[0].toUpperCase(),
    };
  }
  if (!usedCardInfo) {
    return res.status(400).json({
      error: 'Saisis une carte bancaire valide ou choisis Apple Pay via Stripe.',
    });
  }

  const sessionId = 'cs_live_' + Date.now() + '_' + crypto.randomBytes(6).toString('hex');
  const createdTs = Math.floor(Date.now() / 1000);

  const sessionObj = {
    id: sessionId,
    created: createdTs,
    payment_status: 'paid',
    amount_total: amountCents,
    currency: 'eur',
    customer_email: authEmail,
    customer_details: { email: authEmail, name: usedCardInfo.name },
    metadata: {
      ...metadata,
      cardBrand: usedCardInfo.brand,
      cardLast4: usedCardInfo.last4,
    },
  };

  localOrders.set(sessionId, sessionObj);
  if (cleanPromo) await markUserRouletteCodeUsed(authEmail);

  const profKey = authEmail.toLowerCase().trim();
  const profMem = localProfiles.get(profKey) || {};
  const userOrders = Array.isArray(profMem.orders) ? profMem.orders : [];
  userOrders.unshift(sessionObj);
  localProfiles.set(profKey, { ...profMem, orders: userOrders.slice(0, 50) });

  sendOwnerDM(buildOrderMessage({
    accountEmail: authEmail,
    productName: finalQty > 1 ? `${productName} (×${finalQty})` : productName,
    tierName,
    priceRaw,
    sessionId,
    clientPrenom,
    clientNom,
    clientDOB,
    clientEmail,
  })).catch(() => {});

  return res.status(200).json({
    ok: true,
    sessionId,
    url: `${siteUrl}/success?session_id=${encodeURIComponent(sessionId)}`,
    card: usedCardInfo,
    order: {
      id: sessionId,
      date: createdTs,
      customerEmail: authEmail,
      productName,
      tierName,
      priceRaw,
      quantity: finalQty,
      amount: amountCents,
      currency: 'eur',
      downloadFile: downloadFile || null,
      deliveredProduct: '',
      deliveryStatus: downloadFile ? 'delivered' : 'pending',
    },
  });
}
