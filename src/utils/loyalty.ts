// Hiding cashback / J-Coins texts while the feature is archived (docs/LOYALTY.md).
// Pure module (no React): scripts/loyalty_test.mjs imports it in Node.
import type { PromoBanner, Story } from '../types';

// "bonus" is deliberately not matched: ordinary promotions use it too
const LOYALTY_RE = /j[\s-]?coin|keshb[eе]k|cashback|к[еэ]шб[еэ]к/i;

export function mentionsLoyalty(...texts: Array<string | null | undefined>): boolean {
  return texts.some(t => LOYALTY_RE.test(t || ''));
}

/** A story is hidden as a whole: editing a trimmed copy would delete the hidden slide from the database. */
export function isLoyaltyStory(story: Story): boolean {
  return mentionsLoyalty(
    story.titleUz,
    story.titleRu,
    ...(story.slides || []).flatMap(s => [s.titleUz, s.titleRu, s.subtitleUz, s.subtitleRu, s.actionTextUz, s.actionTextRu]),
  );
}

export function isLoyaltyBanner(b: PromoBanner): boolean {
  return mentionsLoyalty(b.titleUz, b.titleRu, b.subtitleUz, b.subtitleRu, b.badgeUz, b.badgeRu, b.buttonTextUz, b.buttonTextRu);
}

/** Order note without the "J-Coins used" part while loyalty is off. */
export function visibleNote(note: string | null | undefined, enabled: boolean): string {
  const text = note || '';
  if (enabled) return text;
  return text.split(' | ').filter(part => !part.startsWith('J-Coins ishlatildi:')).join(' | ');
}
