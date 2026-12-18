// lib/boxStore.js — Miaouss Boxes catalog, CSPRNG draw engine, user inventory & Stripe/local persistence
import Stripe from 'stripe';
import crypto from 'crypto';
import fs from 'fs';
import path from 'path';
import os from 'os';
import { findUserAccount } from '../api/auth/send-link.js';

const stripeKey = (process.env.STRIPE_SECRET_KEY || '').trim();
const isRealStripeKey =
  Boolean(stripeKey) &&
  (stripeKey.startsWith('sk_live_') || stripeKey.startsWith('sk_test_')) &&
  !stripeKey.includes('...');

export const stripe = isRealStripeKey
  ? new Stripe(stripeKey, { apiVersion: '2023-10-16' })
  : null;

export const RARITIES = {
  common:    { label: 'Common',    color: '#94A3B8', bg: 'rgba(148, 163, 184, 0.14)', glow: 'rgba(148, 163, 184, 0.25)', order: 1 },
  uncommon:  { label: 'Uncommon',  color: '#22C55E', bg: 'rgba(34, 197, 94, 0.14)',   glow: 'rgba(34, 197, 94, 0.35)',   order: 2 },
  rare:      { label: 'Rare',      color: '#3B82F6', bg: 'rgba(59, 130, 246, 0.16)',  glow: 'rgba(59, 130, 246, 0.42)',  order: 3 },
  epic:      { label: 'Epic',      color: '#A855F7', bg: 'rgba(168, 85, 247, 0.16)',  glow: 'rgba(168, 85, 247, 0.48)',  order: 4 },
  legendary: { label: 'Legendary', color: '#F97316', bg: 'rgba(249, 115, 22, 0.18)',  glow: 'rgba(249, 115, 22, 0.55)',  order: 5 },
  mythic:    { label: 'Mythic',    color: '#EF4444', bg: 'rgba(239, 68, 68, 0.20)',   glow: 'rgba(239, 68, 68, 0.65)',   order: 6 },
};

export const BOX_CATEGORIES = [
  { id: 'all',       label: 'Toutes' },
  { id: 'starter',   label: 'Starter Boxes' },
  { id: 'premium',   label: 'Premium Boxes' },
  { id: 'rare',      label: 'Rare Boxes' },
  { id: 'legendary', label: 'Legendary Boxes' },
  { id: 'exclusive', label: 'Exclusive Boxes' },
  { id: 'limited',   label: 'Limited Edition Boxes' },
];

