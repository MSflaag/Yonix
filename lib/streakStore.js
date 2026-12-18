// lib/streakStore.js — Bonus de connexion quotidienne (Streak 5 jours : Crédits boutique non-misables & Tours Roulette)

export const STREAK_CYCLE_LENGTH = 5;

export const STREAK_REWARDS = [
  { day: 1, title: '+0,05 €', subtitle: 'Crédit boutique', creditEur: 0.05, bonusSpin: 0, kind: 'credit' },
  { day: 2, title: '+0,10 €', subtitle: 'Crédit boutique', creditEur: 0.10, bonusSpin: 0, kind: 'credit' },
  { day: 3, title: '+1 Tour', subtitle: 'Roulette bonus',  creditEur: 0,    bonusSpin: 1, kind: 'spin' },
  { day: 4, title: '+0,20 €', subtitle: 'Crédit boutique', creditEur: 0.20, bonusSpin: 0, kind: 'credit' },
  { day: 5, title: '+0,50 € & +1 Tour', subtitle: 'Méga Bonus Jour 5', creditEur: 0.50, bonusSpin: 1, kind: 'jackpot' },
];

const streakLocks = globalThis.__yonixStreakLocks || (globalThis.__yonixStreakLocks = new Map());

async function withStreakLock(email, fn) {
  const key = String(email || '').toLowerCase().trim() || 'anon';
  const prev = streakLocks.get(key) || Promise.resolve();
  let release;
  const next = new Promise((resolve) => { release = resolve; });
  streakLocks.set(key, next);
  await prev;
  try {
    return await fn();
  } finally {
    release();
    if (streakLocks.get(key) === next) streakLocks.delete(key);
  }
}

export function getParisDayKey(date = new Date()) {
  try {
    return new Intl.DateTimeFormat('en-CA', {
      timeZone: 'Europe/Paris',
      year: 'numeric',
      month: '2-digit',
      day: '2-digit',
    }).format(date);
  } catch {
    return date.toISOString().slice(0, 10);
  }
}

export function getYesterdayParisKey(date = new Date()) {
  const today = getParisDayKey(date);
  const [y, m, d] = today.split('-').map((n) => parseInt(n, 10));
  const noonUtc = new Date(Date.UTC(y, m - 1, d, 12, 0, 0) - 24 * 60 * 60 * 1000);
  return noonUtc.toISOString().slice(0, 10);
}

export function computeStreakState(profile = {}, now = new Date()) {
  const today = getParisDayKey(now);
  const yesterday = getYesterdayParisKey(now);

  const lastDate = String(profile.streakLastDate || '').trim();
  const rawCycleDay = Math.max(0, Math.min(STREAK_CYCLE_LENGTH, parseInt(profile.streakDay || '0', 10) || 0));
  const rawTotal = Math.max(0, parseInt(profile.streakTotal || '0', 10) || 0);
  const rawBest = Math.max(rawTotal, parseInt(profile.streakBest || '0', 10) || 0);
  const bonusSpins = Math.max(0, parseInt(profile.rouletteBonusSpins || '0', 10) || 0);

  const claimedToday = lastDate === today && rawCycleDay > 0;
  const continuedFromYesterday = lastDate === yesterday && rawCycleDay > 0;

  let activeCycleDay = 0;
  let totalStreak = 0;
  let nextDay = 1;

  if (claimedToday) {
    activeCycleDay = rawCycleDay;
    totalStreak = Math.max(1, rawTotal);
    nextDay = (rawCycleDay % STREAK_CYCLE_LENGTH) + 1;
  } else if (continuedFromYesterday) {
    activeCycleDay = rawCycleDay;
    totalStreak = Math.max(1, rawTotal);
    nextDay = (rawCycleDay % STREAK_CYCLE_LENGTH) + 1;
  } else {
    activeCycleDay = 0;
    totalStreak = 0;
    nextDay = 1;
  }

  const canClaim = !claimedToday;
  const nextReward = STREAK_REWARDS[nextDay - 1] || STREAK_REWARDS[0];
  const justCompletedCycle = claimedToday && activeCycleDay === STREAK_CYCLE_LENGTH;

  const days = STREAK_REWARDS.map((r) => {
    let status = 'locked';
    if (claimedToday) {
      status = r.day <= activeCycleDay ? 'claimed' : 'locked';
    } else if (continuedFromYesterday) {
      if (activeCycleDay === STREAK_CYCLE_LENGTH) {
        status = r.day === 1 ? 'claimable' : 'locked';
      } else if (r.day <= activeCycleDay) {
        status = 'claimed';
      } else if (r.day === nextDay) {
        status = 'claimable';
      }
    } else {
      status = r.day === 1 ? 'claimable' : 'locked';
    }
    return { ...r, status };
  });

  return {
    today,
    lastClaimDate: lastDate || null,
    canClaim,
    claimedToday,
    cycleDay: activeCycleDay,
    nextDay,
    nextReward,
    totalStreak,
    bestStreak: rawBest,
    bonusSpins,
    justCompletedCycle,
    cycleLength: STREAK_CYCLE_LENGTH,
    days,
  };
}

export async function claimDailyStreak({ email, getOrCreateProfileData, persistProfileData }) {
  return withStreakLock(email, async () => {
    const { profile, cards, stripeCust } = await getOrCreateProfileData(email);
    const current = computeStreakState(profile);

    if (!current.canClaim) {
      return {
        ok: false,
        status: 400,
        error: 'Récompense du jour déjà récupérée. Reviens demain pour continuer ton streak.',
        streak: current,
      };
    }

    const today = current.today;
    const reward = current.nextReward;
    const newTotal = (profile.streakLastDate === getYesterdayParisKey() ? current.totalStreak : 0) + 1;
    const newBest = Math.max(current.bestStreak || 0, newTotal);
    const newBalance = parseFloat(((Number(profile.walletBalance) || 0) + (reward.creditEur || 0)).toFixed(2));
    const newBonusSpins = (Number(profile.rouletteBonusSpins) || 0) + (reward.bonusSpin || 0);

    const nextProfile = {
      ...profile,
      walletBalance: newBalance,
      streakLastDate: today,
      streakDay: reward.day,
      streakTotal: newTotal,
      streakBest: newBest,
      rouletteBonusSpins: newBonusSpins,
    };

    const saved = await persistProfileData(email, nextProfile, cards, stripeCust);
    const streak = computeStreakState(saved.profile);

    return {
      ok: true,
      reward,
      newBalance,
      bonusSpins: newBonusSpins,
      profile: saved.profile,
      streak,
    };
  });
}
