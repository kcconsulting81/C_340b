/**
 * 340B Billing Logic Engine - Utility Functions
 * Helper functions for data validation, matching, and lookups
 */

import type { 
  Claim, 
  Provider, 
  Site, 
  Encounter, 
  PayerConfig, 
  ManufacturerBlock,
  RuleSet,
  ReasonCode 
} from './types';

/**
 * Validates NDC format (11-digit: 5-4-2 or 5-3-2 format)
 */
export function validateNDC(ndc: string): boolean {
  if (!ndc) return false;
  
  // Remove any hyphens and validate length
  const cleanNDC = ndc.replace(/[-]/g, '');
  if (cleanNDC.length !== 11) return false;
  
  // Validate it's all digits
  return /^\d{11}$/.test(cleanNDC);
}

/**
 * Normalizes NDC to 11-digit format without hyphens
 * Returns the NDC only if it is exactly 11 digits after removing hyphens, otherwise returns an empty string.
 */
export function normalizeNDC(ndc: string): string {
  if (!ndc) return '';
  const cleanNDC = ndc.replace(/[-]/g, '');
  return cleanNDC.length === 11 ? cleanNDC : '';
}

/**
 * Converts NDC to NDC11 format (first 11 characters for orphan drug matching)
 */
export function toNDC11(ndc: string): string {
  const normalized = normalizeNDC(ndc);
  return normalized.substring(0, 11);
}

/**
 * Calculates days between two dates
 */
export function daysBetween(date1: string, date2: string): number {
  const d1 = new Date(date1);
  const d2 = new Date(date2);
  const diffTime = Math.abs(d2.getTime() - d1.getTime());
  return Math.ceil(diffTime / (1000 * 60 * 60 * 24));
}

/**
 * Checks if a date is within lookback period
 */
export function isWithinLookback(targetDate: string, referenceDate: string, lookbackDays: number): boolean {
  const days = daysBetween(targetDate, referenceDate);
  return days <= lookbackDays;
}

/**
 * Finds provider by NPI
 */
export function findProvider(npi: string, providers: Provider[]): Provider | undefined {
  return providers.find(p => p.npi === npi);
}

/**
 * Finds site by ID
 */
export function findSite(siteId: string, sites: Site[]): Site | undefined {
  return sites.find(s => s.siteId === siteId);
}

/**
 * Finds payer configuration
 */
export function findPayer(payerId: string, payers: PayerConfig[]): PayerConfig | undefined {
  return payers.find(p => p.payerId === payerId);
}

/**
export function findManufacturerBlocks(ndc: string, blocks: ManufacturerBlock[]): ManufacturerBlock[] {
  const normalizedNDC = normalizeNDC(ndc);
  return blocks.filter(block => 
    block.productBlocks.some(pattern => {
      if (pattern === normalizedNDC) return true;
      if (normalizedNDC.startsWith(pattern)) return true;
      // Only use RegExp if pattern contains regex special characters
      if (/[*+?.^${}()|[\]\\]/.test(pattern)) {
        try {
          const regex = new RegExp(pattern);
          return regex.test(normalizedNDC);
        } catch {
          return false;
        }
      }
      return false;
    })
  );
}

/**
 * Checks if manufacturer has active restricted window
 */
export function hasActiveRestrictedWindow(date: string, block: ManufacturerBlock): boolean {
  const checkDate = new Date(date);
  return block.restrictedWindows.some(window => {
    const start = new Date(window.startDate);
    const end = new Date(window.endDate);
    return checkDate >= start && checkDate <= end;
  });
}

/**
 * Priority-based encounter matching for claims
 * Returns encounters in order of match quality
 */
export function findMatchingEncounters(claim: Claim, encounters: Encounter[]): Encounter[] {
  const matches: { encounter: Encounter; priority: number }[] = [];
  
  for (const encounter of encounters) {
    let priority = 0;
    
    // Priority 1: MRN + NPI + date proximity
    if (claim.mrn && encounter.mrn === claim.mrn && 
        claim.npi && encounter.npi === claim.npi) {
      priority = 1;
    }
    
    // Priority 2: Exact encounter/rx ID match
    else if (claim.encounterId && encounter.encounterId === claim.encounterId) {
      priority = 2;
    }
    
    // Priority 3: Department + MRN + ordering NPI
    else if (claim.deptId && encounter.deptId === claim.deptId &&
             claim.mrn && encounter.mrn === claim.mrn &&
             claim.orderingNPI && encounter.npi === claim.orderingNPI) {
      priority = 3;
    }
    
    // Priority 4: Visit account + MRN
    else if (claim.visitAccount && encounter.visitAccount === claim.visitAccount &&
             claim.mrn && encounter.mrn === claim.mrn) {
      priority = 4;
    }
    
    if (priority > 0) {
      matches.push({ encounter, priority });
    }
  }
  
  // Sort by priority (lower number = higher priority) and date (most recent first)
  return matches
    .sort((a, b) => {
      if (a.priority !== b.priority) {
        return a.priority - b.priority;
      }
      return new Date(b.encounter.encounterDate).getTime() - new Date(a.encounter.encounterDate).getTime();
    })
    .map(m => m.encounter);
}

