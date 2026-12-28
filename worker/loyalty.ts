// Cashback / J-Coins switch (see docs/LOYALTY.md). Off unless LOYALTY_ENABLED is exactly "true".

export function isLoyaltyEnabled(env: { LOYALTY_ENABLED?: unknown }): boolean {
  return String(env.LOYALTY_ENABLED ?? '').trim().toLowerCase() === 'true';
}

export const WELCOME_COINS = 10_000;

/** Coins given to a newly registered customer. */
export function welcomeCoins(env: { LOYALTY_ENABLED?: unknown }): number {
  return isLoyaltyEnabled(env) ? WELCOME_COINS : 0;
}
