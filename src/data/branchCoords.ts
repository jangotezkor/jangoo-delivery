import type { Branch } from '../types';

export const BRANCH_COORDS: Record<string, [number, number]> = {
  'b-buv-markaz': [40.5847, 71.0425],
  'b-jaloyir': [40.5710, 71.0250],
  'b-bachqir': [40.6120, 71.0850],
  'b-qum': [40.5580, 71.0110],
};

export function branchLatLng(b: Branch): [number, number] | null {
  if (Number.isFinite(b.lat) && Number.isFinite(b.lng)) return [b.lat as number, b.lng as number];
  return BRANCH_COORDS[b.id] ?? null;
}
