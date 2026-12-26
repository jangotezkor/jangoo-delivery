// Stock photos: the API has no branch image field.
const IDS: Record<string, string> = {
  'b-buv-markaz': 'photo-1555396273-367ea4eb4db5',
  'b-jaloyir': 'photo-1517248135467-4c7edcad34c4',
  'b-bachqir': 'photo-1552566626-52f8b828add9',
  'b-qum': 'photo-1514933651103-005eec06c04b',
};

export function branchImage(id: string, w: number): string {
  const photo = IDS[id] || IDS['b-buv-markaz'];
  return `https://images.unsplash.com/${photo}?w=${w}&auto=format&fit=crop&q=80`;
}
