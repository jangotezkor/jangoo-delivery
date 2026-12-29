import { Flame, Percent, Sparkles, Sandwich, Beef, Hamburger, Soup, Popcorn, CupSoda, CakeSlice, UtensilsCrossed, LayoutGrid, Package, type LucideIcon } from 'lucide-react';

const MAP: Record<string, LucideIcon> = {
  all: LayoutGrid,
  chizzi: Flame,
  aksiyalar: Percent,
  yangiliklar: Sparkles,
  lavash: Sandwich,
  shaurma: Beef,
  burger: Hamburger,
  taomlar: Soup,
  gazaklar: Popcorn,
  ichimliklar: CupSoda,
  shirinliklar: CakeSlice,
  kombo: Package,
};

export const categoryIcon = (id: string): LucideIcon => MAP[id] ?? UtensilsCrossed;
