// Audit logic for contract pharmacy claims vs EPIC encounters
import { Receivable } from '../importers/receivables';
import { Encounter } from '../importers/encounters';

export type AuditResult = {
  claimId: string;
  eligible: boolean;
  reasons: string[];
};

export function auditClaims(
  claims: Receivable[],
  encounters: Encounter[],
  eligibleLocations: string[],
  eligibleProviders: string[]
): AuditResult[] {
  return claims.map(claim => {
    const match = encounters.find(e =>
      e.patientId === claim.id && e.prescriptionId === claim.id // Adjust matching logic as needed
    );
    const reasons: string[] = [];
    let eligible = true;
    if (!match) {
      eligible = false;
      reasons.push('No matching EPIC encounter');
      return { claimId: claim.id, eligible, reasons };
    }
    if (!eligibleLocations.includes(match.location)) {
      eligible = false;
      reasons.push('Encounter location not eligible');
    }
    if (!eligibleProviders.includes(match.provider)) {
      eligible = false;
      reasons.push('Provider not eligible');
    }
    if (match.insurance.toLowerCase().includes('medicaid')) {
      eligible = false;
      reasons.push('Medicaid insurance billed');
    }
    return { claimId: claim.id, eligible, reasons };
  });
}

// Example usage:
// const results = auditClaims(claims, encounters, locations, providers);
