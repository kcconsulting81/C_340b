// src/modules/eagleEye/types/domain.ts
export type ID = string;

export interface Site {
  id: ID;
  code: string;
  name: string;
  cmsId?: string;
  status?: "eligible"|"ineligible";
  eligibleFrom?: string;
  eligibleTo?: string;
}

export interface Provider {
  id: ID;
  npi: string;
  firstName: string;
  lastName: string;
  dob?: string;
  credentialedSites?: ID[];
  effectiveFrom?: string;
  effectiveTo?: string;
  source?: "Macro"|"Residents"|"Credentialing"|string;
  dea?: string;
}

export interface Purchase {
  id: ID;
  siteId: ID;
  ndc11: string;
  ndc9: string;
  date: string;
  qty: number;
  unitCost: number;
  payer?: string;
  source?: "purchase"|"audit"|string;
}

export interface CatalogItem {
  ndc11: string;
  ndc9: string;
  price: number;
  effectiveFrom?: string;
  effectiveTo?: string;
}

export interface Restriction {
  ndc9: string;
  type?: string;
  label?: string;
  severity: "info"|"warn"|"error";
  effectiveFrom?: string;
  effectiveTo?: string;
}

export interface Recommendation {
  id: ID;
  siteId: ID;
  title: string;
  reason: string;
  impactEstimate?: number;
  status: "open"|"done";
  createdAt: string;
}

export type Severity = "info"|"warn"|"error";

export interface RuleResult {
  id: string;
  severity: Severity;
  appliesTo: "purchase"|"provider"|"site";
  targetId?: ID;
  siteId?: ID;
  reason: string;
  suggestion?: string;
  traceIds?: ID[];
}
