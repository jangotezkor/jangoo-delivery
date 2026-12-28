import { useMemo } from 'react';
import { useApp } from '../context/AppContext';
import type { PromoCode, Story } from '../types';
import { formatSum } from './format';
import { useLoyaltyEnabled } from '../hooks/useLoyalty';
import { isLoyaltyStory } from './loyalty';

export function isPromoUsable(p: PromoCode): boolean {
  if (!p.isActive) return false;
  if (p.maxUses && p.usedCount >= p.maxUses) return false;
  return true;
}

/** One generated story per usable promo code. The API has no expiry field, so none is claimed. */
export function buildPromoStories(promos: PromoCode[]): Story[] {
  return promos.filter(isPromoUsable).map(p => {
    const pct = p.discountType === 'percentage';
    const titleUz = pct ? `${p.discountValue}% chegirma` : `${formatSum(p.discountValue)} so'm chegirma`;
    const titleRu = pct ? `Скидка ${p.discountValue}%` : `Скидка ${formatSum(p.discountValue)} сум`;
    const uz = [p.descriptionUz, p.minOrderAmount > 0 ? `Minimal buyurtma: ${formatSum(p.minOrderAmount)} so'm` : '', p.oncePerUser ? 'Bir marta' : '']
      .filter(Boolean)
      .join('. ');
    const ru = [p.minOrderAmount > 0 ? `Минимальный заказ: ${formatSum(p.minOrderAmount)} сум` : '', p.oncePerUser ? 'Один раз' : '']
      .filter(Boolean)
      .join('. ');
    return {
      id: `promo-${p.id}`,
      titleUz,
      titleRu,
      thumbnail: '',
      slides: [
        {
          id: `promo-${p.id}-1`,
          titleUz,
          titleRu,
          subtitleUz: uz || p.code,
          subtitleRu: ru || p.code,
          image: '',
          actionTextUz: "Promokodni qo'llash",
          actionTextRu: 'Применить промокод',
          promoCode: p.code,
        },
      ],
    };
  });
}

/** Promo stories first, then the stories from the database that have at least one slide. */
export function useStoryPlaylist(): Story[] {
  const { promoCodes, stories } = useApp();
  const loyalty = useLoyaltyEnabled();
  return useMemo(() => {
    const all = [...buildPromoStories(promoCodes), ...stories.filter(s => Array.isArray(s.slides) && s.slides.length > 0)];
    return loyalty ? all : all.filter(s => !isLoyaltyStory(s));
  }, [promoCodes, stories, loyalty]);
}
