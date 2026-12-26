import type { Branch, Product } from '../types';

/**
 * A dish belongs to a branch when it has no branch, names this branch, or names a branch that is
 * not in the visible (active) list any more: such a dish is treated as shared.
 */
export function productBelongsToBranch(product: Pick<Product, 'branchId'>, branchId: string, visibleBranchIds: ReadonlySet<string>): boolean {
  return !product.branchId || product.branchId === branchId || !visibleBranchIds.has(product.branchId);
}

export function visibleBranchIdSet(branches: Branch[]): Set<string> {
  return new Set(branches.filter(b => b.status === 'active').map(b => b.id));
}
