// lib/minigameEngine.js — Serveur Mini-Jeux équitable (CSPRNG crypto.randomInt) : Mines, Blackjack, Towers, Plinko + Jetons
import crypto from 'crypto';
import fs from 'fs';
import path from 'path';
import os from 'os';
import { stripe } from './boxStore.js';
import { getParisDayKey } from './streakStore.js';

export const TOKEN_RATE_PER_EUR = 100; // 1,00 € = 100 Jetons
export const MIN_BET_TOKENS = 10;      // 0,10 €
export const MAX_BET_TOKENS = 50000;   // 500,00 €
export const MIN_CONVERT_TOKENS = 100; // 1,00 €
export const MIN_WITHDRAW_TOKENS = 500; // 5,00 €

export const TOKEN_PACKS = [
  { id: 'pack_5',  label: '500 Jetons',   priceEur: 5,  tokens: 500,  bonus: '' },
  { id: 'pack_10', label: '1 000 Jetons', priceEur: 10, tokens: 1000, bonus: 'Populaire' },
  { id: 'pack_25', label: '2 500 Jetons', priceEur: 25, tokens: 2500, bonus: '' },
  { id: 'pack_50', label: '5 000 Jetons', priceEur: 50, tokens: 5000, bonus: 'VIP' },
];

export const MINI_GAMES_META = [
  {
    id: 'mines',
    name: 'Mines',
    tagline: 'Évite les bombes cachées et encaisse à tout moment.',
    theme: 'violet-orange',
    rtp: '97.0 %',
    image: '/logos/minijeux/mines.webp',
    available: true,
  },
  {
    id: 'blackjack',
    name: 'Blackjack',
    tagline: 'Approche 21 sans dépasser face au croupier Miaouss.',
    theme: 'emerald',
    rtp: '99.4 %',
    image: '/logos/minijeux/blackjack.webp',
    available: true,
  },
  {
    id: 'towers',
    name: 'Towers',
    tagline: 'Gravis les 8 étages sans tomber sur les pièges.',
    theme: 'violet-pink',
    rtp: '97.0 %',
    image: '/logos/minijeux/towers.webp',
    available: true,
  },
  {
    id: 'plinko',
    name: 'Plinko',
    tagline: 'Lâche la bille bleue à travers les plots et vise les bords.',
    theme: 'blue-cyan',
    rtp: '99.0 %',
    image: '/logos/minijeux/plinko.webp',
    available: true,
  },
];

// Calibrated Plinko symmetric tables (~99.0% exact binomial RTP)
export const PLINKO_TABLES = {
  8: {
    low:    [5.6, 2.1, 1.1, 1.0, 0.50, 1.0, 1.1, 2.1, 5.6],
    medium: [13,  3.0, 1.3, 0.70, 0.40, 0.70, 1.3, 3.0, 13],
    high:   [29,  4.0, 1.5, 0.30, 0.20, 0.30, 1.5, 4.0, 29],
  },
  12: {
    low:    [10,  3.0, 1.6, 1.4, 1.1,  1.0, 0.50, 1.0, 1.1,  1.4, 1.6, 3.0, 10],
    medium: [33,  11,  4.0, 2.0, 1.1,  0.60, 0.30, 0.60, 1.1, 2.0, 4.0, 11,  33],
    high:   [170, 24,  8.1, 2.0, 0.70, 0.20, 0.20, 0.20, 0.70, 2.0, 8.1, 24, 170],
  },
  16: {
    low:    [16,  9,   2.0, 1.4, 1.4, 1.2, 1.1, 1.0, 0.50, 1.0, 1.1, 1.2, 1.4, 1.4, 2.0, 9,  16],
    medium: [110, 41,  10,  5.0, 3.0, 1.5, 1.0, 0.50, 0.30, 0.50, 1.0, 1.5, 3.0, 5.0, 10,  41, 110],
    high:   [990, 130, 26,  9.0, 4.0, 2.0, 0.20, 0.20, 0.20, 0.20, 0.20, 2.0, 4.0, 9.0, 26,  130, 990],
  },
};

