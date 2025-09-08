// src/modules/eagleEye/rules/restrictionRules.ts
import { Restriction } from '../types/domain';

export type RestrictionRule = (restriction: Restriction) => boolean | string;

export const validType: RestrictionRule = (restriction) => {
  if (!restriction.type || restriction.type.length < 3) {
    return 'Restriction type must be at least 3 characters';
  }
  return true;
};

export const validDates: RestrictionRule = (restriction) => {
  if (restriction.effectiveFrom && restriction.effectiveTo && restriction.effectiveFrom > restriction.effectiveTo) {
    return 'Effective From date must be before Effective To date';
  }
  return true;
};

export const restrictionRules: RestrictionRule[] = [validType, validDates];

export function runRestrictionRules(restriction: Restriction): string[] {
  return restrictionRules
    .map(rule => rule(restriction))
    .filter(result => result !== true) as string[];
}
