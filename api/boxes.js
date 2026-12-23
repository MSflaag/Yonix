// api/boxes.js — Miaouss Boxes catalog, CSPRNG server-side opening (1x/3x/5x/10x), Stripe real-money only & Admin CRUD
import crypto from 'crypto';
import { getAuthenticatedEmail, validateVerifiedEmail, findUserAccount } from './auth/send-link.js';
import { getOrCreateProfileData, isAuthorizedAdmin, persistCustomOrderToStripe, loadCustomOrdersFromStripe } from './account/orders.js';
import {
  PAYPAL_EMAIL,
  buildPayPalMeUrl,
  isPayPalApiConfigured,
  isPayPalGmailConfigured,
  generatePayPalNote,
  findMatchingPayPalTransaction,
} from '../lib/paypal.js';

const localOrders = globalThis.__yonixOrders || (globalThis.__yonixOrders = new Map());
const claimedPaypalTx = globalThis.__yonixPaypalClaimedTx || (globalThis.__yonixPaypalClaimedTx = new Set());
import { validateCardInput } from './checkout.js';
import { sendOwnerDM } from '../lib/notify.js';
import { handleInventoryRequest } from '../lib/inventoryHandler.js';
import { computeStreakState } from '../lib/streakStore.js';
import {
  stripe,
  RARITIES,
  BOX_CATEGORIES,
  getBoxesCatalog,
  saveBoxesCatalog,
  getUserBoxState,
  saveUserBoxState,
  getGlobalBoxLogs,
  recordGlobalBoxOpenings,
  normalizeBoxRewards,
  drawRewardFromBox,
  buildReelStrip,
  isSessionClaimed,
  markSessionClaimed,
  withUserBoxLock,
  WIN_INDEX,
} from '../lib/boxStore.js';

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

function sanitizeBoxForPublic(box, includeAdmin = false) {
  const rewards = normalizeBoxRewards(box.rewards || []).map((r) => {
    const out = {
      id: r.id,
      name: r.name,
      image: r.image,
      value: Number(r.value) || 0,
      sellPrice: Number(r.sellPrice) || parseFloat(((Number(r.value) || 0) * 0.7).toFixed(2)),
      rarity: r.rarity || 'common',
      prob: Number(r.prob) || 0,
      exactProb: r.exactProb,
      stock: Number(r.stock),
      available: r.available,
      active: r.active !== false,
      type: r.type || 'key',
    };
    if (includeAdmin) {
      out.keys = Array.isArray(r.keys) ? r.keys : [];
      out.keysCount = out.keys.length;
    }
    return out;
  });
  return {
    id: box.id,
    name: box.name,
    category: box.category || 'starter',
    price: Number(box.price) || 1,
    image: box.image,
    featured: Boolean(box.featured),
    featuredTag: box.featuredTag || '',
    tagline: box.tagline || '',
    active: box.active !== false,
    rewards,
  };
}

function maskEmail(email) {
  const parts = String(email || '').split('@');
  const name = parts[0] || 'Client';
  return name.length <= 2 ? name[0] + '***' : name.slice(0, 2) + '***' + name.slice(-1);
}