export const TOWERS_MODES = {
  easy:   { label: 'Facile',    cols: 4, bombs: 1, rows: 8, stepFactor: 4 / 3 },
  medium: { label: 'Moyen',     cols: 3, bombs: 1, rows: 8, stepFactor: 3 / 2 },
  hard:   { label: 'Difficile', cols: 3, bombs: 2, rows: 8, stepFactor: 3 },
};

const mem = globalThis.__yonixMiniStore || (globalThis.__yonixMiniStore = {
  users: new Map(),
  logs: null,
  locks: new Map(),
  claimedSessions: new Set(),
});

const DEV_FILE = path.join(os.tmpdir(), 'yonix_minigames_state_v1.json');

function loadDev() {
  if (stripe) return null;
  try {
    if (fs.existsSync(DEV_FILE)) return JSON.parse(fs.readFileSync(DEV_FILE, 'utf8'));
  } catch (_) {}
  return null;
}

function saveDev() {
  if (stripe) return;
  try {
    fs.writeFileSync(DEV_FILE, JSON.stringify({
      users: Object.fromEntries(mem.users),
      logs: mem.logs,
      claimedSessions: Array.from(mem.claimedSessions),
    }), 'utf8');
  } catch (_) {}
}

export async function withMiniLock(email, fn) {
  const key = String(email || '').toLowerCase().trim() || 'anon';
  const prev = mem.locks.get(key) || Promise.resolve();
  let release;
  const next = new Promise((resolve) => { release = resolve; });
  mem.locks.set(key, next);
  await prev;
  try {
    return await fn();
  } finally {
    release();
    if (mem.locks.get(key) === next) mem.locks.delete(key);
  }
}

function packChunks(jsonStr, prefix = 'm_', maxChunks = 45) {
  const out = {};
  for (let i = 0; i < maxChunks; i++) {
    out[`${prefix}${i}`] = jsonStr.slice(i * 490, (i + 1) * 490) || '';
  }
  return out;
}

function unpackChunks(meta, prefix = 'm_', maxChunks = 45) {
  if (!meta) return '';
  let buf = '';
  for (let i = 0; i < maxChunks; i++) {
    if (meta[`${prefix}${i}`]) buf += meta[`${prefix}${i}`];
  }
  return buf;
}

function userHashName(email) {
  return 'MG_' + crypto.createHash('sha256').update(String(email).toLowerCase().trim()).digest('hex').slice(0, 24);
}

function normalizeUserState(st) {
  const today = getParisDayKey();
  const base = {
    tokensBalance: Math.max(0, Math.floor(Number(st?.tokensBalance) || 0)),
    ageVerified: Boolean(st?.ageVerified),
    dailyDepositLimitEur: Number(st?.dailyDepositLimitEur) >= 10 ? Math.min(2000, Number(st.dailyDepositLimitEur)) : 250,
    dailyDepositedEur: st?.dailyDate === today ? (Number(st?.dailyDepositedEur) || 0) : 0,
    dailyDate: today,
    activeMines: st?.activeMines || null,
    activeBlackjack: st?.activeBlackjack || null,
    activeTowers: st?.activeTowers || null,
    history: Array.isArray(st?.history) ? st.history : [],
    withdrawTickets: Array.isArray(st?.withdrawTickets) ? st.withdrawTickets : [],
    claimedSessions: Array.isArray(st?.claimedSessions) ? st.claimedSessions : [],
  };
  base.claimedSessions.forEach((s) => mem.claimedSessions.add(s));
  return base;
}