export const DEFAULT_BOXES = [
  {
    id: 'box-limited',
    name: 'Miaouss Collector',
    category: 'limited',
    price: 3.50,
    image: '/logos/boxes/box-limited.png',
    featured: true,
    featuredTag: 'ÉDITION LIMITÉE MIAOUSS',
    tagline: 'Édition spéciale limitée avant fermeture du coffre.',
    active: true,
    rewards: [
      { id: 'lim-1', name: 'Pièce Console Miaouss',    image: '/logos/boxes/rewards/consolation.svg', value: 0.80,  sellPrice: 0.56, rarity: 'common',    prob: 56.00, stock: -1, active: true, type: 'credit', keys: [] },
      { id: 'lim-2', name: 'Code Promo -5% Yonix',     image: '/logos/boxes/rewards/promo.svg',       value: 1.40,  sellPrice: 0.98, rarity: 'common',    prob: 25.00, stock: -1, active: true, type: 'promo',  keys: [] },
      { id: 'lim-3', name: 'Clé Deezer 1 Mois',        image: '/logos/boxes/rewards/deezer.svg',      value: 2.20,  sellPrice: 1.54, rarity: 'uncommon',  prob: 12.50, stock: 50, active: true, type: 'key',    keys: [] },
      { id: 'lim-4', name: 'Clé CapCut Pro 1 Mois',    image: '/logos/boxes/rewards/capcut.svg',      value: 3.00,  sellPrice: 2.10, rarity: 'uncommon',  prob: 4.50,  stock: 40, active: true, type: 'key',    keys: [] },
      { id: 'lim-5', name: 'Clé Crunchyroll 1 Mois',   image: '/logos/crunchyroll.png',               value: 7.50,  sellPrice: 5.25, rarity: 'rare',      prob: 1.30,  stock: 25, active: true, type: 'key',    keys: [] },
      { id: 'lim-6', name: 'Clé HBO Max 1 Mois',       image: '/logos/boxes/rewards/hbomax.svg',      value: 14.00, sellPrice: 9.80, rarity: 'epic',      prob: 0.50,  stock: 15, active: true, type: 'key',    keys: [] },
      { id: 'lim-7', name: 'Clé Spotify Premium 6 Mois', image: '/logos/spotify.png',                 value: 30.00, sellPrice: 21.00, rarity: 'legendary', prob: 0.16, stock: 8,  active: true, type: 'key',    keys: [] },
      { id: 'lim-8', name: 'Clé Netflix 4K 1 An',      image: '/logos/netflix.png',                   value: 70.00, sellPrice: 49.00, rarity: 'mythic',    prob: 0.04, stock: 5,  active: true, type: 'key',    keys: [] },
    ],
  },
  {
    id: 'box-starter',
    name: 'Miaouss Spark Crate',
    category: 'starter',
    price: 5.00,
    image: '/logos/boxes/box-starter.png',
    featured: false,
    tagline: 'Coffre d’entrée cristal à tirage instantané.',
    active: true,
    rewards: [
      { id: 'st-1', name: 'Lot Miaouss Console',       image: '/logos/boxes/rewards/consolation.svg', value: 1.10,  sellPrice: 0.77, rarity: 'common',    prob: 54.00, stock: -1, active: true, type: 'credit', keys: [] },
      { id: 'st-2', name: 'Code Promo -5% Yonix',      image: '/logos/boxes/rewards/promo.svg',       value: 2.00,  sellPrice: 1.40, rarity: 'common',    prob: 25.00, stock: -1, active: true, type: 'promo',  keys: [] },
      { id: 'st-3', name: 'Clé Deezer Duo 1 Mois',     image: '/logos/boxes/rewards/deezer.svg',      value: 3.00,  sellPrice: 2.10, rarity: 'uncommon',  prob: 13.50, stock: 50, active: true, type: 'key',    keys: [] },
      { id: 'st-4', name: 'Clé Prime Video 1 Mois',    image: '/logos/boxes/rewards/prime.svg',       value: 4.20,  sellPrice: 2.94, rarity: 'uncommon',  prob: 5.20,  stock: 40, active: true, type: 'key',    keys: [] },
      { id: 'st-5', name: 'Clé CapCut Pro 3 Mois',     image: '/logos/boxes/rewards/capcut.svg',      value: 9.50,  sellPrice: 6.65, rarity: 'rare',      prob: 1.50,  stock: 25, active: true, type: 'key',    keys: [] },
      { id: 'st-6', name: 'Clé Crunchyroll 6 Mois',    image: '/logos/crunchyroll.png',               value: 18.00, sellPrice: 12.60, rarity: 'epic',     prob: 0.55,  stock: 15, active: true, type: 'key',    keys: [] },
      { id: 'st-7', name: 'Clé ChatGPT Go Officiel',   image: '/logos/chatgpt.png',                   value: 38.00, sellPrice: 26.60, rarity: 'legendary', prob: 0.20, stock: 8,  active: true, type: 'key',    keys: [] },
      { id: 'st-8', name: 'Clé Netflix 4K + Disney+',  image: '/logos/netflix.png',                   value: 85.00, sellPrice: 59.50, rarity: 'mythic',    prob: 0.05, stock: 5,  active: true, type: 'key',    keys: [] },
    ],
  },
  {
    id: 'box-premium',
    name: 'Miaouss Crystal Chest',
    category: 'premium',
    price: 9.90,
    image: '/logos/boxes/box-premium.png',
    featured: false,
    tagline: 'Sélection streaming & outils créatifs.',
    active: true,
    rewards: [
      { id: 'pr-1', name: 'Lot Miaouss Console',       image: '/logos/boxes/rewards/consolation.svg', value: 2.20,   sellPrice: 1.54,  rarity: 'common',    prob: 52.00, stock: -1, active: true, type: 'credit', keys: [] },
      { id: 'pr-2', name: 'Clé Deezer Premium',        image: '/logos/boxes/rewards/deezer.svg',      value: 4.00,   sellPrice: 2.80,  rarity: 'common',    prob: 26.00, stock: 60, active: true, type: 'key',    keys: [] },
      { id: 'pr-3', name: 'Clé HBO Max 1 Mois',        image: '/logos/boxes/rewards/hbomax.svg',      value: 6.00,   sellPrice: 4.20,  rarity: 'uncommon',  prob: 14.00, stock: 45, active: true, type: 'key',    keys: [] },
      { id: 'pr-4', name: 'Clé Prime Video 3 Mois',    image: '/logos/boxes/rewards/prime.svg',       value: 8.50,   sellPrice: 5.95,  rarity: 'uncommon',  prob: 5.50,  stock: 30, active: true, type: 'key',    keys: [] },
      { id: 'pr-5', name: 'Clé Canva Pro 6 Mois',      image: '/logos/canva.png',                     value: 19.00,  sellPrice: 13.30, rarity: 'rare',      prob: 1.65,  stock: 20, active: true, type: 'key',    keys: [] },
      { id: 'pr-6', name: 'Clé Disney+ 1 An',          image: '/logos/disneyplus.png',                value: 38.00,  sellPrice: 26.60, rarity: 'epic',      prob: 0.60,  stock: 12, active: true, type: 'key',    keys: [] },
      { id: 'pr-7', name: 'Clé Gemini Pro+ 18 Mois',   image: '/logos/gemini.png',                    value: 80.00,  sellPrice: 56.00, rarity: 'legendary', prob: 0.20,  stock: 6,  active: true, type: 'key',    keys: [] },
      { id: 'pr-8', name: 'Clé Claude + Pack IA',      image: '/logos/claude.png',                    value: 160.00, sellPrice: 112.00, rarity: 'mythic',   prob: 0.05,  stock: 4,  active: true, type: 'key',    keys: [] },
    ],
  },
  {
    id: 'box-rare',
    name: 'Coffre Saphir Miaouss',
    category: 'rare',
    price: 15.00,
    image: '/logos/boxes/box-rare.png',
    featured: false,
    tagline: 'Coffre bleu haute tension avec accès gaming & IA.',
    active: true,
    rewards: [
      { id: 'ra-1', name: 'Lot Miaouss Console',       image: '/logos/boxes/rewards/consolation.svg', value: 3.20,   sellPrice: 2.24,  rarity: 'common',    prob: 53.00, stock: -1, active: true, type: 'credit', keys: [] },
      { id: 'ra-2', name: 'Code Promo -10% Yonix',     image: '/logos/boxes/rewards/promo.svg',       value: 6.00,   sellPrice: 4.20,  rarity: 'common',    prob: 25.00, stock: -1, active: true, type: 'promo',  keys: [] },
      { id: 'ra-3', name: 'Clé CapCut Pro',            image: '/logos/boxes/rewards/capcut.svg',      value: 9.50,   sellPrice: 6.65,  rarity: 'uncommon',  prob: 14.00, stock: 40, active: true, type: 'key',    keys: [] },
      { id: 'ra-4', name: 'Clé Crunchyroll 6 Mois',    image: '/logos/crunchyroll.png',               value: 12.50,  sellPrice: 8.75,  rarity: 'uncommon',  prob: 5.60,  stock: 25, active: true, type: 'key',    keys: [] },
      { id: 'ra-5', name: 'Clé Spotify Premium 1 An',  image: '/logos/spotify.png',                   value: 32.00,  sellPrice: 22.40, rarity: 'rare',      prob: 1.55,  stock: 15, active: true, type: 'key',    keys: [] },
      { id: 'ra-6', name: 'Accès Photoshop 2025',      image: '/logos/adobe.png',                     value: 55.00,  sellPrice: 38.50, rarity: 'epic',      prob: 0.60,  stock: 10, active: true, type: 'key',    keys: [] },
      { id: 'ra-7', name: 'Accès GTA 6 — PS5',         image: '/logos/gta6.png',                      value: 100.00, sellPrice: 70.00, rarity: 'legendary', prob: 0.20,  stock: 5,  active: true, type: 'key',    keys: [] },
      { id: 'ra-8', name: 'Pack Suprême Miaouss',      image: '/logos/boxes/rewards/jackpot.svg',     value: 240.00, sellPrice: 168.00, rarity: 'mythic',   prob: 0.05,  stock: 3,  active: true, type: 'key',    keys: [] },
    ],
  },
  {
    id: 'box-legendary',
    name: 'Forge Dorée Miaouss',
    category: 'legendary',
    price: 25.00,
    image: '/logos/boxes/box-legendary.png',
    featured: false,
    tagline: 'Gros coefficients et abonnements annuels premium.',
    active: true,
    rewards: [
      { id: 'lg-1', name: 'Lot Miaouss Console',       image: '/logos/boxes/rewards/consolation.svg', value: 5.50,   sellPrice: 3.85,  rarity: 'common',    prob: 55.00, stock: -1, active: true, type: 'credit', keys: [] },
      { id: 'lg-2', name: 'Clé Prime Video 6 Mois',    image: '/logos/boxes/rewards/prime.svg',       value: 10.50,  sellPrice: 7.35,  rarity: 'common',    prob: 24.00, stock: 40, active: true, type: 'key',    keys: [] },
      { id: 'lg-3', name: 'Clé HBO Max 6 Mois',        image: '/logos/boxes/rewards/hbomax.svg',      value: 16.00,  sellPrice: 11.20, rarity: 'uncommon',  prob: 13.50, stock: 30, active: true, type: 'key',    keys: [] },
      { id: 'lg-4', name: 'Clé Canva Pro 1 An',        image: '/logos/canva.png',                     value: 21.00,  sellPrice: 14.70, rarity: 'uncommon',  prob: 5.30,  stock: 20, active: true, type: 'key',    keys: [] },
      { id: 'lg-5', name: 'Clé ChatGPT Plus FA',       image: '/logos/chatgpt.png',                   value: 55.00,  sellPrice: 38.50, rarity: 'rare',      prob: 1.45,  stock: 12, active: true, type: 'key',    keys: [] },
      { id: 'lg-6', name: 'Accès GTA 6 — PS5',         image: '/logos/gta6.png',                      value: 90.00,  sellPrice: 63.00, rarity: 'epic',      prob: 0.55,  stock: 6,  active: true, type: 'key',    keys: [] },
      { id: 'lg-7', name: 'Clé Claude Pro Ultra',      image: '/logos/claude.png',                    value: 170.00, sellPrice: 119.00, rarity: 'legendary', prob: 0.16, stock: 4,  active: true, type: 'key',    keys: [] },
      { id: 'lg-8', name: 'Coffre Royal Team Rocket',  image: '/logos/boxes/rewards/jackpot.svg',     value: 400.00, sellPrice: 280.00, rarity: 'mythic',    prob: 0.04, stock: 2,  active: true, type: 'key',    keys: [] },
    ],
  },
  {
    id: 'box-exclusive',
    name: 'Vortex Miaouss VIP',
    category: 'exclusive',
    price: 39.90,
    image: '/logos/boxes/box-exclusive.png',
    featured: false,
    tagline: 'Coffre exclusif haute valeur avec lots mythiques.',
    active: true,
    rewards: [
      { id: 'ex-1', name: 'Lot Miaouss Console',       image: '/logos/boxes/rewards/consolation.svg', value: 8.50,   sellPrice: 5.95,   rarity: 'common',    prob: 56.00, stock: -1, active: true, type: 'credit', keys: [] },
      { id: 'ex-2', name: 'Duo Deezer & CapCut',       image: '/logos/boxes/rewards/deezer.svg',      value: 16.50,  sellPrice: 11.55,  rarity: 'common',    prob: 24.00, stock: 30, active: true, type: 'key',    keys: [] },
      { id: 'ex-3', name: 'Clé Crunchyroll Mega Fan',  image: '/logos/crunchyroll.png',               value: 26.00,  sellPrice: 18.20,  rarity: 'uncommon',  prob: 12.80, stock: 25, active: true, type: 'key',    keys: [] },
      { id: 'ex-4', name: 'Clé Netflix 4K 1 An',       image: '/logos/netflix.png',                   value: 34.00,  sellPrice: 23.80,  rarity: 'uncommon',  prob: 5.10,  stock: 20, active: true, type: 'key',    keys: [] },
      { id: 'ex-5', name: 'GTA 6 PS5 + Nitro Boost',   image: '/logos/gta6.png',                      value: 85.00,  sellPrice: 59.50,  rarity: 'rare',      prob: 1.40,  stock: 10, active: true, type: 'key',    keys: [] },
      { id: 'ex-6', name: 'Pack Photoshop + Gemini',   image: '/logos/adobe.png',                     value: 150.00, sellPrice: 105.00, rarity: 'epic',      prob: 0.50,  stock: 6,  active: true, type: 'key',    keys: [] },
      { id: 'ex-7', name: 'Clé Claude Max 100€',       image: '/logos/claude.png',                    value: 280.00, sellPrice: 196.00, rarity: 'legendary', prob: 0.16,  stock: 3,  active: true, type: 'key',    keys: [] },
      { id: 'ex-8', name: 'Trésor Absolu Miaouss',     image: '/logos/boxes/rewards/jackpot.svg',     value: 650.00, sellPrice: 455.00, rarity: 'mythic',    prob: 0.04,  stock: 2,  active: true, type: 'key',    keys: [] },
    ],
  },
];

