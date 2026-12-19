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
    price: 4.90,
    image: '/logos/boxes/box-limited.png',
    featured: true,
    featuredTag: 'ÉDITION LIMITÉE MIAOUSS',
    tagline: 'Édition spéciale limitée · Produits officiels Yonix.',
    active: true,
    rewards: [
      { id: 'lim-1',  name: 'Crédits Yonix 0,80 €',             image: '/logos/miaouss/miaouss-coins.png', value: 0.80, sellPrice: 0.50, rarity: 'common',    prob: 52.00, stock: -1, active: true, type: 'credit', keys: [] },
      { id: 'lim-2',  name: 'Code Promo -5% Yonix',           image: '/logos/boxes/rewards/promo.svg',   value: 1.50, sellPrice: 0.90, rarity: 'common',    prob: 23.00, stock: -1, active: true, type: 'promo',  keys: [] },
      { id: 'lim-3',  name: 'Crédits Yonix 2,50 €',             image: '/logos/miaouss/miaouss-coins.png', value: 2.50, sellPrice: 1.50, rarity: 'uncommon',  prob: 10.00, stock: -1, active: true, type: 'credit', keys: [] },
      { id: 'lim-4',  name: 'Fortnite · Compte Random',         image: '/logos/fortnite.png',              value: 2.50, sellPrice: 1.50, rarity: 'uncommon',  prob: 4.50,  stock: 30, active: true, type: 'key',    keys: [] },
      { id: 'lim-5',  name: 'Duolingo Super · 1 Mois',          image: '/logos/duolingo.png',              value: 2.50, sellPrice: 1.50, rarity: 'uncommon',  prob: 3.00,  stock: 30, active: true, type: 'key',    keys: [] },
      { id: 'lim-6',  name: 'Twitch Prime FA · 1 Mois',         image: '/logos/twitch-prime.png',          value: 2.50, sellPrice: 1.50, rarity: 'uncommon',  prob: 2.00,  stock: 25, active: true, type: 'key',    keys: [] },
      { id: 'lim-12', name: 'IPTV · 24 Heures',                 image: '/logos/iptv.png',                  value: 2.75, sellPrice: 1.65, rarity: 'uncommon',  prob: 2.00,  stock: 25, active: true, type: 'key',    keys: [] },
      { id: 'lim-7',  name: 'Apple Music · 1 Mois',             image: '/logos/apple-music.png',           value: 3.00, sellPrice: 1.80, rarity: 'rare',      prob: 1.50,  stock: 25, active: true, type: 'key',    keys: [] },
      { id: 'lim-8',  name: 'Fortnite · 5-10 Skins',            image: '/logos/fortnite.png',              value: 4.50, sellPrice: 2.70, rarity: 'rare',      prob: 0.90,  stock: 20, active: true, type: 'key',    keys: [] },
      { id: 'lim-9',  name: 'Deezer · 3 Mois',                  image: '/logos/deezer.png',                value: 5.00, sellPrice: 3.00, rarity: 'epic',      prob: 0.70,  stock: 15, active: true, type: 'key',    keys: [] },
      { id: 'lim-10', name: 'Tech 800 V-Bucks pour 1€',         image: '/logos/vbucks.png',                value: 5.00, sellPrice: 3.00, rarity: 'legendary', prob: 0.30,  stock: 12, active: true, type: 'key',    keys: [] },
      { id: 'lim-11', name: 'Discord Décorations Aléatoires',   image: '/logos/nitro_boost.png',           value: 6.75, sellPrice: 4.00, rarity: 'mythic',    prob: 0.10,  stock: 10, active: true, type: 'key',    keys: [] },
    ],
  },
  {
    id: 'box-starter',
    name: 'Miaouss Spark Crate',
    category: 'starter',
    price: 7.90,
    image: '/logos/boxes/box-starter.png',
    featured: false,
    tagline: 'Coffre d’entrée cristal · Abonnements Yonix.',
    active: true,
    rewards: [
      { id: 'st-1',  name: 'Crédits Yonix 1,20 €',              image: '/logos/miaouss/miaouss-coins.png', value: 1.20,  sellPrice: 0.75,  rarity: 'common',    prob: 55.00, stock: -1, active: true, type: 'credit', keys: [] },
      { id: 'st-2',  name: 'Code Promo -5% Yonix',            image: '/logos/boxes/rewards/promo.svg',   value: 2.00,  sellPrice: 1.20,  rarity: 'common',    prob: 22.00, stock: -1, active: true, type: 'promo',  keys: [] },
      { id: 'st-3',  name: 'Apple Music · 1 Mois',              image: '/logos/apple-music.png',           value: 3.00,  sellPrice: 1.80,  rarity: 'uncommon',  prob: 9.00,  stock: 30, active: true, type: 'key',    keys: [] },
      { id: 'st-4',  name: 'Fortnite · 5-10 Skins',             image: '/logos/fortnite.png',              value: 4.50,  sellPrice: 2.70,  rarity: 'uncommon',  prob: 6.00,  stock: 25, active: true, type: 'key',    keys: [] },
      { id: 'st-5',  name: 'Apple TV+ · 1 Mois',                image: '/logos/apple-tv.png',              value: 5.00,  sellPrice: 3.00,  rarity: 'uncommon',  prob: 4.00,  stock: 25, active: true, type: 'key',    keys: [] },
      { id: 'st-6',  name: 'Discord Décorations Aléatoires',    image: '/logos/nitro_boost.png',           value: 6.75,  sellPrice: 4.00,  rarity: 'rare',      prob: 1.80,  stock: 20, active: true, type: 'key',    keys: [] },
      { id: 'st-7',  name: 'Fortnite · 50-300 Skins',           image: '/logos/fortnite.png',              value: 8.50,  sellPrice: 5.10,  rarity: 'rare',      prob: 1.20,  stock: 15, active: true, type: 'key',    keys: [] },
      { id: 'st-8',  name: 'Canva Pro · 1 An',                  image: '/logos/canva.png',                 value: 15.00, sellPrice: 9.00,  rarity: 'epic',      prob: 0.65,  stock: 15, active: true, type: 'key',    keys: [] },
      { id: 'st-9',  name: 'Adobe Photoshop 2025',              image: '/logos/adobe.png',                 value: 25.00, sellPrice: 15.00, rarity: 'legendary', prob: 0.25,  stock: 6,  active: true, type: 'key',    keys: [] },
      { id: 'st-10', name: 'GTA 6 — PS5',                       image: '/logos/gta6.png',                  value: 30.00, sellPrice: 18.00, rarity: 'mythic',    prob: 0.10,  stock: 4,  active: true, type: 'key',    keys: [] },
    ],
  },
  {
    id: 'box-premium',
    name: 'Miaouss Crystal Chest',
    category: 'premium',
    price: 12.90,
    image: '/logos/boxes/box-premium.png',
    featured: false,
    tagline: 'Sélection streaming, musique & IA Yonix.',
    active: true,
    rewards: [
      { id: 'pr-1',  name: 'Crédits Yonix 2,00 €',              image: '/logos/miaouss/miaouss-coins.png', value: 2.00,  sellPrice: 1.20,  rarity: 'common',    prob: 53.00, stock: -1, active: true, type: 'credit', keys: [] },
      { id: 'pr-2',  name: 'Code Promo -10% Yonix',           image: '/logos/boxes/rewards/promo.svg',   value: 3.50,  sellPrice: 2.10,  rarity: 'common',    prob: 22.00, stock: -1, active: true, type: 'promo',  keys: [] },
      { id: 'pr-3',  name: 'Deezer · 3 Mois',                   image: '/logos/deezer.png',                value: 5.00,  sellPrice: 3.00,  rarity: 'uncommon',  prob: 10.00, stock: 30, active: true, type: 'key',    keys: [] },
      { id: 'pr-4',  name: 'Apple TV+ · 1 Mois',                image: '/logos/apple-tv.png',              value: 5.00,  sellPrice: 3.00,  rarity: 'uncommon',  prob: 6.50,  stock: 25, active: true, type: 'key',    keys: [] },
      { id: 'pr-5',  name: 'Fortnite · 50-300 Skins',           image: '/logos/fortnite.png',              value: 8.50,  sellPrice: 5.10,  rarity: 'uncommon',  prob: 4.50,  stock: 20, active: true, type: 'key',    keys: [] },
      { id: 'pr-6',  name: 'ChatGPT FA Illimité · 1 Jour',      image: '/logos/chatgpt.png',               value: 11.28, sellPrice: 6.80,  rarity: 'rare',      prob: 2.00,  stock: 20, active: true, type: 'key',    keys: [] },
      { id: 'pr-7',  name: 'Disney+ Premium · 1 An',            image: '/logos/disneyplus.png',            value: 15.00, sellPrice: 9.00,  rarity: 'rare',      prob: 0.50,  stock: 15, active: true, type: 'key',    keys: [] },
      { id: 'pr-11', name: "Domino's Pizza — Tech",             image: '/logos/dominos.png',               value: 15.00, sellPrice: 9.00,  rarity: 'rare',      prob: 0.50,  stock: 12, active: true, type: 'key',    keys: [] },
      { id: 'pr-8',  name: 'Prime Video FA · 6 Mois',           image: '/logos/prime-video.png',           value: 20.00, sellPrice: 12.00, rarity: 'epic',      prob: 0.65,  stock: 10, active: true, type: 'key',    keys: [] },
      { id: 'pr-9',  name: 'Duolingo Super · 12 Mois',          image: '/logos/duolingo.png',              value: 25.00, sellPrice: 15.00, rarity: 'legendary', prob: 0.25,  stock: 6,  active: true, type: 'key',    keys: [] },
      { id: 'pr-10', name: 'Spotify Premium 1 An',              image: '/logos/spotify.png',               value: 35.00, sellPrice: 21.00, rarity: 'mythic',    prob: 0.10,  stock: 4,  active: true, type: 'key',    keys: [] },
    ],
  },
  {
    id: 'box-rare',
    name: 'Coffre Saphir Miaouss',
    category: 'rare',
    price: 19.90,
    image: '/logos/boxes/box-rare.png',
    featured: false,
    tagline: 'Coffre bleu avec Tech, streaming & IA.',
    active: true,
    rewards: [
      { id: 'ra-1',  name: 'Crédits Yonix 3,00 €',              image: '/logos/miaouss/miaouss-coins.png', value: 3.00,   sellPrice: 1.80,  rarity: 'common',    prob: 54.00, stock: -1, active: true, type: 'credit', keys: [] },
      { id: 'ra-2',  name: 'Discord Décorations Aléatoires',    image: '/logos/nitro_boost.png',           value: 6.75,   sellPrice: 4.00,  rarity: 'common',    prob: 18.00, stock: 30, active: true, type: 'key',    keys: [] },
      { id: 'ra-3',  name: 'Fortnite · 50-300 Skins',           image: '/logos/fortnite.png',              value: 8.50,   sellPrice: 5.10,  rarity: 'uncommon',  prob: 12.00, stock: 25, active: true, type: 'key',    keys: [] },
      { id: 'ra-4',  name: 'Basic-Fit Ultimate · 2 Mois',       image: '/logos/basicfit.png',              value: 15.00,  sellPrice: 9.00,  rarity: 'uncommon',  prob: 4.00,  stock: 25, active: true, type: 'key',    keys: [] },
      { id: 'ra-11', name: 'IPTV · 3 Mois',                     image: '/logos/iptv.png',                  value: 15.00,  sellPrice: 9.00,  rarity: 'uncommon',  prob: 4.00,  stock: 20, active: true, type: 'key',    keys: [] },
      { id: 'ra-5',  name: 'Prime Video FA · 6 Mois',           image: '/logos/prime-video.png',           value: 20.00,  sellPrice: 12.00, rarity: 'uncommon',  prob: 4.50,  stock: 18, active: true, type: 'key',    keys: [] },
      { id: 'ra-6',  name: 'ChatGPT Go · 12 Mois (Lien)',       image: '/logos/chatgpt.png',               value: 25.00,  sellPrice: 15.00, rarity: 'rare',      prob: 1.80,  stock: 12, active: true, type: 'key',    keys: [] },
      { id: 'ra-7',  name: 'Apple TV+ · 12 Mois',               image: '/logos/apple-tv.png',              value: 30.00,  sellPrice: 18.00, rarity: 'rare',      prob: 0.80,  stock: 10, active: true, type: 'key',    keys: [] },
      { id: 'ra-8',  name: 'Tech Deezer FA 2 Mois',             image: '/logos/deezer.png',                value: 35.00,  sellPrice: 21.00, rarity: 'epic',      prob: 0.55,  stock: 6,  active: true, type: 'key',    keys: [] },
      { id: 'ra-9',  name: 'SNCF -90% · 1 An',                  image: '/logos/sncf.png',                  value: 40.00,  sellPrice: 24.00, rarity: 'legendary', prob: 0.25,  stock: 4,  active: true, type: 'key',    keys: [] },
      { id: 'ra-10', name: 'Basic-Fit Ultimate · 1 An',         image: '/logos/basicfit.png',              value: 100.00, sellPrice: 60.00, rarity: 'mythic',    prob: 0.10,  stock: 2,  active: true, type: 'key',    keys: [] },
    ],
  },
  {
    id: 'box-legendary',
    name: 'Forge Dorée Miaouss',
    category: 'legendary',
    price: 26.90,
    image: '/logos/boxes/box-legendary.png',
    featured: false,
    tagline: 'Abonnements annuels, Tech Prime & Booking.',
    active: true,
    rewards: [
      { id: 'lg-1',  name: 'Crédits Yonix 4,50 €',              image: '/logos/miaouss/miaouss-coins.png', value: 4.50,   sellPrice: 2.70,  rarity: 'common',    prob: 53.00, stock: -1, active: true, type: 'credit', keys: [] },
      { id: 'lg-2',  name: 'Canva Pro · 1 An',                  image: '/logos/canva.png',                 value: 15.00,  sellPrice: 9.00,  rarity: 'common',    prob: 10.00, stock: 25, active: true, type: 'key',    keys: [] },
      { id: 'lg-11', name: "Domino's Pizza — Tech",             image: '/logos/dominos.png',               value: 15.00,  sellPrice: 9.00,  rarity: 'common',    prob: 10.00, stock: 20, active: true, type: 'key',    keys: [] },
      { id: 'lg-3',  name: 'Prime Video FA · 6 Mois',           image: '/logos/prime-video.png',           value: 20.00,  sellPrice: 12.00, rarity: 'uncommon',  prob: 13.00, stock: 20, active: true, type: 'key',    keys: [] },
      { id: 'lg-4',  name: 'Tech Apple Music',                  image: '/logos/apple-music.png',           value: 25.00,  sellPrice: 15.00, rarity: 'uncommon',  prob: 6.00,  stock: 15, active: true, type: 'key',    keys: [] },
      { id: 'lg-5',  name: 'ChatGPT Go · 12 Mois (Lien)',       image: '/logos/chatgpt.png',               value: 25.00,  sellPrice: 15.00, rarity: 'uncommon',  prob: 4.00,  stock: 12, active: true, type: 'key',    keys: [] },
      { id: 'lg-6',  name: 'Duolingo Super · 12 Mois',          image: '/logos/duolingo.png',              value: 25.00,  sellPrice: 15.00, rarity: 'rare',      prob: 2.00,  stock: 10, active: true, type: 'key',    keys: [] },
      { id: 'lg-7',  name: 'Apple TV+ · 12 Mois',               image: '/logos/apple-tv.png',              value: 30.00,  sellPrice: 18.00, rarity: 'rare',      prob: 1.00,  stock: 8,  active: true, type: 'key',    keys: [] },
      { id: 'lg-8',  name: 'Tech Free Amazon Prime',            image: '/logos/prime-video.png',           value: 40.00,  sellPrice: 24.00, rarity: 'epic',      prob: 0.65,  stock: 6,  active: true, type: 'key',    keys: [] },
      { id: 'lg-9',  name: 'Tech Booking',                      image: '/logos/booking.png',               value: 45.00,  sellPrice: 27.00, rarity: 'legendary', prob: 0.25,  stock: 4,  active: true, type: 'key',    keys: [] },
      { id: 'lg-10', name: 'Basic-Fit Ultimate · 1 An',         image: '/logos/basicfit.png',              value: 100.00, sellPrice: 60.00, rarity: 'mythic',    prob: 0.10,  stock: 2,  active: true, type: 'key',    keys: [] },
    ],
  },
  {
    id: 'box-exclusive',
    name: 'Vortex Miaouss VIP',
    category: 'exclusive',
    price: 32.90,
    image: '/logos/boxes/box-exclusive.png',
    featured: false,
    tagline: 'Coffre VIP · Tech Booking, SNCF -90% & Basic-Fit.',
    active: true,
    rewards: [
      { id: 'ex-1',  name: 'Crédits Yonix 8,00 €',              image: '/logos/miaouss/miaouss-coins.png', value: 8.00,   sellPrice: 4.80,   rarity: 'common',    prob: 53.00, stock: -1, active: true, type: 'credit', keys: [] },
      { id: 'ex-2',  name: 'Netflix Premium 4K · 1 An',         image: '/logos/netflix.png',               value: 15.00,  sellPrice: 9.00,   rarity: 'common',    prob: 20.00, stock: 25, active: true, type: 'key',    keys: [] },
      { id: 'ex-3',  name: 'Tech Apple Music',                  image: '/logos/apple-music.png',           value: 25.00,  sellPrice: 15.00,  rarity: 'uncommon',  prob: 12.00, stock: 20, active: true, type: 'key',    keys: [] },
      { id: 'ex-4',  name: 'Apple TV+ · 12 Mois',               image: '/logos/apple-tv.png',              value: 30.00,  sellPrice: 18.00,  rarity: 'uncommon',  prob: 7.00,  stock: 15, active: true, type: 'key',    keys: [] },
      { id: 'ex-5',  name: 'Tech Deezer FA 2 Mois',             image: '/logos/deezer.png',                value: 35.00,  sellPrice: 21.00,  rarity: 'uncommon',  prob: 4.00,  stock: 12, active: true, type: 'key',    keys: [] },
      { id: 'ex-6',  name: 'SNCF -90% · 1 An',                  image: '/logos/sncf.png',                  value: 40.00,  sellPrice: 24.00,  rarity: 'rare',      prob: 2.00,  stock: 10, active: true, type: 'key',    keys: [] },
      { id: 'ex-7',  name: 'Tech Free Amazon Prime',            image: '/logos/prime-video.png',           value: 40.00,  sellPrice: 24.00,  rarity: 'rare',      prob: 1.00,  stock: 8,  active: true, type: 'key',    keys: [] },
      { id: 'ex-8',  name: 'Tech Booking',                      image: '/logos/booking.png',               value: 45.00,  sellPrice: 27.00,  rarity: 'epic',      prob: 0.35,  stock: 6,  active: true, type: 'key',    keys: [] },
      { id: 'ex-11', name: 'Tech Free IPTV Lifetime',           image: '/logos/iptv.png',                  value: 45.00,  sellPrice: 27.00,  rarity: 'epic',      prob: 0.30,  stock: 5,  active: true, type: 'key',    keys: [] },
      { id: 'ex-9',  name: 'Basic-Fit Ultimate · 1 An',         image: '/logos/basicfit.png',              value: 100.00, sellPrice: 60.00,  rarity: 'legendary', prob: 0.25,  stock: 3,  active: true, type: 'key',    keys: [] },
      { id: 'ex-10', name: 'Basic-Fit Ultimate · Tech 2 Mois',  image: '/logos/basicfit.png',              value: 200.00, sellPrice: 120.00, rarity: 'mythic',    prob: 0.10,  stock: 1,  active: true, type: 'key',    keys: [] },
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
      const cust = list.data.find((c) => c.description === 'YONIX_BOXES_CATALOG_V3');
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
    const existing = list.data.find((c) => c.description === 'YONIX_BOXES_CATALOG_V3');
    if (existing) {
      await stripe.customers.update(existing.id, { metadata: meta });
    } else {
      await stripe.customers.create({
        email: 'boxes-catalog@yonix.store',
        name: 'YONIX Boxes Catalog V3',
        description: 'YONIX_BOXES_CATALOG_V3',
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