export async function getMiniUserState(email) {
  const key = String(email || '').toLowerCase().trim();
  if (mem.users.has(key)) {
    const st = normalizeUserState(mem.users.get(key));
    mem.users.set(key, st);
    return st;
  }
  const dev = loadDev();
  if (dev?.users?.[key]) {
    const st = normalizeUserState(dev.users[key]);
    mem.users.set(key, st);
    return st;
  }
  if (stripe) {
    try {
      const hName = userHashName(key);
      const list = await stripe.customers.list({ email: 'minigames@yonix.store', limit: 100 });
      const cust = list.data.find((c) => c.description === 'YONIX_MINIGAMES_STATE_V1' && c.name === hName);
      if (cust) {
        const raw = unpackChunks(cust.metadata, 'm_', 45);
        if (raw) {
          const st = normalizeUserState(JSON.parse(raw));
          mem.users.set(key, st);
          return st;
        }
      }
    } catch (err) {
      console.warn('[minigames] state load warning:', err.message);
    }
  }
  const fresh = normalizeUserState({});
  mem.users.set(key, fresh);
  return fresh;
}

export async function saveMiniUserState(email, state) {
  const key = String(email || '').toLowerCase().trim();
  const compact = {
    ...state,
    history: (state.history || []).slice(0, 40),
    withdrawTickets: (state.withdrawTickets || []).slice(0, 25),
    claimedSessions: (state.claimedSessions || []).slice(0, 25),
  };
  mem.users.set(key, compact);
  saveDev();
  if (!stripe) return compact;

  try {
    const hName = userHashName(key);
    let json = JSON.stringify(compact);
    while (json.length > 45 * 490 && compact.history.length > 5) {
      compact.history.pop();
      json = JSON.stringify(compact);
    }
    const meta = { ...packChunks(json, 'm_', 45), ownerEmail: key.slice(0, 200), updatedAt: new Date().toISOString() };
    const list = await stripe.customers.list({ email: 'minigames@yonix.store', limit: 100 });
    const cust = list.data.find((c) => c.description === 'YONIX_MINIGAMES_STATE_V1' && c.name === hName);
    if (cust) {
      await stripe.customers.update(cust.id, { metadata: meta });
    } else {
      await stripe.customers.create({
        email: 'minigames@yonix.store',
        name: hName,
        description: 'YONIX_MINIGAMES_STATE_V1',
        metadata: meta,
      });
    }
  } catch (err) {
    console.warn('[minigames] state save warning:', err.message);
  }
  return compact;
}

export async function getMiniGlobalLogs() {
  if (mem.logs) return mem.logs;
  const dev = loadDev();
  if (dev?.logs) { mem.logs = dev.logs; return mem.logs; }
  if (stripe) {
    try {
      const list = await stripe.customers.list({ email: 'minigames-logs@yonix.store', limit: 10 });
      const cust = list.data.find((c) => c.description === 'YONIX_MINIGAMES_LOGS_V1');
      if (cust) {
        const raw = unpackChunks(cust.metadata, 'l_', 45);
        if (raw) { mem.logs = JSON.parse(raw); return mem.logs; }
      }
    } catch (_) {}
  }
  mem.logs = { feed: [], tickets: [] };
  return mem.logs;
}

export async function saveMiniGlobalLogs(logs) {
  mem.logs = {
    feed: (logs.feed || []).slice(0, 30),
    tickets: (logs.tickets || []).slice(0, 80),
  };
  saveDev();
  if (!stripe) return mem.logs;
  try {
    let json = JSON.stringify(mem.logs);
    while (json.length > 45 * 490 && mem.logs.feed.length > 5) {
      mem.logs.feed.pop();
      json = JSON.stringify(mem.logs);
    }
    const meta = { ...packChunks(json, 'l_', 45), updatedAt: new Date().toISOString() };
    const list = await stripe.customers.list({ email: 'minigames-logs@yonix.store', limit: 10 });
    const cust = list.data.find((c) => c.description === 'YONIX_MINIGAMES_LOGS_V1');
    if (cust) await stripe.customers.update(cust.id, { metadata: meta });
    else await stripe.customers.create({ email: 'minigames-logs@yonix.store', name: 'YONIX MiniGames Logs V1', description: 'YONIX_MINIGAMES_LOGS_V1', metadata: meta });
  } catch (err) {
    console.warn('[minigames] logs save warning:', err.message);
  }
  return mem.logs;
}

