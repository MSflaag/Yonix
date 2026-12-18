// api/minigames.js — Espace Mini-Jeux équitable (CSPRNG) : Mines, Blackjack, Towers, Plinko, Jetons Stripe & Retraits
import crypto from 'crypto';
import { getAuthenticatedEmail, validateVerifiedEmail } from './auth/send-link.js';
import { getOrCreateProfileData, persistProfileData, isAuthorizedAdmin } from './account/orders.js';
import { stripe } from '../lib/boxStore.js';
import { createDiscordWithdrawTicket } from '../lib/notify.js';
import {
  TOKEN_RATE_PER_EUR,
  MIN_BET_TOKENS,
  MAX_BET_TOKENS,
  MIN_CONVERT_TOKENS,
  MIN_WITHDRAW_TOKENS,
  TOKEN_PACKS,
  MINI_GAMES_META,
  PLINKO_TABLES,
  PLINKO_WEIGHTS,
  TOWERS_MODES,
  withMiniLock,
  getMiniUserState,
  saveMiniUserState,
  getMiniGlobalLogs,
  saveMiniGlobalLogs,
  minesMultiplier,
  createMinesGame,
  sanitizeMinesForClient,
  createBlackjackGame,
  resolveBlackjackRound,
  sanitizeBlackjackForClient,
  handValue,
  towersMultiplier,
  createTowersGame,
  sanitizeTowersForClient,
  runPlinkoDrop,
} from '../lib/minigameEngine.js';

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

function maskEmail(email) {
  const parts = String(email || '').split('@');
  const name = parts[0] || 'Joueur';
  return name.length <= 2 ? name[0] + '***' : name.slice(0, 2) + '***' + name.slice(-1);
}

function parseBet(raw) {
  const n = Math.floor(Number(raw));
  if (!Number.isFinite(n) || n < MIN_BET_TOKENS || n > MAX_BET_TOKENS) return null;
  return n;
}

async function pushFeedEntry(logs, entry) {
  logs.feed = [entry, ...(logs.feed || [])].slice(0, 30);
  await saveMiniGlobalLogs(logs);
}