async function executeServerBoxOpen({ email, box, count, fastSpin, paymentRef }) {
  const boxes = await getBoxesCatalog();
  const targetBox = boxes.find((b) => b.id === box.id);
  if (!targetBox) throw new Error('Box introuvable.');

  const userState = await getUserBoxState(email);
  const results = [];
  const reels = [];
  const logEntries = [];
  const nowIso = new Date().toISOString();

  for (let i = 0; i < count; i++) {
    const winner = drawRewardFromBox(targetBox);
    if (!winner) {
      if (i === 0) throw new Error('Cette box est actuellement en rupture de stock.');
      break;
    }
    const itemId = 'inv_' + crypto.randomBytes(8).toString('hex');
    const sellPrice = Number(winner.sellPrice) > 0
      ? Number(winner.sellPrice)
      : parseFloat(((Number(winner.value) || 0) * 0.7).toFixed(2));

    const invItem = {
      id: itemId,
      boxId: targetBox.id,
      boxName: targetBox.name,
      rewardId: winner.id,
      name: winner.name,
      image: winner.image,
      value: Number(winner.value) || 0,
      sellPrice,
      rarity: winner.rarity || 'common',
      type: winner.type || 'key',
      status: 'available',
      claimedKey: null,
      obtainedAt: nowIso,
      paymentRef: paymentRef || '',
    };

    userState.inventory.unshift(invItem);
    userState.history.unshift({
      id: itemId,
      boxId: targetBox.id,
      boxName: targetBox.name,
      rewardName: winner.name,
      rewardImage: winner.image,
      rewardValue: invItem.value,
      rarity: invItem.rarity,
      paid: Number(targetBox.price) || 0,
      obtainedAt: nowIso,
    });

    logEntries.push({
      id: itemId,
      userMask: maskEmail(email),
      userEmail: email,
      boxId: targetBox.id,
      boxName: targetBox.name,
      rewardName: winner.name,
      rewardImage: winner.image,
      rewardValue: invItem.value,
      rarity: invItem.rarity,
      obtainedAt: nowIso,
    });

    results.push(invItem);
    reels.push({
      winIndex: WIN_INDEX,
      winner: invItem,
      items: buildReelStrip(targetBox, winner),
    });
  }

  const actualCount = results.length;
  const totalPaid = parseFloat(((Number(targetBox.price) || 0) * actualCount).toFixed(2));
  userState.dailySpent = parseFloat(((Number(userState.dailySpent) || 0) + totalPaid).toFixed(2));

  if (paymentRef && String(paymentRef).startsWith('cs_')) {
    markSessionClaimed(paymentRef);
    if (!userState.claimedSessions.includes(paymentRef)) {
      userState.claimedSessions.unshift(paymentRef);
    }
  }

  await saveBoxesCatalog(boxes);
  await saveUserBoxState(email, userState);
  await recordGlobalBoxOpenings(logEntries, totalPaid);

  const summaryRewards = results.map((r) => `• **${r.name}** (${r.rarity.toUpperCase()} · ${r.value.toFixed(2)}€)`).join('\n');
  sendOwnerDM(
    `🎁 **MIAOUSS BOX OUVERTE (${actualCount}x)**\n` +
    `📧 **Client :** ${email}\n` +
    `📦 **Box :** ${targetBox.name}\n` +
    `💳 **Paiement réel :** ${totalPaid.toFixed(2)}€ (\`${paymentRef || 'CB'}\`)\n` +
    `🏆 **Lots :**\n${summaryRewards}`
  ).catch(() => {});

  return {
    ok: true,
    box: sanitizeBoxForPublic(targetBox),
    count: actualCount,
    totalPaid,
    fastSpin: Boolean(fastSpin),
    results,
    reels,
    inventory: userState.inventory,
    history: userState.history,
    dailySpent: userState.dailySpent,
    dailyLimit: userState.dailyLimit,
  };
}