// Global caches (survive hot requests; backed by Stripe metadata in prod + /tmp json in local dev)
const mem = globalThis.__yonixBoxStore || (globalThis.__yonixBoxStore = {
  boxes: null,
  users: new Map(),      // email -> { inventory: [], history: [], ageVerified: bool, dailyLimit: number, dailySpent: number, dailyDate: 'YYYY-MM-DD', warned: bool }
  logs: null,            // { openings: [], stats: { totalOpens, totalRevenue, totalRewardValue } }
  claimedSessions: new Set(),
  userLocks: new Map(),
});

const DEV_FILE = path.join(os.tmpdir(), 'yonix_boxes_state_v1.json');

function loadDevFile() {
  if (stripe) return null;
  try {
    if (fs.existsSync(DEV_FILE)) {
      return JSON.parse(fs.readFileSync(DEV_FILE, 'utf8'));
    }
  } catch (_) {}
  return null;
}

function saveDevFile() {
  if (stripe) return;
  try {
    const obj = {
      boxes: mem.boxes,
      users: Object.fromEntries(mem.users),
      logs: mem.logs,
      claimedSessions: Array.from(mem.claimedSessions),
    };
    fs.writeFileSync(DEV_FILE, JSON.stringify(obj), 'utf8');
  } catch (_) {}
}