export default async function handler(req, res) {
  const email = getAuthenticatedEmail(req);

  if (req.method === 'GET') {
    const isAdmin = Boolean(email && isAuthorizedAdmin(email, req.headers['x-admin-key']));
    const logs = await getMiniGlobalLogs();
    let userState = null;

    if (email) {
      const [ust, prof] = await Promise.all([
        getMiniUserState(email),
        getOrCreateProfileData(email),
      ]);
      userState = {
        email,
        isAdmin,
        tokensBalance: ust.tokensBalance,
        walletBalance: Number(prof.profile?.walletBalance || 0),
        ageVerified: ust.ageVerified,
        dailyDepositLimitEur: ust.dailyDepositLimitEur,
        dailyDepositedEur: ust.dailyDepositedEur,
        activeMines: sanitizeMinesForClient(ust.activeMines, false),
        activeBlackjack: sanitizeBlackjackForClient(ust.activeBlackjack),
        activeTowers: sanitizeTowersForClient(ust.activeTowers, false),
        history: (ust.history || []).slice(0, 25),
        withdrawTickets: (ust.withdrawTickets || []).slice(0, 20),
      };
    }

    res.setHeader('Cache-Control', 'no-store, max-age=0');
    return res.status(200).json({
      ok: true,
      games: MINI_GAMES_META,
      packs: TOKEN_PACKS,
      ratePerEur: TOKEN_RATE_PER_EUR,
      limits: {
        minBet: MIN_BET_TOKENS,
        maxBet: MAX_BET_TOKENS,
        minConvert: MIN_CONVERT_TOKENS,
        minWithdraw: MIN_WITHDRAW_TOKENS,
      },
      plinkoTables: PLINKO_TABLES,
      plinkoWeights: PLINKO_WEIGHTS,
      towersModes: TOWERS_MODES,
      recentFeed: (logs.feed || []).slice(0, 15),
      userState,
      ...(isAdmin ? { adminTickets: (logs.tickets || []).slice(0, 60) } : {}),
    });
  }

  if (req.method !== 'POST') {
    return res.status(405).json({ error: 'Method not allowed' });
  }

  if (!email) {
    return res.status(401).json({ error: 'Connexion requise pour jouer ou gérer tes jetons.', requireAuth: true });
  }
  const emailCheck = validateVerifiedEmail(email);
  if (!emailCheck.valid) {
    return res.status(403).json({ error: emailCheck.error, requireAuth: true });
  }
  const authEmail = emailCheck.email;
  const body = req.body || {};
  const action = String(body.action || '').trim();

  // ── ADMIN: ADJUST USER TOKENS (+/-) ──
  if (action === 'admin_adjust_tokens') {
    if (!isAuthorizedAdmin(authEmail, body.adminKey || req.headers['x-admin-key'])) {
      return res.status(403).json({ error: 'Accès administrateur requis.' });
    }
    const targetEmail = String(body.targetEmail || '').toLowerCase().trim();
    const operation = body.operation === 'remove' || body.operation === 'subtract' ? 'remove' : 'add';
    const amountTokens = Math.floor(Number(body.amountTokens));
    const reason = String(body.reason || (operation === 'remove' ? 'Retrait Admin' : 'Crédit Admin')).trim().slice(0, 120);
    if (!targetEmail || !targetEmail.includes('@')) {
      return res.status(400).json({ error: 'Adresse email du client invalide.' });
    }
    if (!Number.isFinite(amountTokens) || amountTokens <= 0) {
      return res.status(400).json({ error: 'Montant de jetons invalide.' });
    }

    return withMiniLock(targetEmail, async () => {
      const ust = await getMiniUserState(targetEmail);
      const prev = ust.tokensBalance;
      ust.tokensBalance = operation === 'remove'
        ? Math.max(0, prev - amountTokens)
        : prev + amountTokens;
      const delta = ust.tokensBalance - prev;
      ust.history.unshift({
        id: 'adm_' + crypto.randomBytes(4).toString('hex'),
        game: `${operation === 'remove' ? 'Retrait' : 'Ajout'} Admin (${reason})`,
        betTokens: delta < 0 ? Math.abs(delta) : 0,
        payoutTokens: delta > 0 ? delta : 0,
        mult: 1,
        createdAt: new Date().toISOString(),
      });
      await saveMiniUserState(targetEmail, ust);
      return res.status(200).json({
        ok: true,
        email: targetEmail,
        operation,
        deltaTokens: delta,
        tokensBalance: ust.tokensBalance,
        message: `Jetons de ${targetEmail} : ${delta >= 0 ? '+' : ''}${delta} J -> ${ust.tokensBalance} Jetons`,
      });
    });
  }

  // ── ADMIN: RESOLVE WITHDRAWAL TICKET ──
  if (action === 'admin_resolve_ticket') {
    if (!isAuthorizedAdmin(authEmail, body.adminKey || req.headers['x-admin-key'])) {
      return res.status(403).json({ error: 'Accès administrateur requis.' });
    }
    const ticketId = String(body.ticketId || '').trim();
    const decision = body.decision === 'paid' ? 'paid' : body.decision === 'refund' ? 'refunded' : null;
    const note = String(body.note || '').trim().slice(0, 140);
    if (!ticketId || !decision) return res.status(400).json({ error: 'Paramètres invalides.' });

    const logs = await getMiniGlobalLogs();
    const ticket = (logs.tickets || []).find((t) => t.id === ticketId);
    if (!ticket) return res.status(404).json({ error: 'Ticket introuvable.' });
    if (ticket.status !== 'open') return res.status(400).json({ error: 'Ticket déjà traité.' });

    ticket.status = decision;
    ticket.note = note;
    ticket.resolvedAt = new Date().toISOString();

    await withMiniLock(ticket.email, async () => {
      const ust = await getMiniUserState(ticket.email);
      if (decision === 'refunded') {
        ust.tokensBalance += Number(ticket.amountTokens) || 0;
      }
      ust.withdrawTickets = (ust.withdrawTickets || []).map((wt) =>
        wt.id === ticketId ? { ...wt, status: decision, note, resolvedAt: ticket.resolvedAt } : wt
      );
      await saveMiniUserState(ticket.email, ust);
    });
    await saveMiniGlobalLogs(logs);
    return res.status(200).json({ ok: true, ticket, adminTickets: logs.tickets });
  }

  return withMiniLock(authEmail, async () => {
    const ust = await getMiniUserState(authEmail);
    const logs = await getMiniGlobalLogs();

    // ── RESPONSIBLE SETTINGS & 18+ CONFIRMATION ──
    if (action === 'accept_responsible') {
      if (body.ageVerified === true) ust.ageVerified = true;
      if (body.dailyDepositLimitEur !== undefined) {
        const lim = Number(body.dailyDepositLimitEur);
        if (Number.isFinite(lim) && lim >= 10 && lim <= 2000) {
          ust.dailyDepositLimitEur = Math.round(lim);
        }
      }
      await saveMiniUserState(authEmail, ust);
      return res.status(200).json({
        ok: true,
        ageVerified: ust.ageVerified,
        dailyDepositLimitEur: ust.dailyDepositLimitEur,
        dailyDepositedEur: ust.dailyDepositedEur,
      });
    }

    // ── CREATE STRIPE CHECKOUT TOP-UP FOR REAL-MONEY TOKENS ──
    if (action === 'create_topup_session') {
      if (!ust.ageVerified && body.ageConfirmed !== true) {
        return res.status(400).json({ error: 'Confirme d’abord que tu es majeur (18+).' });
      }
      if (body.ageConfirmed === true) ust.ageVerified = true;

      const pack = TOKEN_PACKS.find((p) => p.id === String(body.packId || '').trim());
      if (!pack) return res.status(400).json({ error: 'Pack de jetons invalide.' });

      if (ust.dailyDepositedEur + pack.priceEur > ust.dailyDepositLimitEur) {
        return res.status(400).json({
          error: `Limite quotidienne de dépôt atteinte (${ust.dailyDepositedEur} € / ${ust.dailyDepositLimitEur} €).`,
        });
      }

      if (!stripe) {
        ust.tokensBalance += pack.tokens;
        ust.dailyDepositedEur += pack.priceEur;
        ust.history.unshift({
          id: 'top_' + crypto.randomBytes(4).toString('hex'),
          game: 'Recharge (Démo local)',
          betTokens: 0,
          payoutTokens: pack.tokens,
          mult: 1,
          createdAt: new Date().toISOString(),
        });
        await saveMiniUserState(authEmail, ust);
        return res.status(200).json({
          ok: true,
          devCredited: true,
          tokensBalance: ust.tokensBalance,
          dailyDepositedEur: ust.dailyDepositedEur,
          pack,
        });
      }

      const siteUrl = getSiteUrl(req);
      const session = await stripe.checkout.sessions.create({
        mode: 'payment',
        payment_method_types: ['card'],
        customer_email: authEmail,
        line_items: [{
          price_data: {
            currency: 'eur',
            product_data: {
              name: `Yonix Mini-Jeux — ${pack.label}`,
              description: `${pack.tokens} Jetons (${pack.priceEur.toFixed(2)} €) · Jeux équitables 18+`,
            },
            unit_amount: Math.round(pack.priceEur * 100),
          },
          quantity: 1,
        }],
        metadata: {
          type: 'yonix_minigames_tokens',
          accountEmail: authEmail,
          packId: pack.id,
          tokensAmount: String(pack.tokens),
          priceEur: String(pack.priceEur),
        },
        success_url: `${siteUrl}/minijeux?topup_session={CHECKOUT_SESSION_ID}`,
        cancel_url: `${siteUrl}/minijeux`,
      });
      await saveMiniUserState(authEmail, ust);
      return res.status(200).json({ ok: true, url: session.url, sessionId: session.id });
    }

    // ── CLAIM PAID STRIPE TOP-UP SESSION ──
    if (action === 'claim_topup') {
      const sessionId = String(body.sessionId || '').trim();
      if (!sessionId) return res.status(400).json({ error: 'Session manquante.' });
      if ((ust.claimedSessions || []).includes(sessionId)) {
        return res.status(200).json({ ok: true, alreadyClaimed: true, tokensBalance: ust.tokensBalance });
      }
      if (!stripe) return res.status(400).json({ error: 'Stripe non configuré.' });

      const session = await stripe.checkout.sessions.retrieve(sessionId);
      if (!session || session.payment_status !== 'paid') {
        return res.status(402).json({ error: 'Paiement non confirmé.' });
      }
      const m = session.metadata || {};
      if (m.type !== 'yonix_minigames_tokens' || String(m.accountEmail || '').toLowerCase() !== authEmail) {
        return res.status(403).json({ error: 'Session invalide pour ce compte.' });
      }
      const tokensAmount = Math.max(0, parseInt(m.tokensAmount || '0', 10) || 0);
      const priceEur = Math.max(0, Number(m.priceEur || 0));

      ust.claimedSessions.unshift(sessionId);
      ust.tokensBalance += tokensAmount;
      ust.dailyDepositedEur += priceEur;
      ust.history.unshift({
        id: 'top_' + sessionId.slice(-8),
        game: 'Recharge Stripe',
        betTokens: 0,
        payoutTokens: tokensAmount,
        mult: 1,
        createdAt: new Date().toISOString(),
      });
      await saveMiniUserState(authEmail, ust);
      return res.status(200).json({
        ok: true,
        addedTokens: tokensAmount,
        tokensBalance: ust.tokensBalance,
        dailyDepositedEur: ust.dailyDepositedEur,
      });
    }

    // ── CONVERT TOKENS TO YONIX SHOP WALLET CREDITS (ANYTIME, NO CAP) ──
    if (action === 'convert_to_wallet') {
      if (ust.activeMines || ust.activeBlackjack || ust.activeTowers) {
        return res.status(400).json({ error: 'Termine ta partie en cours avant de convertir des jetons.' });
      }
      const amount = Math.floor(Number(body.amountTokens));
      if (!Number.isFinite(amount) || amount < MIN_CONVERT_TOKENS) {
        return res.status(400).json({ error: `Minimum ${MIN_CONVERT_TOKENS} Jetons (1,00 €).` });
      }
      if (amount > ust.tokensBalance) {
        return res.status(400).json({ error: 'Solde de jetons insuffisant.' });
      }
      const eurAdd = parseFloat((amount / TOKEN_RATE_PER_EUR).toFixed(2));
      const { profile, cards, stripeCust } = await getOrCreateProfileData(authEmail);
      const nextWallet = parseFloat(((Number(profile.walletBalance) || 0) + eurAdd).toFixed(2));
      await persistProfileData(authEmail, { ...profile, walletBalance: nextWallet }, cards, stripeCust);

      ust.tokensBalance -= amount;
      ust.history.unshift({
        id: 'conv_' + crypto.randomBytes(4).toString('hex'),
        game: 'Conversion Boutique',
        betTokens: amount,
        payoutTokens: 0,
        mult: 1,
        note: `+${eurAdd.toFixed(2)} € sur solde boutique`,
        createdAt: new Date().toISOString(),
      });
      await saveMiniUserState(authEmail, ust);
      return res.status(200).json({
        ok: true,
        convertedEur: eurAdd,
        tokensBalance: ust.tokensBalance,
        walletBalance: nextWallet,
      });
    }

    // ── CREATE WITHDRAWAL TICKET (ANYTIME, ATOMIC TOKEN DEDUCTION) ──
    if (action === 'request_withdraw') {
      if (ust.activeMines || ust.activeBlackjack || ust.activeTowers) {
        return res.status(400).json({ error: 'Termine ta partie en cours avant de demander un retrait.' });
      }
      const amount = Math.floor(Number(body.amountTokens));
      const method = String(body.method || '').trim().slice(0, 40);
      const destination = String(body.destination || '').trim().slice(0, 140);
      if (!Number.isFinite(amount) || amount < MIN_WITHDRAW_TOKENS) {
        return res.status(400).json({ error: `Retrait minimum : ${MIN_WITHDRAW_TOKENS} Jetons (5,00 €).` });
      }
      if (amount > ust.tokensBalance) {
        return res.status(400).json({ error: 'Solde de jetons insuffisant.' });
      }
      if (!method || destination.length < 3) {
        return res.status(400).json({ error: 'Indique une méthode et une destination valides.' });
      }

      const eurVal = parseFloat((amount / TOKEN_RATE_PER_EUR).toFixed(2));
      const ticket = {
        id: 'WD-' + crypto.randomBytes(3).toString('hex').toUpperCase(),
        email: authEmail,
        userMask: maskEmail(authEmail),
        amountTokens: amount,
        amountEur: eurVal,
        method,
        destination,
        status: 'open',
        createdAt: new Date().toISOString(),
      };

      ust.tokensBalance -= amount;
      const profData = await getOrCreateProfileData(authEmail).catch(() => ({ profile: {} }));
      const discordRes = await createDiscordWithdrawTicket({
        ticket,
        discordId: profData.profile?.discordId || '',
        discordTag: profData.profile?.discordTag || '',
      }).catch((e) => ({ ok: false, channelCreated: false, channelUrl: null, reason: e?.message || 'Erreur Discord' }));

      if (discordRes?.channelUrl) {
        ticket.discordChannelUrl = discordRes.channelUrl;
      }
      ticket.discordSent = Boolean(discordRes?.ok);

      ust.withdrawTickets.unshift(ticket);
      await saveMiniUserState(authEmail, ust);

      logs.tickets = [ticket, ...(logs.tickets || [])].slice(0, 80);
      await saveMiniGlobalLogs(logs);

      return res.status(200).json({
        ok: true,
        ticket,
        discord: discordRes,
        tokensBalance: ust.tokensBalance,
        withdrawTickets: ust.withdrawTickets,
      });
    }

    // ─── GAME 1: MINES ───
    if (action === 'mines_start') {
      if (ust.activeMines) {
        return res.status(200).json({ ok: true, resumed: true, game: sanitizeMinesForClient(ust.activeMines), tokensBalance: ust.tokensBalance });
      }
      const bet = parseBet(body.betTokens);
      const minesCount = Math.floor(Number(body.minesCount));
      if (!bet) return res.status(400).json({ error: `Mise entre ${MIN_BET_TOKENS} et ${MAX_BET_TOKENS} Jetons.` });
      if (!Number.isFinite(minesCount) || minesCount < 1 || minesCount > 24) {
        return res.status(400).json({ error: 'Nombre de mines invalide (1 à 24).' });
      }
      if (ust.tokensBalance < bet) return res.status(400).json({ error: 'Solde de jetons insuffisant.' });

      ust.tokensBalance -= bet;
      ust.activeMines = createMinesGame(bet, minesCount);
      await saveMiniUserState(authEmail, ust);
      return res.status(200).json({ ok: true, game: sanitizeMinesForClient(ust.activeMines), tokensBalance: ust.tokensBalance });
    }

    if (action === 'mines_pick') {
      const g = ust.activeMines;
      if (!g) return res.status(400).json({ error: 'Aucune partie Mines en cours.' });
      const cell = Math.floor(Number(body.cellIndex));
      if (!Number.isFinite(cell) || cell < 0 || cell > 24) return res.status(400).json({ error: 'Case invalide.' });
      if (g.revealed.includes(cell)) return res.status(400).json({ error: 'Case déjà révélée.' });

      if (g.mineIndices.includes(cell)) {
        const revealedAll = sanitizeMinesForClient({ ...g, revealed: [...g.revealed, cell] }, true);
        ust.activeMines = null;
        ust.history.unshift({
          id: g.id,
          game: `Mines (${g.minesCount})`,
          betTokens: g.betTokens,
          payoutTokens: 0,
          mult: 0,
          createdAt: new Date().toISOString(),
        });
        await saveMiniUserState(authEmail, ust);
        return res.status(200).json({
          ok: true,
          status: 'lost',
          hitMine: cell,
          game: revealedAll,
          tokensBalance: ust.tokensBalance,
          history: ust.history.slice(0, 15),
        });
      }

      g.revealed.push(cell);
      const maxSafe = 25 - g.minesCount;
      if (g.revealed.length >= maxSafe) {
        const mult = minesMultiplier(g.minesCount, g.revealed.length);
        const payout = Math.floor(g.betTokens * mult);
        const finalBoard = sanitizeMinesForClient(g, true);
        ust.tokensBalance += payout;
        ust.activeMines = null;
        ust.history.unshift({
          id: g.id,
          game: `Mines (${g.minesCount})`,
          betTokens: g.betTokens,
          payoutTokens: payout,
          mult,
          createdAt: new Date().toISOString(),
        });
        await saveMiniUserState(authEmail, ust);
        await pushFeedEntry(logs, { game: 'Mines', userMask: maskEmail(authEmail), mult, payoutTokens: payout, at: new Date().toISOString() });
        return res.status(200).json({
          ok: true,
          status: 'cashed_out',
          payoutTokens: payout,
          mult,
          game: finalBoard,
          tokensBalance: ust.tokensBalance,
          history: ust.history.slice(0, 15),
          recentFeed: logs.feed.slice(0, 15),
        });
      }

      await saveMiniUserState(authEmail, ust);
      return res.status(200).json({
        ok: true,
        status: 'playing',
        cell,
        game: sanitizeMinesForClient(g, false),
        tokensBalance: ust.tokensBalance,
      });
    }

    if (action === 'mines_cashout') {
      const g = ust.activeMines;
      if (!g) return res.status(400).json({ error: 'Aucune partie Mines en cours.' });
      if (!g.revealed.length) return res.status(400).json({ error: 'Révèle au moins 1 gemme avant d’encaisser.' });

      const mult = minesMultiplier(g.minesCount, g.revealed.length);
      const payout = Math.floor(g.betTokens * mult);
      const finalBoard = sanitizeMinesForClient(g, true);
      ust.tokensBalance += payout;
      ust.activeMines = null;
      ust.history.unshift({
        id: g.id,
        game: `Mines (${g.minesCount})`,
        betTokens: g.betTokens,
        payoutTokens: payout,
        mult,
        createdAt: new Date().toISOString(),
      });
      await saveMiniUserState(authEmail, ust);
      if (mult >= 1.5) {
        await pushFeedEntry(logs, { game: 'Mines', userMask: maskEmail(authEmail), mult, payoutTokens: payout, at: new Date().toISOString() });
      }
      return res.status(200).json({
        ok: true,
        status: 'cashed_out',
        payoutTokens: payout,
        mult,
        game: finalBoard,
        tokensBalance: ust.tokensBalance,
        history: ust.history.slice(0, 15),
        recentFeed: logs.feed.slice(0, 15),
      });
    }

    // ─── GAME 2: BLACKJACK ───
    if (action === 'bj_deal') {
      if (ust.activeBlackjack) {
        return res.status(200).json({ ok: true, status: 'playing', game: sanitizeBlackjackForClient(ust.activeBlackjack), tokensBalance: ust.tokensBalance });
      }
      const bet = parseBet(body.betTokens);
      if (!bet) return res.status(400).json({ error: `Mise entre ${MIN_BET_TOKENS} et ${MAX_BET_TOKENS} Jetons.` });
      if (ust.tokensBalance < bet) return res.status(400).json({ error: 'Solde de jetons insuffisant.' });

      ust.tokensBalance -= bet;
      const { game, resolved } = createBlackjackGame(bet);
      if (resolved) {
        ust.tokensBalance += resolved.payout;
        ust.activeBlackjack = null;
        const mult = parseFloat((resolved.payout / bet).toFixed(2));
        ust.history.unshift({ id: resolved.id, game: 'Blackjack', betTokens: bet, payoutTokens: resolved.payout, mult, createdAt: new Date().toISOString() });
        await saveMiniUserState(authEmail, ust);
        if (resolved.payout > bet) {
          await pushFeedEntry(logs, { game: 'Blackjack', userMask: maskEmail(authEmail), mult, payoutTokens: resolved.payout, at: new Date().toISOString() });
        }
        return res.status(200).json({ ok: true, status: 'finished', result: resolved, tokensBalance: ust.tokensBalance, history: ust.history.slice(0, 15), recentFeed: logs.feed.slice(0, 15) });
      }

      ust.activeBlackjack = game;
      await saveMiniUserState(authEmail, ust);
      return res.status(200).json({ ok: true, status: 'playing', game: sanitizeBlackjackForClient(game), tokensBalance: ust.tokensBalance });
    }

    if (action === 'bj_hit' || action === 'bj_double' || action === 'bj_stand') {
      const g = ust.activeBlackjack;
      if (!g) return res.status(400).json({ error: 'Aucune main Blackjack en cours.' });

      if (action === 'bj_double') {
        if (g.player.length !== 2 || g.doubled) return res.status(400).json({ error: 'Double impossible maintenant.' });
        if (ust.tokensBalance < g.betTokens) return res.status(400).json({ error: 'Solde insuffisant pour doubler.' });
        ust.tokensBalance -= g.betTokens;
        g.betTokens *= 2;
        g.doubled = true;
        if (g.deck.length) g.player.push(g.deck.pop());
      } else if (action === 'bj_hit') {
        if (g.deck.length) g.player.push(g.deck.pop());
        const pTot = handValue(g.player).total;
        if (pTot < 21) {
          await saveMiniUserState(authEmail, ust);
          return res.status(200).json({ ok: true, status: 'playing', game: sanitizeBlackjackForClient(g), tokensBalance: ust.tokensBalance });
        }
      }

      const resolved = resolveBlackjackRound(g);
      ust.tokensBalance += resolved.payout;
      ust.activeBlackjack = null;
      const mult = parseFloat((resolved.payout / g.betTokens).toFixed(2));
      ust.history.unshift({ id: g.id, game: 'Blackjack', betTokens: g.betTokens, payoutTokens: resolved.payout, mult, createdAt: new Date().toISOString() });
      await saveMiniUserState(authEmail, ust);
      if (resolved.payout > g.betTokens) {
        await pushFeedEntry(logs, { game: 'Blackjack', userMask: maskEmail(authEmail), mult, payoutTokens: resolved.payout, at: new Date().toISOString() });
      }
      return res.status(200).json({
        ok: true,
        status: 'finished',
        result: { ...resolved, betTokens: g.betTokens },
        tokensBalance: ust.tokensBalance,
        history: ust.history.slice(0, 15),
        recentFeed: logs.feed.slice(0, 15),
      });
    }

    // ─── GAME 3: TOWERS ───
    if (action === 'towers_start') {
      if (ust.activeTowers) {
        return res.status(200).json({ ok: true, resumed: true, game: sanitizeTowersForClient(ust.activeTowers), tokensBalance: ust.tokensBalance });
      }
      const bet = parseBet(body.betTokens);
      const mode = TOWERS_MODES[body.mode] ? String(body.mode) : 'medium';
      if (!bet) return res.status(400).json({ error: `Mise entre ${MIN_BET_TOKENS} et ${MAX_BET_TOKENS} Jetons.` });
      if (ust.tokensBalance < bet) return res.status(400).json({ error: 'Solde de jetons insuffisant.' });

      ust.tokensBalance -= bet;
      ust.activeTowers = createTowersGame(bet, mode);
      await saveMiniUserState(authEmail, ust);
      return res.status(200).json({ ok: true, game: sanitizeTowersForClient(ust.activeTowers), tokensBalance: ust.tokensBalance });
    }

    if (action === 'towers_pick') {
      const g = ust.activeTowers;
      if (!g) return res.status(400).json({ error: 'Aucune partie Towers en cours.' });
      const col = Math.floor(Number(body.colIndex));
      if (!Number.isFinite(col) || col < 0 || col >= g.cols) return res.status(400).json({ error: 'Colonne invalide.' });

      const row = g.picks.length;
      if (row >= g.rows) return res.status(400).json({ error: 'Tour déjà complétée.' });

      const rowBombs = g.boardBombs[row] || [];
      g.picks.push(col);

      if (rowBombs.includes(col)) {
        const revealedAll = sanitizeTowersForClient(g, true);
        ust.activeTowers = null;
        ust.history.unshift({ id: g.id, game: `Towers (${g.mode})`, betTokens: g.betTokens, payoutTokens: 0, mult: 0, createdAt: new Date().toISOString() });
        await saveMiniUserState(authEmail, ust);
        return res.status(200).json({
          ok: true,
          status: 'lost',
          hitRow: row,
          hitCol: col,
          game: revealedAll,
          tokensBalance: ust.tokensBalance,
          history: ust.history.slice(0, 15),
        });
      }

      if (g.picks.length >= g.rows) {
        const mult = towersMultiplier(g.mode, g.picks.length);
        const payout = Math.floor(g.betTokens * mult);
        const revealedAll = sanitizeTowersForClient(g, true);
        ust.tokensBalance += payout;
        ust.activeTowers = null;
        ust.history.unshift({ id: g.id, game: `Towers (${g.mode})`, betTokens: g.betTokens, payoutTokens: payout, mult, createdAt: new Date().toISOString() });
        await saveMiniUserState(authEmail, ust);
        await pushFeedEntry(logs, { game: 'Towers', userMask: maskEmail(authEmail), mult, payoutTokens: payout, at: new Date().toISOString() });
        return res.status(200).json({
          ok: true,
          status: 'cashed_out',
          payoutTokens: payout,
          mult,
          game: revealedAll,
          tokensBalance: ust.tokensBalance,
          history: ust.history.slice(0, 15),
          recentFeed: logs.feed.slice(0, 15),
        });
      }

      await saveMiniUserState(authEmail, ust);
      return res.status(200).json({
        ok: true,
        status: 'playing',
        game: sanitizeTowersForClient(g, false),
        tokensBalance: ust.tokensBalance,
      });
    }

    if (action === 'towers_cashout') {
      const g = ust.activeTowers;
      if (!g) return res.status(400).json({ error: 'Aucune partie Towers en cours.' });
      if (!g.picks.length) return res.status(400).json({ error: 'Gravis au moins 1 étage avant d’encaisser.' });

      const mult = towersMultiplier(g.mode, g.picks.length);
      const payout = Math.floor(g.betTokens * mult);
      const revealedAll = sanitizeTowersForClient(g, true);
      ust.tokensBalance += payout;
      ust.activeTowers = null;
      ust.history.unshift({ id: g.id, game: `Towers (${g.mode})`, betTokens: g.betTokens, payoutTokens: payout, mult, createdAt: new Date().toISOString() });
      await saveMiniUserState(authEmail, ust);
      if (mult >= 1.5) {
        await pushFeedEntry(logs, { game: 'Towers', userMask: maskEmail(authEmail), mult, payoutTokens: payout, at: new Date().toISOString() });
      }
      return res.status(200).json({
        ok: true,
        status: 'cashed_out',
        payoutTokens: payout,
        mult,
        game: revealedAll,
        tokensBalance: ust.tokensBalance,
        history: ust.history.slice(0, 15),
        recentFeed: logs.feed.slice(0, 15),
      });
    }

    // ─── GAME 4: PLINKO ───
    if (action === 'plinko_drop') {
      const bet = parseBet(body.betTokens);
      if (!bet) return res.status(400).json({ error: `Mise entre ${MIN_BET_TOKENS} et ${MAX_BET_TOKENS} Jetons.` });
      if (ust.tokensBalance < bet) return res.status(400).json({ error: 'Solde de jetons insuffisant.' });

      const drop = runPlinkoDrop(bet, body.rows, body.risk);
      ust.tokensBalance = ust.tokensBalance - bet + drop.payoutTokens;
      ust.history.unshift({
        id: 'pl_' + crypto.randomBytes(4).toString('hex'),
        game: `Plinko (${drop.rows}L · ${drop.risk})`,
        betTokens: bet,
        payoutTokens: drop.payoutTokens,
        mult: drop.mult,
        createdAt: new Date().toISOString(),
      });
      await saveMiniUserState(authEmail, ust);
      if (drop.mult >= 2) {
        await pushFeedEntry(logs, { game: 'Plinko', userMask: maskEmail(authEmail), mult: drop.mult, payoutTokens: drop.payoutTokens, at: new Date().toISOString() });
      }
      return res.status(200).json({
        ok: true,
        drop,
        tokensBalance: ust.tokensBalance,
        history: ust.history.slice(0, 15),
        recentFeed: logs.feed.slice(0, 15),
      });
    }

    return res.status(400).json({ error: 'Action mini-jeu inconnue.' });
  });
}
