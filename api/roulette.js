// api/roulette.js — 24h Daily Roulette & User-Bound Single-Use Promo Codes (1% - 10%)
// Codes format: yonix-XXXXXX, bound to the authenticated user's email, single-use, 24h expiry & reset.

import Stripe from 'stripe';
import crypto from 'crypto';
import { getAuthenticatedEmail, validateVerifiedEmail, findUserAccount } from './auth/send-link.js';

const stripeKey = (process.env.STRIPE_SECRET_KEY || '').trim();
const isRealStripeKey =
  Boolean(stripeKey) &&
  (stripeKey.startsWith('sk_live_') || stripeKey.startsWith('sk_test_')) &&
  !stripeKey.includes('...');

const stripe = isRealStripeKey
  ? new Stripe(stripeKey, { apiVersion: '2023-10-16' })
  : null;

const localProfiles = globalThis.__yonixProfiles || (globalThis.__yonixProfiles = new Map());
const TWENTY_FOUR_HOURS_MS = 24 * 60 * 60 * 1000;

export async function getUserRouletteState(rawEmail) {
  const key = String(rawEmail || '').toLowerCase().trim();
  if (!key) return { canSpin: false, code: null, pct: 0, used: false, expiresAt: null, remainingMs: 0 };

  const mem = localProfiles.get(key) || {};
  let stripeCust = null;
  if (stripe) {
    try {
      const acct = await findUserAccount(key);
      stripeCust = acct?.customer || null;
    } catch (_) {}
  }

  const m = stripeCust?.metadata || {};
  const code = (mem.rouletteCode !== undefined ? mem.rouletteCode : m.rouletteCode) || null;
  const pct = parseInt(mem.roulettePct !== undefined ? mem.roulettePct : (m.roulettePct || '0'), 10) || 0;
  const expiresAt = parseInt(mem.rouletteExpiresAt !== undefined ? mem.rouletteExpiresAt : (m.rouletteExpiresAt || '0'), 10) || 0;
  const usedRaw = mem.rouletteUsed !== undefined ? mem.rouletteUsed : m.rouletteUsed;
  const used = usedRaw === true || usedRaw === 'true';
  const bonusSpins = Math.max(0, parseInt(mem.rouletteBonusSpins !== undefined ? mem.rouletteBonusSpins : (m.rouletteBonusSpins || '0'), 10) || 0);

  const now = Date.now();
  if (!code || !expiresAt || now >= expiresAt) {
    return {
      canSpin: true,
      baseCanSpin: true,
      bonusSpins,
      code: null,
      pct: 0,
      used: false,
      expiresAt: null,
      remainingMs: 0,
      stripeCust,
    };
  }

  return {
    canSpin: bonusSpins > 0,
    baseCanSpin: false,
    bonusSpins,
    code: String(code).toLowerCase(),
    pct,
    used,
    expiresAt,
    remainingMs: Math.max(0, expiresAt - now),
    stripeCust,
  };
}

async function persistRouletteState(rawEmail, state, existingStripeCust = null) {
  const key = String(rawEmail || '').toLowerCase().trim();
  const mem = localProfiles.get(key) || {};
  const nextBonus = state.bonusSpins !== undefined
    ? Math.max(0, parseInt(state.bonusSpins, 10) || 0)
    : Math.max(0, parseInt(mem.rouletteBonusSpins || '0', 10) || 0);
  localProfiles.set(key, {
    ...mem,
    rouletteCode: state.code || '',
    roulettePct: state.pct || 0,
    rouletteExpiresAt: state.expiresAt || 0,
    rouletteUsed: Boolean(state.used),
    rouletteBonusSpins: nextBonus,
  });

  if (stripe) {
    let cust = existingStripeCust;
    if (!cust) {
      try {
        const acct = await findUserAccount(key);
        cust = acct?.customer || null;
      } catch (_) {}
    }
    if (cust?.id) {
      try {
        await stripe.customers.update(cust.id, {
          metadata: {
            ...(cust.metadata || {}),
            rouletteCode: String(state.code || ''),
            roulettePct: String(state.pct || 0),
            rouletteExpiresAt: String(state.expiresAt || 0),
            rouletteUsed: state.used ? 'true' : 'false',
            rouletteBonusSpins: String(nextBonus),
          },
        });
      } catch (err) {
        console.warn('[roulette] Stripe metadata update failed:', err.message);
      }
    }
  }
}