/**
 * Finds the best matching encounter within lookback period
 */
export function findBestMatchingEncounter(
  claim: Claim, 
  encounters: Encounter[], 
  lookbackDays: number
): Encounter | undefined {
  const candidates = findMatchingEncounters(claim, encounters);
  
  for (const encounter of candidates) {
    if (isWithinLookback(encounter.encounterDate, claim.fillDate, lookbackDays)) {
      return encounter;
    }
  }
  
  return undefined;
}

/**
 * Checks if provider is active on date of service
 */
export function isProviderActiveOnDOS(provider: Provider, dos: string): boolean {
  const dosDate = new Date(dos);
  const startDate = new Date(provider.activeStartDate);
  
  if (dosDate < startDate) {
    return false;
  }
  
  if (provider.activeEndDate) {
    const endDate = new Date(provider.activeEndDate);
    if (dosDate > endDate) {
      return false;
    }
  }
  
  return true;
}

/**
 * Checks if provider is within termination grace period
 */
export function isWithinGracePeriod(provider: Provider, dos: string): boolean {
  if (!provider.terminationDate) {
    return true;
  }
  
  const termDate = new Date(provider.terminationDate);
  const dosDate = new Date(dos);
  const graceEndDate = new Date(termDate.getTime() + (provider.graceDays * 24 * 60 * 60 * 1000));
  
  return dosDate <= graceEndDate;
}

/**
 * Checks if NDC is in orphan drug list (for RRC designation)
 */
export function isOrphanDrug(ndc: string, orphanNDCs: string[], listType: "NDC11" | "NDC"): boolean {
  if (!orphanNDCs || orphanNDCs.length === 0) {
    return false;
  }
  
  const normalized = listType === "NDC11" ? toNDC11(ndc) : normalizeNDC(ndc);
  return orphanNDCs.includes(normalized);
}

/**
 * Checks if claim has qualifying non-orphan diagnosis codes
 */
export function hasNonOrphanIndication(claim: Claim, qualifyingDxCodes: string[]): boolean {
  if (!claim.diagnosisCodes || !qualifyingDxCodes || qualifyingDxCodes.length === 0) {
    return false;
  }
  
  return claim.diagnosisCodes.some(dx => qualifyingDxCodes.includes(dx));
}

/**
 * Validates required claim fields
 */
export function validateClaimData(claim: Claim): ReasonCode[] {
  const errors: ReasonCode[] = [];
  
  if (!claim.claimId || !claim.ndc || !claim.fillDate) {
    errors.push("DATA_MISSING_REQUIRED_FIELDS");
  }
  
  if (claim.ndc && !validateNDC(claim.ndc)) {
    errors.push("NDC_INVALID_FORMAT");
  }
  
  return errors;
}

/**
 * Checks if NDC exists in reference data
 */
export function isValidNDC(ndc: string, referenceNDCs: string[]): boolean {
  const normalized = normalizeNDC(ndc);
  return referenceNDCs.includes(normalized);
}

/**
 * Gets custom lookback days for specific payer or manufacturer
 */
export function getLookbackDays(
  claim: Claim, 
  ruleSet: RuleSet, 
  defaultLookback: number
): number {
  // Check for payer-specific lookback
  if (claim.payerId) {
    const payer = findPayer(claim.payerId, ruleSet.payers);
    if (payer && payer.lookbackDays !== undefined) {
      return payer.lookbackDays;
    }
  }
  
  // Check for manufacturer-specific lookback
  const manufacturerBlocks = findManufacturerBlocks(claim.ndc, ruleSet.manufacturerBlocks);
  for (const block of manufacturerBlocks) {
    // If manufacturer has specific lookback rules, they would be here
    // This is extensible for future manufacturer-specific configurations
  }
  
  return defaultLookback;
}

/**
 * Creates a standardized trace step
 */
export function createTraceStep(
  gate: string, 
  passed: boolean, 
  reason?: string, 
  details?: unknown
): { gate: string; passed: boolean; reason?: string; details?: unknown } {
  return {
    gate,
    passed,
    ...(reason && { reason }),
    ...(details && { details })
  };
}
