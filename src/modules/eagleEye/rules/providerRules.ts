// src/modules/eagleEye/rules/providerRules.ts
import { Provider } from '../types/domain';

export type ProviderRule = (provider: Provider) => boolean | string;

export const requiredNPI: ProviderRule = (provider) => {
  if (!provider.npi || provider.npi.length !== 10) {
    return 'NPI must be 10 digits';
  }
  return true;
};

export const validDEA: ProviderRule = (provider) => {
  if (provider.dea && provider.dea.length !== 9) {
    return 'DEA must be 9 characters';
  }
  return true;
};

export const providerRules: ProviderRule[] = [requiredNPI, validDEA];

export function runProviderRules(provider: Provider): string[] {
  return providerRules
    .map(rule => rule(provider))
    .filter(result => result !== true) as string[];
}
