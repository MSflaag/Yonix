// lib/paypal.js — Vérification serveur PayPal (OAuth2 + Transaction Search API + Note unique)
// Zéro dépendance npm externe : utilise fetch et crypto natifs (Node 24+).

import crypto from 'crypto';

export const PAYPAL_EMAIL = (process.env.PAYPAL_EMAIL || 'willenben8@gmail.com').trim();
export const PAYPAL_ME_HANDLE = String(process.env.PAYPAL_ME_HANDLE || '')
  .trim()
  .replace(/^https?:\/\/(www\.)?paypal\.me\//i, '')
  .replace(/^https?:\/\/(www\.)?paypal\.com\/paypalme\//i, '')
  .replace(/[^A-Za-z0-9._-]/g, '');

export function buildPayPalMeUrl(amountCents, customHandle = PAYPAL_ME_HANDLE) {
  const handle = String(customHandle || '')
    .trim()
    .replace(/^https?:\/\/(www\.)?paypal\.me\//i, '')
    .replace(/^https?:\/\/(www\.)?paypal\.com\/paypalme\//i, '')
    .replace(/[^A-Za-z0-9._-]/g, '');
  if (!handle) return '';
  const cents = Math.round(Number(amountCents) || 0);
  if (cents < 1) return `https://www.paypal.com/paypalme/${encodeURIComponent(handle)}`;
  return `https://www.paypal.com/paypalme/${encodeURIComponent(handle)}/${(cents / 100).toFixed(2)}EUR`;
}

export function isPayPalGmailConfigured() {
  const s = String(process.env.PAYPAL_GMAIL_SECRET || '').trim();
  return s.length >= 16 && !s.includes('...');
}

export function verifyPayPalGmailSecret(provided) {
  const expected = String(process.env.PAYPAL_GMAIL_SECRET || '').trim();
  const got = String(provided || '').trim();
  if (expected.length < 16 || expected.includes('...') || !got) return false;
  const a = Buffer.from(expected, 'utf8');
  const b = Buffer.from(got, 'utf8');
  if (a.length !== b.length) return false;
  return crypto.timingSafeEqual(a, b);
}

export function isOfficialPayPalSender(fromHeader) {
  const s = String(fromHeader || '').trim().toLowerCase();
  const emailMatch = s.match(/<([^>]+)>/) || [null, s];
  const addr = String(emailMatch[1] || '').trim();
  return /^[^@\s]+@paypal\.(fr|com|be|ch|ca|co\.uk|de|es|it|nl)$/.test(addr);
}

export function extractPayPalNoteFromText(text) {
  const hay = String(text || '').toUpperCase();
  const m = hay.match(/(?:^|[^A-Z0-9])YNX[-\s]?([A-F0-9]{6,10})(?:$|[^A-Z0-9])/);
  return m ? `YNX-${m[1]}` : '';
}

export function parseEurAmountCentsFromText(raw) {
  const s = String(raw || '').replace(/\u00A0|\u202F/g, ' ');
  // Reject non-EUR hints if paired with explicit currency without EUR
  const direct = s.match(/(\d[\d\s]{0,6}(?:[.,]\d{1,2})?)\s*(?:€|EUR\b)/i);
  const prefixed = s.match(/(?:€|EUR)\s*(\d[\d\s]{0,6}(?:[.,]\d{1,2})?)/i);
  const plain = !direct && !prefixed ? s.match(/^\s*(\d+(?:[.,]\d{1,2})?)\s*$/) : null;
  const hit = direct?.[1] || prefixed?.[1] || plain?.[1] || '';
  if (!hit) return null;
  const num = parseFloat(hit.replace(/\s+/g, '').replace(',', '.'));
  if (!Number.isFinite(num) || num <= 0) return null;
  return Math.round(num * 100);
}

export function isOutgoingPayPalEmail(text) {
  const s = String(text || '').toLowerCase();
  return (
    /vous avez envoy[eé]\s+(?:un paiement|\d)/i.test(s) ||
    /paiement envoy[eé]\s+[àa]/i.test(s) ||
    /\byou sent\s+(?:€|eur|\d)/i.test(s) ||
    /vous avez effectu[eé]\s+un paiement/i.test(s)
  );
}

export function getPayPalApiBase() {
  const mode = String(process.env.PAYPAL_MODE || 'live').trim().toLowerCase();
  return mode === 'sandbox'
    ? 'https://api-m.sandbox.paypal.com'
    : 'https://api-m.paypal.com';
}

export function isPayPalApiConfigured() {
  const id = String(process.env.PAYPAL_CLIENT_ID || '').trim();
  const secret = String(process.env.PAYPAL_CLIENT_SECRET || '').trim();
  if (!id || !secret) return false;
  if (id.includes('...') || secret.includes('...')) return false;
  return true;
}

export function generatePayPalNote(existingNotes = null) {
  for (let i = 0; i < 12; i++) {
    const code = 'YNX-' + crypto.randomBytes(3).toString('hex').toUpperCase();
    if (!existingNotes || !existingNotes.has(code)) return code;
  }
  return 'YNX-' + crypto.randomBytes(4).toString('hex').toUpperCase();
}

export function textContainsPayPalNote(text, expectedNote) {
  const rawNote = String(expectedNote || '').trim().toUpperCase();
  const m = rawNote.match(/^YNX-([A-F0-9]{6,10})$/);
  if (!m) return false;
  const hay = String(text || '').toUpperCase();
  if (!hay) return false;
  const hex = m[1];
  const rx = new RegExp(`(?:^|[^A-Z0-9])YNX[-\\s]?${hex}(?:$|[^A-Z0-9])`);
  return rx.test(hay);
}

function toPayPalIso(ms) {
  return new Date(ms).toISOString().replace(/\.\d{3}Z$/, 'Z');
}

export async function getPayPalAccessToken() {
  const base = getPayPalApiBase();
  const cache = globalThis.__yonixPaypalToken;
  if (cache && cache.base === base && cache.token && Date.now() < cache.expiresAt) {
    return cache.token;
  }

  const id = String(process.env.PAYPAL_CLIENT_ID || '').trim();
  const secret = String(process.env.PAYPAL_CLIENT_SECRET || '').trim();
  const auth = Buffer.from(`${id}:${secret}`).toString('base64');

  const resp = await fetch(`${base}/v1/oauth2/token`, {
    method: 'POST',
    headers: {
      Authorization: `Basic ${auth}`,
      'Content-Type': 'application/x-www-form-urlencoded',
    },
    body: 'grant_type=client_credentials',
  });

  if (!resp.ok) {
    throw new Error(`PayPal OAuth HTTP ${resp.status}`);
  }

  const data = await resp.json();
  if (!data?.access_token) {
    throw new Error('PayPal OAuth: access_token manquant');
  }

  const ttlMs = Math.max(60, (parseInt(data.expires_in, 10) || 300) - 60) * 1000;
  globalThis.__yonixPaypalToken = {
    base,
    token: data.access_token,
    expiresAt: Date.now() + ttlMs,
  };
  return data.access_token;
}

/**
 * Vérifie si un paiement entrant PayPal correspondant à la note unique,
 * au montant exact (>= expectedCents - 1), à la devise EUR et au statut 'S' (Completed) existe.
 */
export async function findMatchingPayPalTransaction({
  note,
  expectedCents,
  createdTs,
  claimedTxIds = new Set(),
  optionalTxId = '',
}) {
  if (!isPayPalApiConfigured()) {
    return { configured: false, found: false, reason: 'not_configured' };
  }

  const cleanNote = String(note || '').trim().toUpperCase();
  const minCents = Math.max(1, Math.round(Number(expectedCents) || 0) - 1);
  if (!cleanNote || !expectedCents || expectedCents < 1) {
    return { configured: true, found: false, reason: 'invalid_params' };
  }

  let token;
  try {
    token = await getPayPalAccessToken();
  } catch (err) {
    console.warn('[paypal] OAuth error:', err.message);
    return {
      configured: true,
      found: false,
      apiError: true,
      reason: 'Connexion à l’API PayPal impossible (vérifie PAYPAL_CLIENT_ID / PAYPAL_CLIENT_SECRET).',
    };
  }

  const base = getPayPalApiBase();
  const nowMs = Date.now();
  const maxWindowMs = 29 * 24 * 60 * 60 * 1000;
  const createdMs = createdTs ? Number(createdTs) * 1000 : nowMs - 60 * 60 * 1000;
  const startMs = Math.max(nowMs - maxWindowMs, createdMs - 10 * 60 * 1000);
  const endMs = nowMs + 5 * 60 * 1000;

  const startDate = toPayPalIso(startMs);
  const endDate = toPayPalIso(endMs);
  const preferredTxId = String(optionalTxId || '').trim().toUpperCase();

  let fallbackMatch = null;
  const maxPages = 5;

  for (let page = 1; page <= maxPages; page++) {
    const url =
      `${base}/v1/reporting/transactions` +
      `?start_date=${encodeURIComponent(startDate)}` +
      `&end_date=${encodeURIComponent(endDate)}` +
      `&fields=transaction_info,payer_info` +
      `&page_size=100&page=${page}`;

    let resp;
    try {
      resp = await fetch(url, {
        method: 'GET',
        headers: {
          Authorization: `Bearer ${token}`,
          'Content-Type': 'application/json',
        },
      });
    } catch (err) {
      console.warn('[paypal] Reporting network error:', err.message);
      return {
        configured: true,
        found: false,
        apiError: true,
        reason: 'Erreur réseau lors de la vérification PayPal.',
      };
    }

    if (!resp.ok) {
      console.warn('[paypal] Reporting HTTP error:', resp.status);
      return {
        configured: true,
        found: false,
        apiError: true,
        status: resp.status,
        reason:
          resp.status === 403 || resp.status === 401
            ? 'Permission "Transaction Search" requise sur l’application PayPal Business.'
            : `Réponse PayPal inattendue (HTTP ${resp.status}).`,
      };
    }

    const data = await resp.json();
    const list = Array.isArray(data?.transaction_details) ? data.transaction_details : [];

    for (const item of list) {
      const info = item?.transaction_info || {};
      const payer = item?.payer_info || {};
      const txId = String(info.transaction_id || '').trim();
      if (!txId || claimedTxIds.has(txId)) continue;

      // Statut 'S' = paiement complété / réussi
      if (String(info.transaction_status || '').toUpperCase() !== 'S') continue;

      const amt = info.transaction_amount || {};
      const currency = String(amt.currency_code || '').toUpperCase();
      if (currency !== 'EUR') continue;

      const valueNum = parseFloat(String(amt.value || '0').replace(',', '.'));
      if (!Number.isFinite(valueNum) || valueNum <= 0) continue; // Ignore les envois sortants / remboursements
      const amountCents = Math.round(valueNum * 100);
      if (amountCents < minCents) continue;

      const candidateFields = [
        info.transaction_note,
        info.invoice_id,
        info.custom_field,
        info.transaction_subject,
      ];
      const matched = candidateFields.some((f) => textContainsPayPalNote(f, cleanNote));
      if (!matched) continue;

      const matchObj = {
        id: txId,
        amountCents,
        amountValue: valueNum.toFixed(2),
        currency,
        payerEmail: String(payer.email_address || '').trim().toLowerCase(),
        payerName: String(payer.payer_name?.alternate_full_name || '').trim(),
        updatedDate: String(info.transaction_updated_date || info.transaction_initiation_date || ''),
        noteMatched: cleanNote,
      };

      if (preferredTxId && txId.toUpperCase() === preferredTxId) {
        return { configured: true, found: true, transaction: matchObj };
      }
      if (!fallbackMatch) fallbackMatch = matchObj;
    }

    const totalPages = parseInt(data?.total_pages, 10) || 1;
    if (page >= totalPages) break;
  }

  if (fallbackMatch) {
    return { configured: true, found: true, transaction: fallbackMatch };
  }

  return { configured: true, found: false, reason: 'not_found' };
}