export async function validateUserRouletteCode(rawEmail, rawCode) {
  const cleanCode = String(rawCode || '').trim().toLowerCase();
  if (!cleanCode || !cleanCode.startsWith('yonix-')) {
    return { valid: false, error: 'Code promo invalide ou expiré.' };
  }

  const state = await getUserRouletteState(rawEmail);
  if (!state.code || state.code !== cleanCode) {
    return {
      valid: false,
      error: 'Ce code promo n\'appartient pas à ton compte ou a expiré (protection anti double-compte).',
    };
  }
  if (state.used) {
    return {
      valid: false,
      error: 'Ce code promo a déjà été utilisé. Reviens à la fin des 24h pour relancer la roulette.',
    };
  }
  if (!state.expiresAt || Date.now() >= state.expiresAt) {
    return {
      valid: false,
      error: 'Ce code promo a expiré (validité 24h). Relance la roulette pour en obtenir un nouveau !',
    };
  }
  if (state.pct < 1 || state.pct > 10) {
    return { valid: false, error: 'Pourcentage de réduction invalide.' };
  }

  return { valid: true, code: state.code, pct: state.pct, expiresAt: state.expiresAt, stripeCust: state.stripeCust };
}

export async function markUserRouletteCodeUsed(rawEmail) {
  const state = await getUserRouletteState(rawEmail);
  if (!state.code) return;
  await persistRouletteState(
    rawEmail,
    {
      code: state.code,
      pct: state.pct,
      expiresAt: state.expiresAt,
      used: true,
    },
    state.stripeCust
  );
}

export default async function handler(req, res) {
  const sessionEmail = getAuthenticatedEmail(req);
  if (!sessionEmail) {
    return res.status(401).json({ error: 'Connexion requise pour accéder à la roulette.', requireAuth: true });
  }
  const emailCheck = validateVerifiedEmail(sessionEmail);
  if (!emailCheck.valid) {
    return res.status(403).json({ error: emailCheck.error, requireAuth: true });
  }
  const authEmail = emailCheck.email;

  if (req.method === 'GET') {
    const state = await getUserRouletteState(authEmail);
    return res.status(200).json({
      ok: true,
      canSpin: state.canSpin,
      baseCanSpin: Boolean(state.baseCanSpin),
      bonusSpins: Number(state.bonusSpins || 0),
      code: state.code,
      pct: state.pct,
      used: state.used,
      expiresAt: state.expiresAt,
      remainingMs: state.remainingMs,
    });
  }

  if (req.method === 'POST') {
    const { action, code } = req.body || {};

    if (action === 'validate') {
      const check = await validateUserRouletteCode(authEmail, code);
      if (!check.valid) {
        return res.status(400).json({ ok: false, valid: false, error: check.error });
      }
      return res.status(200).json({
        ok: true,
        valid: true,
        code: check.code,
        pct: check.pct,
        expiresAt: check.expiresAt,
      });
    }

    // Spin the 24h Roulette (or consume a Daily Streak bonus spin)
    const state = await getUserRouletteState(authEmail);
    const hasBonus = Number(state.bonusSpins || 0) > 0;
    if (!state.baseCanSpin && !hasBonus && state.expiresAt && Date.now() < state.expiresAt) {
      return res.status(400).json({
        ok: false,
        error: 'Tu as déjà tourné la roulette aujourd\'hui. Réessaye après le compte à rebours de 24h ou débloque un tour bonus avec ton Streak quotidien.',
        canSpin: false,
        baseCanSpin: false,
        bonusSpins: 0,
        code: state.code,
        pct: state.pct,
        used: state.used,
        expiresAt: state.expiresAt,
        remainingMs: state.remainingMs,
      });
    }
    const usedBonusSpin = !state.baseCanSpin && hasBonus;
    const nextBonusSpins = usedBonusSpin ? Math.max(0, Number(state.bonusSpins) - 1) : Number(state.bonusSpins || 0);

    // Weighted random: 1%-5% = 85%, 6%-10% = 15% (progressively rarer)
    const roll = crypto.randomInt(0, 1000);
    let pct = 1;
    if (roll < 220) pct = 1;        // 22.0%
    else if (roll < 420) pct = 2;   // 20.0%
    else if (roll < 600) pct = 3;   // 18.0%
    else if (roll < 750) pct = 4;   // 15.0%
    else if (roll < 850) pct = 5;   // 10.0%
    else if (roll < 910) pct = 6;   //  6.0%
    else if (roll < 950) pct = 7;   //  4.0%
    else if (roll < 975) pct = 8;   //  2.5%
    else if (roll < 990) pct = 9;   //  1.5%
    else pct = 10;                  //  1.0%
    const randomNum = crypto.randomInt(100000, 999999);
    const newCode = `yonix-${randomNum}`;
    const expiresAt = Date.now() + TWENTY_FOUR_HOURS_MS;

    await persistRouletteState(
      authEmail,
      {
        code: newCode,
        pct,
        expiresAt,
        used: false,
        bonusSpins: nextBonusSpins,
      },
      state.stripeCust
    );

    return res.status(200).json({
      ok: true,
      canSpin: nextBonusSpins > 0,
      baseCanSpin: false,
      bonusSpins: nextBonusSpins,
      usedBonusSpin,
      code: newCode,
      pct,
      used: false,
      expiresAt,
      remainingMs: TWENTY_FOUR_HOURS_MS,
    });
  }

  return res.status(405).json({ error: 'Method not allowed' });
}