export async function withUserBoxLock(rawEmail, fn) {
  const key = String(rawEmail || '').toLowerCase().trim() || 'anon';
  const prev = mem.userLocks.get(key) || Promise.resolve();
  let release;
  const next = new Promise((resolve) => { release = resolve; });
  mem.userLocks.set(key, next);
  await prev;
  try {
    return await fn();
  } finally {
    release();
    if (mem.userLocks.get(key) === next) {
      mem.userLocks.delete(key);
    }
  }
}

function packChunks(jsonStr, prefix = 'c_', maxChunks = 45) {
  const out = {};
  for (let i = 0; i < maxChunks; i++) {
    const slice = jsonStr.slice(i * 490, (i + 1) * 490);
    if (slice) out[`${prefix}${i}`] = slice;
    else out[`${prefix}${i}`] = '';
  }
  return out;
}

function unpackChunks(meta, prefix = 'c_', maxChunks = 45) {
  if (!meta) return '';
  let buf = '';
  for (let i = 0; i < maxChunks; i++) {
    const part = meta[`${prefix}${i}`];
    if (part) buf += part;
  }
  return buf;
}

function todayKey() {
  return new Date().toISOString().slice(0, 10);
}

function cloneDefaultBoxes() {
  return JSON.parse(JSON.stringify(DEFAULT_BOXES));
}

