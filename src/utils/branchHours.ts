import type { Branch } from '../types';

const TASHKENT_OFFSET_MS = 5 * 3_600_000;

/** Parse "09:00 - 02:00" (also "–", "24:00", "24/7") into minutes since midnight. */
export function parseWorkHours(s: string | undefined | null): { open: number; close: number } | null {
  const text = String(s || '').trim();
  if (!text) return null;
  if (/24\s*\/\s*7|24\s*(soat|час)/i.test(text)) return { open: 0, close: 0 };
  const m = text.match(/(\d{1,2})[:.](\d{2})\s*[-–—]\s*(\d{1,2})[:.](\d{2})/);
  if (!m) return null;
  const open = Number(m[1]) * 60 + Number(m[2]);
  const close = Number(m[3]) * 60 + Number(m[4]);
  if (open > 1440 || close > 1440 || Number(m[2]) > 59 || Number(m[4]) > 59) return null;
  return { open: open % 1440, close: close % 1440 };
}

const hhmm = (min: number) => {
  const v = ((min % 1440) + 1440) % 1440;
  return `${String(Math.floor(v / 60)).padStart(2, '0')}:${String(v % 60).padStart(2, '0')}`;
};

export interface BranchState {
  open: boolean;
  reason: 'manual' | 'hours' | 'unknown';
  closesAt?: string;
  opensAt?: string;
}

/** Whether a branch accepts orders now. `isOpen === false` always wins; hours use Tashkent time. */
export function getBranchState(branch: Pick<Branch, 'isOpen' | 'workHours'> & { status?: string | null }, now: number): BranchState {
  if (branch.isOpen === false) return { open: false, reason: 'manual' };
  if (branch.status && branch.status !== 'active') return { open: false, reason: 'manual' };
  const h = parseWorkHours(branch.workHours);
  if (!h) return { open: true, reason: 'unknown' };
  if (h.open === h.close) return { open: true, reason: 'hours' }; // round the clock
  const m = Math.floor((now + TASHKENT_OFFSET_MS) / 60_000) % 1440;
  const close = h.close < h.open ? h.close + 1440 : h.close;
  const isOpen = (m >= h.open && m < close) || (m + 1440 >= h.open && m + 1440 < close);
  return isOpen
    ? { open: true, reason: 'hours', closesAt: hhmm(h.close) }
    : { open: false, reason: 'hours', opensAt: hhmm(h.open) };
}

export function branchStateText(state: BranchState, lang: 'uz' | 'ru'): string {
  const ru = lang === 'ru';
  if (state.reason === 'manual') return ru ? 'Временно закрыто' : 'Vaqtincha yopiq';
  if (state.open) {
    if (state.closesAt) return ru ? `Открыто · до ${state.closesAt}` : `Ochiq · ${state.closesAt} gacha`;
    return ru ? 'Открыто' : 'Ochiq';
  }
  return ru ? `Закрыто · откроется в ${state.opensAt}` : `Yopiq · ${state.opensAt} da ochiladi`;
}