// ─── CRYPTO SHUFFLE & MINES ENGINE ───
function shuffleArray(arr) {
  const copy = [...arr];
  for (let i = copy.length - 1; i > 0; i--) {
    const j = crypto.randomInt(0, i + 1);
    [copy[i], copy[j]] = [copy[j], copy[i]];
  }
  return copy;
}

export function minesMultiplier(minesCount, revealedCount) {
  if (revealedCount <= 0) return 1;
  let fairMult = 1;
  for (let k = 0; k < revealedCount; k++) {
    const remCells = 25 - k;
    const remSafe = 25 - minesCount - k;
    if (remSafe <= 0) break;
    fairMult *= remCells / remSafe;
  }
  const withEdge = fairMult * 0.97;
  return Math.max(1.01, Math.floor(withEdge * 100) / 100);
}

export function createMinesGame(betTokens, minesCount) {
  const indices = shuffleArray(Array.from({ length: 25 }, (_, i) => i));
  return {
    id: 'mn_' + crypto.randomBytes(6).toString('hex'),
    betTokens,
    minesCount,
    mineIndices: indices.slice(0, minesCount),
    revealed: [],
    startedAt: new Date().toISOString(),
  };
}

export function sanitizeMinesForClient(game, exposeAll = false) {
  if (!game) return null;
  const revCount = (game.revealed || []).length;
  const curMult = revCount > 0 ? minesMultiplier(game.minesCount, revCount) : 1;
  const nextMult = (revCount + 1 <= 25 - game.minesCount) ? minesMultiplier(game.minesCount, revCount + 1) : curMult;
  return {
    id: game.id,
    betTokens: game.betTokens,
    minesCount: game.minesCount,
    revealed: game.revealed,
    currentMult: curMult,
    nextMult,
    potentialPayout: Math.floor(game.betTokens * curMult),
    ...(exposeAll ? { mineIndices: game.mineIndices } : {}),
  };
}

// ─── BLACKJACK ENGINE ───
const SUITS = ['♠', '♥', '♦', '♣'];
const RANKS = ['A', '2', '3', '4', '5', '6', '7', '8', '9', '10', 'J', 'Q', 'K'];

function buildDeck() {
  const deck = [];
  for (const s of SUITS) {
    for (const r of RANKS) {
      deck.push({ r, s });
    }
  }
  return shuffleArray(deck);
}

export function handValue(cards = []) {
  let total = 0;
  let aces = 0;
  for (const c of cards) {
    if (c.r === 'A') { aces++; total += 11; }
    else if (['K', 'Q', 'J', '10'].includes(c.r)) total += 10;
    else total += parseInt(c.r, 10) || 0;
  }
  while (total > 21 && aces > 0) {
    total -= 10;
    aces--;
  }
  return { total, isSoft: aces > 0 };
}

export function resolveBlackjackRound(game) {
  const deck = [...game.deck];
  const player = [...game.player];
  const dealer = [...game.dealer];
  const pVal = handValue(player).total;

  if (pVal <= 21) {
    while (handValue(dealer).total < 17 && deck.length) {
      dealer.push(deck.pop());
    }
  }
  const dVal = handValue(dealer).total;
  const isNaturalBj = player.length === 2 && pVal === 21 && !game.doubled;
  const dealerNaturalBj = dealer.length === 2 && dVal === 21;

  let outcome = 'lose';
  let payout = 0;

  if (pVal > 21) {
    outcome = 'bust';
    payout = 0;
  } else if (isNaturalBj && !dealerNaturalBj) {
    outcome = 'blackjack';
    payout = Math.round(game.betTokens * 2.5);
  } else if (dealerNaturalBj && !isNaturalBj) {
    outcome = 'lose';
    payout = 0;
  } else if (dVal > 21 || pVal > dVal) {
    outcome = 'win';
    payout = game.betTokens * 2;
  } else if (pVal === dVal) {
    outcome = 'push';
    payout = game.betTokens;
  } else {
    outcome = 'lose';
    payout = 0;
  }

  return { outcome, payout, player, dealer, playerTotal: pVal, dealerTotal: dVal };
}