export async function getBoxesCatalog() {
  if (mem.boxes) return mem.boxes;

  const dev = loadDevFile();
  if (dev?.boxes && Array.isArray(dev.boxes) && dev.boxes.length) {
    mem.boxes = dev.boxes;
    return mem.boxes;
  }

  if (stripe) {
    try {
      const list = await stripe.customers.list({ email: 'boxes-catalog@yonix.store', limit: 10 });
      const cust = list.data.find((c) => c.description === 'YONIX_BOXES_CATALOG');
      if (cust) {
        const raw = unpackChunks(cust.metadata, 'c_', 45);
        if (raw) {
          const parsed = JSON.parse(raw);
          if (Array.isArray(parsed) && parsed.length) {
            mem.boxes = parsed;
            return mem.boxes;
          }
        }
      }
    } catch (e) {
      console.warn('[boxStore] catalog load warning:', e.message);
    }
  }

  mem.boxes = cloneDefaultBoxes();
  return mem.boxes;
}

export async function saveBoxesCatalog(boxes) {
  mem.boxes = boxes;
  saveDevFile();
  if (!stripe) return;
  try {
    const json = JSON.stringify(boxes);
    if (json.length > 45 * 490) {
      throw new Error('Catalogue trop volumineux pour les métadonnées.');
    }
    const meta = { ...packChunks(json, 'c_', 45), updatedAt: new Date().toISOString() };
    const list = await stripe.customers.list({ email: 'boxes-catalog@yonix.store', limit: 10 });
    const existing = list.data.find((c) => c.description === 'YONIX_BOXES_CATALOG');
    if (existing) {
      await stripe.customers.update(existing.id, { metadata: meta });
    } else {
      await stripe.customers.create({
        email: 'boxes-catalog@yonix.store',
        name: 'YONIX Boxes Catalog',
        description: 'YONIX_BOXES_CATALOG',
        metadata: meta,
      });
    }
  } catch (e) {
    console.warn('[boxStore] catalog save warning:', e.message);
  }
}

