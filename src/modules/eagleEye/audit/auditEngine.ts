// src/modules/eagleEye/audit/auditEngine.ts
import { MasterLists } from '../store/masterLists';

export interface AuditFinding {
  type: string;
  entity: string;
  id?: string;
  message: string;
  severity: 'info' | 'warn' | 'error';
  details?: any;
}

export function runAudit(lists: MasterLists): AuditFinding[] {
  const findings: AuditFinding[] = [];

  // Duplicate NPI in Providers
  const npiSet = new Set<string>();
  for (const p of lists.providers) {
    if (npiSet.has(p.npi)) {
      findings.push({ type: 'duplicate', entity: 'Provider', id: p.id, message: `Duplicate NPI: ${p.npi}`, severity: 'warn', details: p });
    }
    npiSet.add(p.npi);
  }

  // Site with no credentialed providers
  for (const s of lists.sites) {
    const hasProvider = lists.providers.some(p => Array.isArray(p.credentialedSites) && p.credentialedSites.includes(s.id));
    if (!hasProvider) {
      findings.push({ type: 'missing_link', entity: 'Site', id: s.id, message: `No credentialed providers for site ${s.name}`, severity: 'warn', details: s });
    }
  }

  // Purchases with missing catalog price
  for (const purchase of lists.purchases) {
    const catalogItem = lists.catalog.find(c => c.ndc11 === purchase.ndc11);
    if (!catalogItem) {
      findings.push({ type: 'missing_catalog', entity: 'Purchase', id: purchase.id, message: `No catalog price for NDC11 ${purchase.ndc11}`, severity: 'warn', details: purchase });
    }
  }

  // Site eligibility audit
  for (const s of lists.sites) {
    if (s.status !== 'eligible') {
      findings.push({ type: 'ineligible_site', entity: 'Site', id: s.id, message: `Site ${s.name} is not eligible`, severity: 'error', details: s });
    }
  }

  // Price outlier detection (simple: >2x median)
  const prices = lists.catalog.map(c => c.price).filter(p => typeof p === 'number');
  if (prices.length) {
    const sorted = [...prices].sort((a, b) => a - b);
    const median = sorted[Math.floor(sorted.length / 2)];
    for (const c of lists.catalog) {
      if (c.price > 2 * median) {
        findings.push({ type: 'price_outlier', entity: 'CatalogItem', id: c.ndc11, message: `Price outlier for NDC11 ${c.ndc11}: $${c.price}`, severity: 'warn', details: c });
      }
    }
  }

  // Restriction mismatches (purchase of restricted NDC)
  const restrictedNDCs = new Set(lists.restrictions.map(r => r.ndc9));
  for (const purchase of lists.purchases) {
    if (restrictedNDCs.has(purchase.ndc9)) {
      findings.push({ type: 'restricted_purchase', entity: 'Purchase', id: purchase.id, message: `Purchase of restricted NDC9 ${purchase.ndc9}`, severity: 'error', details: purchase });
    }
  }

  // Add more audit rules as needed...

  return findings;
}

// Export audit findings to CSV
export function exportFindingsToCSV(findings: AuditFinding[]): string {
  if (!findings.length) return '';
  const headers = Object.keys(findings[0]).filter(k => k !== 'details');
  const rows = findings.map(f => headers.map(h => JSON.stringify(f[h] ?? '')).join(','));
  return [headers.join(','), ...rows].join('\n');
}

// Export audit findings to JSON
export function exportFindingsToJSON(findings: AuditFinding[]): string {
  return JSON.stringify(findings, null, 2);
}
