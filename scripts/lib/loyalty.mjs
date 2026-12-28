// Test helper: is cashback / J-Coins on in the running local worker (LOYALTY_ENABLED)?

export async function loyaltyState(baseUrl) {
  const res = await fetch(`${String(baseUrl).replace(/\/+$/, '')}/api/settings`);
  const data = await res.json().catch(() => null);
  if (typeof data?.loyaltyEnabled !== 'boolean') {
    throw new Error(`/api/settings (${res.status}) has no loyaltyEnabled: restart the local worker with the current code`);
  }
  return data.loyaltyEnabled;
}