function userHashName(email) {
  return 'INV_' + crypto.createHash('sha256').update(String(email).toLowerCase().trim()).digest('hex').slice(0, 24);
}

export async function getUserBoxState(email) {
  const key = String(email || '').toLowerCase().trim();
  const today = todayKey();
  const normalizeState = (st) => {
    const base = {
      inventory: Array.isArray(st?.inventory) ? st.inventory : [],
      history: Array.isArray(st?.history) ? st.history : [],
      ageVerified: Boolean(st?.ageVerified),
      warned: Boolean(st?.warned),
      dailyLimit: Number(st?.dailyLimit) > 0 ? Number(st.dailyLimit) : 250,
      dailySpent: st?.dailyDate === today ? (Number(st?.dailySpent) || 0) : 0,
      dailyDate: today,
      claimedSessions: Array.isArray(st?.claimedSessions) ? st.claimedSessions : [],
    };
    base.claimedSessions.forEach((s) => mem.claimedSessions.add(s));
    return base;
  };

  if (mem.users.has(key)) {
    const st = normalizeState(mem.users.get(key));
    mem.users.set(key, st);
    return st;
  }

  const dev = loadDevFile();
  if (dev?.users?.[key]) {
    const st = normalizeState(dev.users[key]);
    mem.users.set(key, st);
    return st;
  }

  if (stripe) {
    try {
      const hName = userHashName(key);
      const list = await stripe.customers.list({ email: 'boxinv@yonix.store', limit: 100 });
      const cust = list.data.find((c) => c.description === 'YONIX_BOX_INVENTORY' && c.name === hName);
      if (cust) {
        const raw = unpackChunks(cust.metadata, 'u_', 45);
        if (raw) {
          const st = normalizeState(JSON.parse(raw));
          mem.users.set(key, st);
          return st;
        }
      }
    } catch (e) {
      console.warn('[boxStore] user state load warning:', e.message);
    }
  }

  const fresh = normalizeState({});
  mem.users.set(key, fresh);
  return fresh;
}

