// api/inventory.js — Inventaire utilisateur Miaouss Boxes : Récupérer (Claim) & Revendre vers solde boutique
import crypto from 'crypto';
import { getAuthenticatedEmail, validateVerifiedEmail } from './auth/send-link.js';
import { getOrCreateProfileData, persistProfileData } from './account/orders.js';
import { sendOwnerDM } from '../lib/notify.js';
import {
  getBoxesCatalog,
  saveBoxesCatalog,
  getUserBoxState,
  saveUserBoxState,
  withUserBoxLock,
  RARITIES,
} from '../lib/boxStore.js';

export default async function handler(req, res) {
  const email = getAuthenticatedEmail(req);
  if (!email) {
    return res.status(401).json({ error: 'Connexion requise.', requireAuth: true });
  }
  const emailCheck = validateVerifiedEmail(email);
  if (!emailCheck.valid) {
    return res.status(403).json({ error: emailCheck.error, requireAuth: true });
  }
  const authEmail = emailCheck.email;

  if (req.method === 'GET') {
    const [ust, prof] = await Promise.all([
      getUserBoxState(authEmail),
      getOrCreateProfileData(authEmail),
    ]);
    res.setHeader('Cache-Control', 'no-store, max-age=0');
    return res.status(200).json({
      ok: true,
      email: authEmail,
      walletBalance: Number(prof.profile?.walletBalance || 0),
      inventory: ust.inventory || [],
      history: ust.history || [],
      rarities: RARITIES,
    });
  }

  if (req.method !== 'POST') {
    return res.status(405).json({ error: 'Method not allowed' });
  }

  const { action, itemId } = req.body || {};
  if (!itemId) {
    return res.status(400).json({ error: 'Identifiant du lot manquant.' });
  }

  if (action === 'claim') {
    return withUserBoxLock(authEmail, async () => {
      const ust = await getUserBoxState(authEmail);
      const item = (ust.inventory || []).find((i) => i.id === String(itemId));
      if (!item) return res.status(404).json({ error: 'Lot introuvable dans ton inventaire.' });
      if (item.status !== 'available') {
        return res.status(400).json({ error: 'Ce lot a déjà été récupéré ou revendu.' });
      }

      // Check if admin pre-loaded keys in box catalog
      let assignedKey = '';
      const boxes = await getBoxesCatalog();
      const box = boxes.find((b) => b.id === item.boxId);
      const rw = box?.rewards?.find((r) => r.id === item.rewardId);
      if (rw && Array.isArray(rw.keys) && rw.keys.length > 0) {
        assignedKey = rw.keys.shift();
        await saveBoxesCatalog(boxes);
      } else {
        const prefix = item.type === 'promo' ? 'yonix-' : 'YONIX-CLAIM-';
        assignedKey = prefix + crypto.randomBytes(3).toString('hex').toUpperCase();
      }

      item.status = 'claimed';
      item.claimedKey = assignedKey;
      item.claimedAt = new Date().toISOString();
      await saveUserBoxState(authEmail, ust);

      sendOwnerDM(
        `🎟️ **LOT MIAOUSS BOX RÉCLAMÉ**\n` +
        `📧 **Client :** ${authEmail}\n` +
        `📦 **Box :** ${item.boxName}\n` +
        `🎁 **Lot :** ${item.name} (${Number(item.value || 0).toFixed(2)}€)\n` +
        `🔑 **Référence / Clé :** \`${assignedKey}\``
      ).catch(() => {});

      return res.status(200).json({
        ok: true,
        item,
        inventory: ust.inventory,
        message: 'Lot récupéré !',
      });
    });
  }

  if (action === 'sell') {
    return withUserBoxLock(authEmail, async () => {
      const ust = await getUserBoxState(authEmail);
      const item = (ust.inventory || []).find((i) => i.id === String(itemId));
      if (!item) return res.status(404).json({ error: 'Lot introuvable dans ton inventaire.' });
      if (item.status !== 'available') {
        return res.status(400).json({ error: 'Ce lot ne peut plus être revendu.' });
      }

      // Always resolve authoritative buyback price server-side
      const boxes = await getBoxesCatalog();
      const box = boxes.find((b) => b.id === item.boxId);
      const rw = box?.rewards?.find((r) => r.id === item.rewardId);
      const authoritativeSell = rw
        ? (Number(rw.sellPrice) > 0 ? Number(rw.sellPrice) : parseFloat(((Number(rw.value) || 0) * 0.7).toFixed(2)))
        : (Number(item.sellPrice) > 0 ? Number(item.sellPrice) : parseFloat(((Number(item.value) || 0) * 0.7).toFixed(2)));

      if (!Number.isFinite(authoritativeSell) || authoritativeSell <= 0) {
        return res.status(400).json({ error: 'Prix de reprise invalide.' });
      }

      const { profile, cards, stripeCust } = await getOrCreateProfileData(authEmail);
      const curBal = parseFloat(Number(profile.walletBalance || 0).toFixed(2));
      const newBalance = parseFloat((curBal + authoritativeSell).toFixed(2));

      await persistProfileData(authEmail, { ...profile, walletBalance: newBalance }, cards, stripeCust);

      item.status = 'sold';
      item.soldFor = authoritativeSell;
      item.soldAt = new Date().toISOString();
      await saveUserBoxState(authEmail, ust);

      return res.status(200).json({
        ok: true,
        item,
        soldAmount: authoritativeSell,
        walletBalance: newBalance,
        inventory: ust.inventory,
        message: `+${authoritativeSell.toFixed(2)}€ crédités sur ton solde boutique !`,
      });
    });
  }

  return res.status(400).json({ error: 'Action invalide.' });
}
