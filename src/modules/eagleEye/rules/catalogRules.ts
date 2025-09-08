// src/modules/eagleEye/rules/catalogRules.ts
import { CatalogItem } from '../types/domain';

export type CatalogRule = (item: CatalogItem) => boolean | string;

export const validNDC: CatalogRule = (item) => {
  if (!item.ndc11 || item.ndc11.length !== 11) {
    return 'NDC11 must be 11 digits';
  }
  if (!item.ndc9 || item.ndc9.length !== 9) {
    return 'NDC9 must be 9 digits';
  }
  return true;
};

export const validPrice: CatalogRule = (item) => {
  if (item.price <= 0) {
    return 'Price must be greater than zero';
  }
  return true;
};

export const catalogRules: CatalogRule[] = [validNDC, validPrice];

export function runCatalogRules(item: CatalogItem): string[] {
  return catalogRules
    .map(rule => rule(item))
    .filter(result => result !== true) as string[];
}
