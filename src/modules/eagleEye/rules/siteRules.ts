// src/modules/eagleEye/rules/siteRules.ts
import { Site } from '../types/domain';

export type SiteRule = (site: Site) => boolean | string;

export const requiredCode: SiteRule = (site) => {
  if (!site.code || site.code.length < 3) {
    return 'Site code must be at least 3 characters';
  }
  return true;
};

export const requiredName: SiteRule = (site) => {
  if (!site.name || site.name.length < 3) {
    return 'Site name must be at least 3 characters';
  }
  return true;
};

export const siteRules: SiteRule[] = [requiredCode, requiredName];

export function runSiteRules(site: Site): string[] {
  return siteRules
    .map(rule => rule(site))
    .filter(result => result !== true) as string[];
}