export default async function handler(req, res) {
  if (req.query?.op === 'inventory' || String(req.url || '').startsWith('/api/inventory')) {
    return handleInventoryRequest(req, res);
  }
  const email = getAuthenticatedEmail(req);

  if (req.method === 'GET') {
    const boxes = await getBoxesCatalog();
    const logs = await getGlobalBoxLogs();
    const boxId = req.query?.id ? String(req.query.id).trim() : null;
    const isAdmin = Boolean(email && isAuthorizedAdmin(email, req.headers['x-admin-key']));

    const visibleBoxes = boxes
      .filter((b) => isAdmin || b.active !== false)
      .map((b) => sanitizeBoxForPublic(b, isAdmin));

    let singleBox = null;
    if (boxId) {
      singleBox = visibleBoxes.find((b) => b.id === boxId) || null;
      if (!singleBox) {
        return res.status(404).json({ error: 'Miaouss Box introuvable.' });
      }
    }

    const openings = logs.openings || [];
    const recentDrops = openings.slice(0, 18).map(({ userEmail, ...rest }) => rest);
    const topDrops = [...openings]
      .sort((a, b) => (Number(b.rewardValue) || 0) - (Number(a.rewardValue) || 0))
      .slice(0, 10)
      .map(({ userEmail, ...rest }) => rest);

    let userState = null;
    if (email) {
      const [ust, prof] = await Promise.all([
        getUserBoxState(email),
        getOrCreateProfileData(email),
      ]);
      userState = {
        email,
        isAdmin,
        ageVerified: ust.ageVerified,
        warned: ust.warned,
        dailyLimit: ust.dailyLimit,
        dailySpent: ust.dailySpent,
        walletBalance: Number(prof.profile?.walletBalance || 0),
        streak: computeStreakState(prof.profile),
        savedCards: prof.cards || [],
        inventoryCount: (ust.inventory || []).filter((i) => i.status === 'available').length,
        history: (ust.history || []).slice(0, 20),
      };
    }

    res.setHeader('Cache-Control', 'no-store, max-age=0');
    return res.status(200).json({
      ok: true,
      boxes: visibleBoxes,
      box: singleBox,
      categories: BOX_CATEGORIES,
      rarities: RARITIES,
      recentDrops,
      topDrops,
      userState,
    });
  }

  if (req.method !== 'POST') {
    return res.status(405).json({ error: 'Method not allowed' });
  }

  if (!email) {
    return res.status(401).json({ error: 'Connexion obligatoire.', requireAuth: true });
  }
  const emailCheck = validateVerifiedEmail(email);
  if (!emailCheck.valid) {
    return res.status(403).json({ error: emailCheck.error, requireAuth: true });
  }
  const authEmail = emailCheck.email;
  const body = req.body || {};
  const action = String(body.action || '').trim();

  // ── USER RESPONSIBLE PLAY ACTIONS ──
  if (action === 'ack_warning') {
    if (!body.ageConfirmed) {
      return res.status(400).json({ error: 'Tu dois confirmer avoir 18 ans ou plus.' });
    }
    return withUserBoxLock(authEmail, async () => {
      const ust = await getUserBoxState(authEmail);
      ust.ageVerified = true;
      ust.warned = true;
      if (body.dailyLimit !== undefined) {
        const lim = parseFloat(body.dailyLimit);
        if (Number.isFinite(lim) && lim >= 5 && lim <= 2500) {
          ust.dailyLimit = parseFloat(lim.toFixed(2));
        }
      }
      await saveUserBoxState(authEmail, ust);
      return res.status(200).json({ ok: true, ageVerified: true, warned: true, dailyLimit: ust.dailyLimit });
    });
  }

  if (action === 'set_limit') {
    const lim = parseFloat(body.dailyLimit);
    if (!Number.isFinite(lim) || lim < 5 || lim > 2500) {
      return res.status(400).json({ error: 'Limite journalière invalide (entre 5€ et 2500€).' });
    }
    return withUserBoxLock(authEmail, async () => {
      const ust = await getUserBoxState(authEmail);
      ust.dailyLimit = parseFloat(lim.toFixed(2));
      await saveUserBoxState(authEmail, ust);
      return res.status(200).json({ ok: true, dailyLimit: ust.dailyLimit });
    });
  }

  // ── CLAIM PAID STRIPE CHECKOUT SESSION ──
  if (action === 'claim_session') {
    const sessionId = String(body.sessionId || body.session_id || '').trim();
    if (!sessionId || !sessionId.startsWith('cs_')) {
      return res.status(400).json({ error: 'Session de paiement invalide.' });
    }
    return withUserBoxLock(authEmail, async () => {
      const ust = await getUserBoxState(authEmail);
      if (isSessionClaimed(sessionId) || ust.claimedSessions.includes(sessionId)) {
        return res.status(409).json({ error: 'Cette ouverture a déjà été tirée et créditée à ton inventaire.' });
      }
      if (!stripe) {
        return res.status(400).json({ error: 'Stripe non configuré pour récupérer la session.' });
      }
      const session = await stripe.checkout.sessions.retrieve(sessionId);
      if (!session || session.payment_status !== 'paid') {
        return res.status(402).json({ error: 'Paiement non confirmé par Stripe.' });
      }
      const m = session.metadata || {};
      if (m.type !== 'miaouss_box' || String(m.accountEmail || '').toLowerCase() !== authEmail) {
        return res.status(403).json({ error: 'Cette session de box ne correspond pas à ton compte.' });
      }
      const boxes = await getBoxesCatalog();
      const box = boxes.find((b) => b.id === m.boxId);
      if (!box) return res.status(404).json({ error: 'Box introuvable.' });

      const count = [1, 3, 5, 10].includes(Number(m.count)) ? Number(m.count) : 1;
      const fastSpin = m.fastSpin === '1';
      try {
        const result = await executeServerBoxOpen({
          email: authEmail,
          box,
          count,
          fastSpin,
          paymentRef: session.id,
        });
        return res.status(200).json(result);
      } catch (err) {
        return res.status(400).json({ error: err.message });
      }
    });
  }

  // ── PAYPAL : 1) CRÉATION DE NOTE UNIQUE POUR UNE MIAOUSS BOX ──
  if (action === 'paypal_create') {
    const boxId = String(body.boxId || '').trim();
    const count = parseInt(body.count, 10);
    const fastSpin = Boolean(body.fastSpin);
    if (![1, 3, 5, 10].includes(count)) {
      return res.status(400).json({ error: 'Multiplicateur invalide (x1, x3, x5 ou x10 uniquement).' });
    }
    return withUserBoxLock(authEmail, async () => {
      const boxes = await getBoxesCatalog();
      const box = boxes.find((b) => b.id === boxId && b.active !== false);
      if (!box) return res.status(404).json({ error: 'Cette Miaouss Box n’est plus disponible.' });

      const activeRewards = (box.rewards || []).filter((r) => r.active !== false && (r.stock === -1 || Number(r.stock) > 0));
      if (!activeRewards.length) return res.status(400).json({ error: 'Tous les lots de cette box sont en rupture de stock.' });
      const hasUnlimited = activeRewards.some((r) => r.stock === -1);
      if (!hasUnlimited) {
        const totalStock = activeRewards.reduce((s, r) => s + Math.max(0, Number(r.stock) || 0), 0);
        if (totalStock < count) return res.status(400).json({ error: `Stock restant insuffisant pour ouvrir ${count}x (reste ${totalStock} lot(s)).` });
      }

      const ust = await getUserBoxState(authEmail);
      if (!ust.ageVerified) {
        return res.status(403).json({ error: 'Tu dois valider la prévention Miaouss (18+) avant d’ouvrir une box.', requireWarning: true });
      }

      const unitPrice = Number(box.price) || 1;
      const totalEuros = parseFloat((unitPrice * count).toFixed(2));
      const totalCents = Math.round(totalEuros * 100);
      if (totalCents < 50) return res.status(400).json({ error: 'Montant minimum : 0,50 €.' });
      if (ust.dailySpent + totalEuros > ust.dailyLimit) {
        return res.status(400).json({ error: `Limite journalière atteinte (${ust.dailySpent.toFixed(2)}€ / ${ust.dailyLimit.toFixed(2)}€).` });
      }

      await loadCustomOrdersFromStripe();
      const existingNotes = new Set();
      for (const ord of localOrders.values()) {
        const n = String(ord?.metadata?.paypalNote || '').trim().toUpperCase();
        if (n) existingNotes.add(n);
      }
      const paypalNote = generatePayPalNote(existingNotes);
      const sessionId = 'cs_pp_box_' + crypto.randomBytes(8).toString('hex');
      const amountFormatted = (totalCents / 100).toFixed(2).replace('.', ',') + ' €';

      const orderRecord = {
        id: sessionId,
        created: Math.floor(Date.now() / 1000),
        payment_status: 'unpaid',
        payment_method: 'PayPal',
        amount_total: totalCents,
        currency: 'eur',
        customer_email: authEmail,
        customer_details: { email: authEmail },
        metadata: {
          type: 'miaouss_box',
          accountEmail: authEmail,
          boxId: box.id,
          boxName: String(box.name || 'Miaouss Box').slice(0, 120),
          count: String(count),
          fastSpin: fastSpin ? '1' : '0',
          productName: `${box.name} (${count}x Miaouss Box)`,
          tierName: `Box ×${count}`,
          priceRaw: amountFormatted,
          deliveryStatus: 'pending',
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
        paypalMeUrl: buildPayPalMeUrl(totalCents),
        amountCents: totalCents,
        amountFormatted,
        gmailAutoEnabled: isPayPalGmailConfigured(),
        autoVerifyEnabled: isPayPalApiConfigured() || isPayPalGmailConfigured(),
      });
    });
  }

  // ── PAYPAL : 2) VÉRIFICATION & OUVERTURE AUTOMATIQUE DE LA BOX ──
  if (action === 'paypal_verify_open') {
    const sessionId = String(body.sessionId || '').trim();
    if (!sessionId.startsWith('cs_pp_box_')) {
      return res.status(400).json({ error: 'Session PayPal invalide. Régénère une note.' });
    }
    const notifyManual = Boolean(body.notifyManual);
    const payerRef = String(body.payerRef || '').trim().slice(0, 120);

    return withUserBoxLock(authEmail, async () => {
      const ust = await getUserBoxState(authEmail);
      if (isSessionClaimed(sessionId) || ust.claimedSessions.includes(sessionId)) {
        return res.status(409).json({ error: 'Cette ouverture PayPal a déjà été créditée à ton inventaire.' });
      }

      await loadCustomOrdersFromStripe();
      for (const o of localOrders.values()) {
        const tx = String(o?.metadata?.paypalTxId || '').trim();
        if (tx) claimedPaypalTx.add(tx);
      }

      const order = localOrders.get(sessionId);
      if (!order) {
        return res.status(404).json({ error: 'Session PayPal introuvable. Clique sur « Nouvelle note ».' });
      }
      const m = order.metadata || {};
      if (m.type !== 'miaouss_box' || String(order.customer_email || m.accountEmail || '').toLowerCase() !== authEmail) {
        return res.status(403).json({ error: 'Cette session PayPal appartient à un autre compte.' });
      }

      // Déjà confirmé par le script Gmail (ou validation admin) → on ouvre immédiatement !
      let confirmed = order.payment_status === 'paid';

      if (!confirmed && isPayPalApiConfigured()) {
        const optionalTxId = payerRef && !payerRef.includes('@') ? payerRef.replace(/[^A-Za-z0-9_-]/g, '') : '';
        const searchRes = await findMatchingPayPalTransaction({
          note: m.paypalNote,
          expectedCents: order.amount_total,
          createdTs: order.created,
          claimedTxIds: claimedPaypalTx,
          optionalTxId,
        });
        if (searchRes.found && searchRes.transaction) {
          claimedPaypalTx.add(searchRes.transaction.id);
          order.payment_status = 'paid';
          order.metadata = {
            ...m,
            payment_status: 'paid',
            paypalStatus: 'verified',
            paypalTxId: searchRes.transaction.id,
            paypalVerifiedAt: new Date().toISOString(),
          };
          localOrders.set(sessionId, order);
          await persistCustomOrderToStripe(order);
          confirmed = true;
        }
      }

      if (!confirmed) {
        if (notifyManual && order.metadata?.paypalManualNotified !== 'true') {
          const isEmailRef = payerRef.includes('@');
          order.payment_status = 'pending_verification';
          order.metadata = {
            ...m,
            payment_status: 'pending_verification',
            paypalStatus: 'pending_manual_verification',
            ...(isEmailRef ? { paypalPayerEmail: payerRef.toLowerCase() } : {}),
            ...(payerRef && !isEmailRef ? { paypalClaimedTxId: payerRef } : {}),
            paypalManualNotified: 'true',
            paypalSubmittedAt: new Date().toISOString(),
          };
          localOrders.set(sessionId, order);
          await persistCustomOrderToStripe(order);

          const ownerId = process.env.DISCORD_OWNER_ID;
          const ping = ownerId ? `<@${ownerId}>` : '@owner';
          sendOwnerDM(
            `${ping} ⏳ **VÉRIFICATION PAYPAL BOX — YONIX**\n\n` +
            `📧 **Client :** ${authEmail}\n` +
            `🎁 **Box :** ${m.productName || m.boxId}\n` +
            `💰 **Montant attendu :** ${m.priceRaw}\n` +
            `🏦 **Compte PayPal :** \`${PAYPAL_EMAIL}\`\n` +
            `📝 **Note unique :** \`${m.paypalNote}\`\n` +
            (payerRef ? `👤 **Réf. indiquée :** \`${payerRef}\`\n` : '') +
            `🔗 **Session :** \`${sessionId}\`\n\n` +
            `Auto-vérification Gmail en cours (ou valide manuellement dans Admin → Commandes).`
          ).catch(() => {});
        }
        return res.status(200).json({
          ok: false,
          pending: true,
          verified: false,
          message: `Paiement PayPal (${m.paypalNote}) pas encore détecté. Vérification automatique toutes les 5 s (compte ~1 min après l’envoi).`,
        });
      }

      const boxes = await getBoxesCatalog();
      const box = boxes.find((b) => b.id === m.boxId);
      if (!box) return res.status(404).json({ error: 'Box introuvable.' });

      const count = [1, 3, 5, 10].includes(Number(m.count)) ? Number(m.count) : 1;
      const fastSpin = m.fastSpin === '1';
      try {
        const result = await executeServerBoxOpen({
          email: authEmail,
          box,
          count,
          fastSpin,
          paymentRef: sessionId,
        });
        order.metadata = {
          ...(order.metadata || {}),
          deliveryStatus: 'delivered',
          deliveredAt: String(Math.floor(Date.now() / 1000)),
        };
        localOrders.set(sessionId, order);
        await persistCustomOrderToStripe(order);
        return res.status(200).json({ ...result, verified: true });
      } catch (err) {
        return res.status(400).json({ error: err.message });
      }
    });
  }

  // ── REAL-MONEY BOX OPENING (NO WALLET CREDITS ALLOWED) ──
  if (action === 'open') {
    const paymentMode = String(body.paymentMode || 'direct_card').trim();
    if (paymentMode === 'wallet' || body.useWallet) {
      return res.status(400).json({
        error: 'Seul l’argent réel (Carte bancaire, Stripe ou PayPal) peut être misé. Le solde boutique n’est pas utilisable sur les Miaouss Boxes.',
      });
    }

    const boxId = String(body.boxId || '').trim();
    const count = parseInt(body.count, 10);
    const fastSpin = Boolean(body.fastSpin);
    if (![1, 3, 5, 10].includes(count)) {
      return res.status(400).json({ error: 'Multiplicateur invalide (x1, x3, x5 ou x10 uniquement).' });
    }

    return withUserBoxLock(authEmail, async () => {
      const boxes = await getBoxesCatalog();
      const box = boxes.find((b) => b.id === boxId && b.active !== false);
      if (!box) {
        return res.status(404).json({ error: 'Cette Miaouss Box n’est plus disponible.' });
      }

      const activeRewards = (box.rewards || []).filter((r) => r.active !== false && (r.stock === -1 || Number(r.stock) > 0));
      if (!activeRewards.length) {
        return res.status(400).json({ error: 'Tous les lots de cette box sont en rupture de stock.' });
      }
      const hasUnlimited = activeRewards.some((r) => r.stock === -1);
      if (!hasUnlimited) {
        const totalStock = activeRewards.reduce((s, r) => s + Math.max(0, Number(r.stock) || 0), 0);
        if (totalStock < count) {
          return res.status(400).json({ error: `Stock restant insuffisant pour ouvrir ${count}x (reste ${totalStock} lot(s)).` });
        }
      }

      const ust = await getUserBoxState(authEmail);
      if (!ust.ageVerified) {
        return res.status(403).json({
          error: 'Tu dois valider la prévention Miaouss (18+) avant d’ouvrir une box.',
          requireWarning: true,
        });
      }

      const unitPrice = Number(box.price) || 1;
      const totalEuros = parseFloat((unitPrice * count).toFixed(2));
      const totalCents = Math.round(totalEuros * 100);
      if (totalCents < 50) {
        return res.status(400).json({ error: 'Montant minimum Stripe : 0,50 €.' });
      }

      if (ust.dailySpent + totalEuros > ust.dailyLimit) {
        return res.status(400).json({
          error: `Limite journalière atteinte (${ust.dailySpent.toFixed(2)}€ / ${ust.dailyLimit.toFixed(2)}€).`,
        });
      }

      const siteUrl = getSiteUrl(req);
      let paymentRef = '';

      if (stripe) {
        let stripeCustomerId = null;
        try {
          const acct = await findUserAccount(authEmail);
          if (acct?.customer?.id) stripeCustomerId = acct.customer.id;
          else {
            const c = await stripe.customers.create({ email: authEmail, metadata: { accountVerified: 'true' } });
            stripeCustomerId = c.id;
          }
        } catch (_) {}

        if (paymentMode === 'stripe') {
          try {
            const session = await stripe.checkout.sessions.create({
              mode: 'payment',
              ...(stripeCustomerId ? { customer: stripeCustomerId } : { customer_email: authEmail }),
              line_items: [
                {
                  price_data: {
                    currency: 'eur',
                    product_data: {
                      name: `${box.name} (${count}x Miaouss Box)`,
                    },
                    unit_amount: Math.round(unitPrice * 100),
                  },
                  quantity: count,
                },
              ],
              metadata: {
                type: 'miaouss_box',
                accountEmail: authEmail,
                boxId: box.id,
                count: String(count),
                fastSpin: fastSpin ? '1' : '0',
              },
              success_url: `${siteUrl}/box?id=${encodeURIComponent(box.id)}&count=${count}&fast=${fastSpin ? 1 : 0}&session_id={CHECKOUT_SESSION_ID}`,
              cancel_url: `${siteUrl}/box?id=${encodeURIComponent(box.id)}&cancelled=1`,
            });
            return res.status(200).json({ ok: true, requiresRedirect: true, url: session.url });
          } catch (sErr) {
            return res.status(400).json({ error: sErr.message || 'Impossible de lancer Stripe Checkout.' });
          }
        }

        // Direct CB or saved PaymentMethod
        let pmId = body.savedCard?.id && String(body.savedCard.id).startsWith('pm_') ? body.savedCard.id : null;
        if (!pmId) {
          const check = validateCardInput(body.card);
          if (!check.ok) return res.status(400).json({ error: check.error });
          const rawNum = String(body.card.cardNumber || '').replace(/\D/g, '');
          const expMatch = String(body.card.exp || '').trim().match(/^(0[1-9]|1[0-2])\/(\d{2})$/);
          try {
            const pm = await stripe.paymentMethods.create({
              type: 'card',
              card: {
                number: rawNum,
                exp_month: parseInt(expMatch[1], 10),
                exp_year: 2000 + parseInt(expMatch[2], 10),
                cvc: String(body.card.cvv || '').replace(/\D/g, ''),
              },
              billing_details: { name: check.name, email: authEmail },
            });
            pmId = pm.id;
            if (stripeCustomerId) {
              try { await stripe.paymentMethods.attach(pm.id, { customer: stripeCustomerId }); } catch (_) {}
            }
          } catch (pmErr) {
            return res.status(402).json({ error: pmErr.message || 'Carte bancaire refusée.' });
          }
        }

        try {
          const pi = await stripe.paymentIntents.create({
            amount: totalCents,
            currency: 'eur',
            payment_method: pmId,
            confirm: true,
            return_url: `${siteUrl}/box?id=${encodeURIComponent(box.id)}`,
            ...(stripeCustomerId ? { customer: stripeCustomerId } : {}),
            metadata: {
              type: 'miaouss_box',
              accountEmail: authEmail,
              boxId: box.id,
              count: String(count),
            },
          });
          if (pi.status !== 'succeeded') {
            return res.status(402).json({ error: 'Authentification 3DS requise — utilise le paiement Stripe Checkout.' });
          }
          paymentRef = pi.id;
        } catch (piErr) {
          return res.status(402).json({ error: piErr.message || 'Paiement refusé par la banque.' });
        }
      } else {
        // Local dev without STRIPE_SECRET_KEY: validate Luhn card input strictly or simulated Stripe redirect
        if (paymentMode === 'direct_card' && !body.savedCard?.last4) {
          const check = validateCardInput(body.card);
          if (!check.ok) return res.status(400).json({ error: check.error });
        }
        paymentRef = 'cs_box_dev_' + crypto.randomBytes(8).toString('hex');
      }

      try {
        const result = await executeServerBoxOpen({
          email: authEmail,
          box,
          count,
          fastSpin,
          paymentRef,
        });
        return res.status(200).json(result);
      } catch (err) {
        return res.status(400).json({ error: err.message });
      }
    });
  }

  // ── ADMIN ACTIONS ──
  if (action.startsWith('admin_')) {
    if (!isAuthorizedAdmin(authEmail, body.adminKey)) {
      return res.status(403).json({ error: 'Accès administrateur refusé.' });
    }

    if (action === 'admin_get') {
      const [boxes, logs] = await Promise.all([getBoxesCatalog(), getGlobalBoxLogs()]);
      return res.status(200).json({
        ok: true,
        boxes: boxes.map((b) => sanitizeBoxForPublic(b, true)),
        openings: logs.openings || [],
        stats: logs.stats || { totalOpens: 0, totalRevenue: 0, totalRewardValue: 0 },
      });
    }

    if (action === 'admin_save_box') {
      const boxes = await getBoxesCatalog();
      const b = body.box || {};
      const name = String(b.name || '').trim().slice(0, 80);
      const price = parseFloat(b.price);
      if (!name || !Number.isFinite(price) || price < 0.5) {
        return res.status(400).json({ error: 'Nom et prix (>= 0,50€) requis.' });
      }
      const boxId = String(b.id || '').trim() || ('box-' + crypto.randomBytes(4).toString('hex'));
      const idx = boxes.findIndex((x) => x.id === boxId);
      const payload = {
        id: boxId,
        name,
        category: String(b.category || 'starter').trim(),
        price: parseFloat(price.toFixed(2)),
        image: String(b.image || '/logos/boxes/box-starter.png').trim(),
        featured: Boolean(b.featured),
        featuredTag: String(b.featuredTag || '').trim().slice(0, 60),
        tagline: String(b.tagline || '').trim().slice(0, 140),
        active: b.active !== false,
        rewards: idx >= 0 ? (boxes[idx].rewards || []) : [],
      };
      if (idx >= 0) boxes[idx] = payload;
      else boxes.push(payload);
      await saveBoxesCatalog(boxes);
      return res.status(200).json({ ok: true, boxes: boxes.map((x) => sanitizeBoxForPublic(x, true)) });
    }

    if (action === 'admin_delete_box') {
      const boxes = await getBoxesCatalog();
      const next = boxes.filter((x) => x.id !== String(body.boxId || ''));
      await saveBoxesCatalog(next);
      return res.status(200).json({ ok: true, boxes: next.map((x) => sanitizeBoxForPublic(x, true)) });
    }

    if (action === 'admin_toggle_box') {
      const boxes = await getBoxesCatalog();
      const target = boxes.find((x) => x.id === String(body.boxId || ''));
      if (!target) return res.status(404).json({ error: 'Box introuvable.' });
      target.active = Boolean(body.active);
      await saveBoxesCatalog(boxes);
      return res.status(200).json({ ok: true, boxes: boxes.map((x) => sanitizeBoxForPublic(x, true)) });
    }

    if (action === 'admin_save_reward') {
      const boxes = await getBoxesCatalog();
      const target = boxes.find((x) => x.id === String(body.boxId || ''));
      if (!target) return res.status(404).json({ error: 'Box introuvable.' });

      const r = body.reward || {};
      const name = String(r.name || '').trim().slice(0, 80);
      const value = parseFloat(r.value);
      const prob = parseFloat(r.prob);
      if (!name || !Number.isFinite(value) || value < 0 || !Number.isFinite(prob) || prob <= 0) {
        return res.status(400).json({ error: 'Nom, valeur (>= 0) et probabilité (> 0) requis.' });
      }
      const sellPrice = Number.isFinite(parseFloat(r.sellPrice))
        ? parseFloat(parseFloat(r.sellPrice).toFixed(2))
        : parseFloat((value * 0.7).toFixed(2));
      const stockNum = parseInt(r.stock, 10);
      const stock = Number.isNaN(stockNum) ? -1 : stockNum;
      const keys = typeof r.keysText === 'string'
        ? r.keysText.split(/\r?\n/).map((k) => k.trim()).filter(Boolean)
        : (Array.isArray(r.keys) ? r.keys : []);

      const rewardId = String(r.id || '').trim() || ('rw-' + crypto.randomBytes(4).toString('hex'));
      const rwObj = {
        id: rewardId,
        name,
        image: String(r.image || '/logos/netflix.png').trim(),
        value: parseFloat(value.toFixed(2)),
        sellPrice,
        rarity: RARITIES[r.rarity] ? r.rarity : 'common',
        prob: parseFloat(prob.toFixed(2)),
        stock,
        active: r.active !== false,
        type: String(r.type || 'key').trim(),
        keys,
      };
      target.rewards = target.rewards || [];
      const rIdx = target.rewards.findIndex((x) => x.id === rewardId);
      if (rIdx >= 0) target.rewards[rIdx] = rwObj;
      else target.rewards.push(rwObj);
      await saveBoxesCatalog(boxes);
      return res.status(200).json({ ok: true, boxes: boxes.map((x) => sanitizeBoxForPublic(x, true)) });
    }

    if (action === 'admin_delete_reward') {
      const boxes = await getBoxesCatalog();
      const target = boxes.find((x) => x.id === String(body.boxId || ''));
      if (!target) return res.status(404).json({ error: 'Box introuvable.' });
      target.rewards = (target.rewards || []).filter((x) => x.id !== String(body.rewardId || ''));
      await saveBoxesCatalog(boxes);
      return res.status(200).json({ ok: true, boxes: boxes.map((x) => sanitizeBoxForPublic(x, true)) });
    }
  }

  return res.status(400).json({ error: 'Action inconnue.' });
}