export async function saveUserBoxState(email, state) {
  const key = String(email || '').toLowerCase().trim();
  const compact = {
    ...state,
    inventory: (state.inventory || []).slice(0, 80),
    history: (state.history || []).slice(0, 40),
    claimedSessions: (state.claimedSessions || []).slice(0, 30),
  };
  mem.users.set(key, compact);
  saveDevFile();
  if (!stripe) return compact;

  try {
    const hName = userHashName(key);
    let json = JSON.stringify(compact);
    while (json.length > 45 * 490 && compact.history.length > 5) {
      compact.history.pop();
      json = JSON.stringify(compact);
    }
    const meta = {
      ...packChunks(json, 'u_', 45),
      ownerEmail: key.slice(0, 200),
      updatedAt: new Date().toISOString(),
    };
    const list = await stripe.customers.list({ email: 'boxinv@yonix.store', limit: 100 });
    const existing = list.data.find((c) => c.description === 'YONIX_BOX_INVENTORY' && c.name === hName);
    if (existing) {
      await stripe.customers.update(existing.id, { metadata: meta });
    } else {
      await stripe.customers.create({
        email: 'boxinv@yonix.store',
        name: hName,
        description: 'YONIX_BOX_INVENTORY',
        metadata: meta,
      });
    }
  } catch (e) {
    console.warn('[boxStore] user state save warning:', e.message);
  }
  return compact;
}

export async function getGlobalBoxLogs() {
  if (mem.logs) return mem.logs;

  const dev = loadDevFile();
  if (dev?.logs) {
    mem.logs = dev.logs;
    return mem.logs;
  }

  if (stripe) {
    try {
      const list = await stripe.customers.list({ email: 'box-logs@yonix.store', limit: 10 });
      const cust = list.data.find((c) => c.description === 'YONIX_BOX_LOGS');
      if (cust) {
        const raw = unpackChunks(cust.metadata, 'l_', 45);
        if (raw) {
          mem.logs = JSON.parse(raw);
          return mem.logs;
        }
      }
    } catch (e) {
      console.warn('[boxStore] logs load warning:', e.message);
    }
  }

  mem.logs = {
    openings: [],
    stats: { totalOpens: 0, totalRevenue: 0, totalRewardValue: 0 },
  };
  return mem.logs;
}

export async function recordGlobalBoxOpenings(entries, revenueAdded) {
  const logs = await getGlobalBoxLogs();
  const nextOpenings = [...entries, ...(logs.openings || [])].slice(0, 60);
  const valSum = entries.reduce((s, e) => s + (Number(e.rewardValue) || 0), 0);
  const next = {
    openings: nextOpenings,
    stats: {
      totalOpens: (logs.stats?.totalOpens || 0) + entries.length,
      totalRevenue: parseFloat(((logs.stats?.totalRevenue || 0) + Number(revenueAdded || 0)).toFixed(2)),
      totalRewardValue: parseFloat(((logs.stats?.totalRewardValue || 0) + valSum).toFixed(2)),
    },
  };
  mem.logs = next;
  saveDevFile();

  if (stripe) {
    try {
      let json = JSON.stringify(next);
      while (json.length > 45 * 490 && next.openings.length > 10) {
        next.openings.pop();
        json = JSON.stringify(next);
      }
      const meta = { ...packChunks(json, 'l_', 45), updatedAt: new Date().toISOString() };
      const list = await stripe.customers.list({ email: 'box-logs@yonix.store', limit: 10 });
      const existing = list.data.find((c) => c.description === 'YONIX_BOX_LOGS');
      if (existing) {
        await stripe.customers.update(existing.id, { metadata: meta });
      } else {
        await stripe.customers.create({
          email: 'box-logs@yonix.store',
          name: 'YONIX Box Logs',
          description: 'YONIX_BOX_LOGS',
          metadata: meta,
        });
      }
    } catch (e) {
      console.warn('[boxStore] logs save warning:', e.message);
    }
  }
  return next;
}

