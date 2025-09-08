// Detailed schema & compliance evaluation for Policies & Procedures sections

export type OwnershipStructure = 'government-owned' | 'nonprofit-contract' | 'public-corp' | 'other';
export type SiteCategory = 'on-site' | 'off-site' | 'contract-pharmacy';
export type InventoryModel = 'virtual' | 'physical' | 'hybrid';
export type ApexusIntegration = 'none' | 'manual' | 'api';

// Generic attachment metadata (file content can be stored separately if large)
export interface PnpAttachmentMeta {
  id: string;
  filename: string;
  mime: string;
  size: number;
  addedAt: string; // ISO
  storageKey?: string; // optional key in localforage
}

export interface ProviderRecord {
  id: string;
  npi: string;
  startDate: string; // ISO
  terminationDate?: string; // ISO
  relationship: string; // e.g. employed, contracted
}

export interface CarveDecision {
  id: string;
  npi: string;
  carve: 'in' | 'out';
  effectiveDate: string; // ISO
  notes?: string;
}

export interface InternalAuditEntry {
  id: string;
  date: string; // ISO
  findings: string;
  correctiveActions: string;
  status: 'open' | 'closed' | 'in-progress';
}

export interface BreachEvent {
  id: string;
  identifiedAt: string; // ISO
  description: string;
  disclosedAt?: string; // ISO
  status: 'investigating' | 'disclosed' | 'resolved';
}

export interface TempSiteRecord {
  id: string;
  siteName: string;
  active: boolean;
  justification?: string;
  offMcrSite: boolean;
  toggledAt: string; // ISO
}

// Structured per-section data containers
export interface SectionDataMap {
  'entity-eligibility': {
    ownershipStructure?: OwnershipStructure;
    dshPercentage?: number;
    costReportYear?: number;
    contractDocs: PnpAttachmentMeta[];
    governmentalPowersDocs: PnpAttachmentMeta[];
  };
  'site-provider-eligibility': {
    sites: { id: string; mcrLine: string; costCenter: string; ehrLocationCode: string; category: SiteCategory; }[];
  };
  'provider-eligibility': {
    providers: ProviderRecord[];
  };
  'patient-definition-diversion': {
    criteria: {
      relationshipExists?: boolean;
      serviceWithinScope?: boolean;
      outpatientEncounter?: boolean;
      recordOfCareExists?: boolean;
    };
  };
  'covered-outpatient-drug': {
    excludedNDCs: string[]; // NDCs excluded w/ justification
    documentationNotes?: string;
    referenceSSA?: boolean;
  };
  'purchasing-inventory-gpo': {
    inventoryModel?: InventoryModel;
    accountTaggingProcess?: string;
    gpoUseFlag?: boolean; // should be false for DSH/PED/CAN except exceptions
    pvpDocs: PnpAttachmentMeta[];
    wholesalerContracts: PnpAttachmentMeta[];
  };
  'contract-pharmacy-oversight': {
    auditLogs: { id: string; date: string; type: 'internal' | 'third-party'; summary: string; issues?: string; }[];
    reconciliationProcess?: string;
    agreements: PnpAttachmentMeta[];
    mefValidationProcess?: string;
  };
  'pricing-verification': {
    apexusIntegration?: ApexusIntegration;
    opaisCheckProcess?: string;
    priceHistory: PnpAttachmentMeta[];
    anomalyTracking?: string;
    manufacturerComms: PnpAttachmentMeta[];
  };
  'medicaid-duplicate-discount': {
    carveDecisions: CarveDecision[];
    billingMethods?: string; // narrative or structured serialized JSON
    mefDecisions: PnpAttachmentMeta[];
    auditSamples?: string; // maybe CSV reference
    discrepancyFlags?: string;
  };
  'audits-internal-external': {
    internalAudits: InternalAuditEntry[];
    externalAuditReports: PnpAttachmentMeta[];
    highRiskFlags?: string; // serialized list
  };
  'annual-recertification-breach': {
    recertDeadline?: string; // ISO
    attestationUploads: PnpAttachmentMeta[];
    thresholdsDefinition?: string;
    selfDisclosureWorkflow?: string;
    breachEvents: BreachEvent[];
  };
  'emergency-preparedness': {
    tempSites: TempSiteRecord[];
    status?: 'active' | 'suspended';
    auditLog: { id: string; at: string; action: string; user?: string }[];
  };
}

// List of keys in order for iteration
export const SECTION_KEYS = [
  'entity-eligibility',
  'site-provider-eligibility',
  'provider-eligibility',
  'patient-definition-diversion',
  'covered-outpatient-drug',
  'purchasing-inventory-gpo',
  'contract-pharmacy-oversight',
  'pricing-verification',
  'medicaid-duplicate-discount',
  'audits-internal-external',
  'annual-recertification-breach',
  'emergency-preparedness'
] as const;

export type SectionKey = keyof SectionDataMap;

export interface ComplianceResult {
  section: SectionKey;
  score: number; // 0..1
  missing: string[];
  totalCriteria: number;
}

// Minimal required fields per section for compliance scoring
const REQUIRED_FIELDS: Record<SectionKey, string[]> = {
  'entity-eligibility': ['ownershipStructure', 'dshPercentage'],
  'site-provider-eligibility': ['sites'],
  'provider-eligibility': ['providers'],
  'patient-definition-diversion': ['criteria.relationshipExists', 'criteria.serviceWithinScope', 'criteria.outpatientEncounter', 'criteria.recordOfCareExists'],
  'covered-outpatient-drug': ['excludedNDCs'],
  'purchasing-inventory-gpo': ['inventoryModel', 'accountTaggingProcess'],
  'contract-pharmacy-oversight': ['auditLogs', 'reconciliationProcess'],
  'pricing-verification': ['apexusIntegration', 'opaisCheckProcess'], // apexusIntegration optional but used for scoring
  'medicaid-duplicate-discount': ['carveDecisions', 'billingMethods'],
  'audits-internal-external': ['internalAudits'],
  'annual-recertification-breach': ['recertDeadline'],
  'emergency-preparedness': ['status'],
};

export function evaluateCompliance(data: Partial<SectionDataMap>): ComplianceResult[] {
  return SECTION_KEYS.map(section => {
    const required = REQUIRED_FIELDS[section];
    const missing: string[] = [];
    const secData: any = data[section];
    required.forEach(path => {
      const value = path.split('.').reduce((acc: any, k) => acc?.[k], secData);
      const empty = value === undefined || value === null || (Array.isArray(value) && value.length === 0) || value === '';
      if (empty) missing.push(path);
    });
    const score = required.length ? (required.length - missing.length) / required.length : 1;
    return { section, score, missing, totalCriteria: required.length };
  });
}
