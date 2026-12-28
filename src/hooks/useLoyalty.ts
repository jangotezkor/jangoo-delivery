import { useApp } from '../context/AppContext';

/** True only when the server says cashback / J-Coins is on (LOYALTY_ENABLED). */
export function useLoyaltyEnabled(): boolean {
  return useApp().appSettings.loyaltyEnabled === true;
}