export function createBlackjackGame(betTokens) {
  const deck = buildDeck();
  const player = [deck.pop(), deck.pop()];
  const dealer = [deck.pop(), deck.pop()];
  const game = {
    id: 'bj_' + crypto.randomBytes(6).toString('hex'),
    betTokens,
    deck,
    player,
    dealer,
    doubled: false,
    startedAt: new Date().toISOString(),
  };
  const pVal = handValue(player).total;
  const dVal = handValue(dealer).total;
  if (pVal === 21 || dVal === 21) {
    const res = resolveBlackjackRound(game);
    return { game: null, resolved: { ...res, id: game.id, betTokens } };
  }
  return { game, resolved: null };
}

export function sanitizeBlackjackForClient(game) {
  if (!game) return null;
  return {
    id: game.id,
    betTokens: game.betTokens,
    player: game.player,
    playerTotal: handValue(game.player).total,
    dealerVisible: [game.dealer[0], { r: '?', s: '?', hidden: true }],
    dealerVisibleTotal: handValue([game.dealer[0]]).total,
    canDouble: game.player.length === 2 && !game.doubled,
  };
}

// ─── TOWERS ENGINE ───
export function towersMultiplier(modeKey, clearedRows) {
  const m = TOWERS_MODES[modeKey] || TOWERS_MODES.medium;
  if (clearedRows <= 0) return 1;
  return Math.max(1.01, Math.floor(0.97 * Math.pow(m.stepFactor, clearedRows) * 100) / 100);
}

export function createTowersGame(betTokens, modeKey) {
  const cfg = TOWERS_MODES[modeKey] ? modeKey : 'medium';
  const m = TOWERS_MODES[cfg];
  const boardBombs = [];
  for (let r = 0; r < m.rows; r++) {
    const cols = shuffleArray(Array.from({ length: m.cols }, (_, c) => c));
    boardBombs.push(cols.slice(0, m.bombs));
  }
  return {
    id: 'tw_' + crypto.randomBytes(6).toString('hex'),
    mode: cfg,
    cols: m.cols,
    rows: m.rows,
    bombsPerRow: m.bombs,
    betTokens,
    boardBombs,
    picks: [], // array of chosen col per row index 0..n
    startedAt: new Date().toISOString(),
  };
}

export function sanitizeTowersForClient(game, exposeAll = false) {
  if (!game) return null;
  const level = (game.picks || []).length;
  const curMult = level > 0 ? towersMultiplier(game.mode, level) : 1;
  const nextMult = level < game.rows ? towersMultiplier(game.mode, level + 1) : curMult;
  return {
    id: game.id,
    mode: game.mode,
    cols: game.cols,
    rows: game.rows,
    bombsPerRow: game.bombsPerRow,
    betTokens: game.betTokens,
    level,
    picks: game.picks,
    currentMult: curMult,
    nextMult,
    potentialPayout: Math.floor(game.betTokens * curMult),
    revealedBombs: exposeAll ? game.boardBombs : game.boardBombs.slice(0, level),
  };
}

// ─── PLINKO ENGINE ───
export function runPlinkoDrop(betTokens, rowsCount, riskLevel) {
  const rows = [8, 12, 16].includes(Number(rowsCount)) ? Number(rowsCount) : 12;
  const risk = ['low', 'medium', 'high'].includes(String(riskLevel)) ? String(riskLevel) : 'medium';
  const table = PLINKO_TABLES[rows][risk];
  const path = [];
  let bin = 0;
  for (let i = 0; i < rows; i++) {
    const dir = crypto.randomInt(0, 2); // strictly uniform CSPRNG 0=Left, 1=Right
    path.push(dir);
    bin += dir;
  }
  const mult = table[bin];
  const payoutTokens = Math.round(betTokens * mult);
  return { rows, risk, path, bin, mult, payoutTokens };
}
