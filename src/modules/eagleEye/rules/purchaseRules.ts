// src/modules/eagleEye/rules/purchaseRules.ts
import { Purchase } from '../types/domain';

export type PurchaseRule = (purchase: Purchase) => boolean | string;

export const validNDC: PurchaseRule = (purchase) => {
  if (!purchase.ndc11 || purchase.ndc11.length !== 11) {
    return 'NDC11 must be 11 digits';
  }
  if (!purchase.ndc9 || purchase.ndc9.length !== 9) {
    return 'NDC9 must be 9 digits';
  }
  return true;
};

export const validQty: PurchaseRule = (purchase) => {
  if (purchase.qty <= 0) {
    return 'Quantity must be greater than zero';
  }
  return true;
};

export const purchaseRules: PurchaseRule[] = [validNDC, validQty];

export function runPurchaseRules(purchase: Purchase): string[] {
  return purchaseRules
    .map(rule => rule(purchase))
    .filter(result => result !== true) as string[];
}