export function normalizeBoxRewards(rewards) {
  const activePool = (rewards || []).filter((r) => r.active !== false && (r.stock === -1 || Number(r.stock) > 0));
  const totalProb = activePool.reduce((s, r) => s + Math.max(0.01, Number(r.prob) || 0), 0);
  return (rewards || []).map((r) => {
    const inPool = r.active !== false && (r.stock === -1 || Number(r.stock) > 0);
    const exactProb = inPool && totalProb > 0 ? (Math.max(0.01, Number(r.prob) || 0) / totalProb) * 100 : 0;
    return {
      ...r,
      exactProb: parseFloat(exactProb.toFixed(2)),
      available: inPool,
    };
  });
}

// Secure server-side CSPRNG draw using crypto.randomInt
export function drawRewardFromBox(box) {
  const activePool = (box.rewards || []).filter((r) => r.active !== false && (r.stock === -1 || Number(r.stock) > 0));
  if (!activePool.length) return null;

  const weights = activePool.map((r) => Math.max(1, Math.round((Number(r.prob) || 0.01) * 100)));
  const totalWeight = weights.reduce((a, b) => a + b, 0);
  const roll = crypto.randomInt(0, totalWeight);

  let acc = 0;
  let chosen = activePool[activePool.length - 1];
  for (let i = 0; i < activePool.length; i++) {
    acc += weights[i];
    if (roll < acc) {
      chosen = activePool[i];
      break;
    }
  }

  // Decrement stock cleanly if finite
  if (chosen.stock !== -1 && Number(chosen.stock) > 0) {
    chosen.stock = Math.max(0, Number(chosen.stock) - 1);
  }
  return chosen;
}

// Build a 46-slot horizontal roulette strip with the server winner locked at slot WIN_INDEX (36)
export const WIN_INDEX = 36;
export function buildReelStrip(box, winner) {
  const pool = (box.rewards || []).filter((r) => r.active !== false);
  const list = pool.length ? pool : [winner];
  const weights = list.map((r) => Math.max(5, Math.round((Number(r.prob) || 1) * 10)));
  const total = weights.reduce((a, b) => a + b, 0);

  const pickFiller = () => {
    const r = crypto.randomInt(0, total);
    let acc = 0;
    for (let i = 0; i < list.length; i++) {
      acc += weights[i];
      if (r < acc) return list[i];
    }
    return list[0];
  };

  const strip = [];
  for (let i = 0; i < 46; i++) {
    const item = i === WIN_INDEX ? winner : pickFiller();
    strip.push({
      id: item.id,
      name: item.name,
      image: item.image,
      value: Number(item.value) || 0,
      rarity: item.rarity || 'common',
    });
  }
  return strip;
}

export function isSessionClaimed(sessionId) {
  return mem.claimedSessions.has(String(sessionId || ''));
}

export function markSessionClaimed(sessionId) {
  if (sessionId) {
    mem.claimedSessions.add(String(sessionId));
    saveDevFile();
  }
}

export async function getUserStripeCustomer(email) {
  if (!stripe || !email) return null;
  try {
    const acct = await findUserAccount(email);
    return acct?.customer || null;
  } catch (_) {
    return null;
  }
}
