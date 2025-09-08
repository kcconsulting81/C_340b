/**
 * 340B Billing Logic Engine - Core Types
 * Designation-aware billing rules for DSH and RRC covered entities
 */

export type CoveredEntityDesignation = "DSH" | "RRC";
export type EligibilityStatus = "ELIGIBLE" | "NOT_ELIGIBLE" | "FLAG_REVIEW";
export type AccountType = "340B" | "GPO" | "WAC";
export type EncounterClass = "OP" | "ED" | "OBS" | "IP";
export type PayerType = "MEDICAID" | "COMMERCIAL" | "SELF_PAY" | "OTHER";

// Stable reason codes as specified
export type ReasonCode = 
  // Provider gates
  | "PROV_NPI_MISSING"
  | "PROV_ROLE_NOT_ALLOWED" 
  | "PROV_NOT_ACTIVE_ON_DOS"
  | "PROV_GRACE_EXPIRED"
  // Site gates
  | "SITE_NOT_REGISTERED_OPAIS"
  | "SITE_NOT_IN_COST_REPORT"
  | "SITE_SERVICE_LINE_EXCLUDED"
  // Encounter gates
  | "ENC_CLASS_NOT_ELIGIBLE"
  | "ENC_DATE_OUT_OF_LOOKBACK"
  | "MATCHING_FAILED"
  // Payer/Medicaid gates
  | "MEDICAID_CARVEOUT_STATE"
  | "MEDICAID_PAYER_EXCLUDED"
  | "MEDICAID_DUP_DISCOUNT_RISK"
  | "PAYER_EXCLUDED"
  // Manufacturer gates
  | "MFR_BLOCK_PRODUCT"
  | "MFR_BLOCK_CHANNEL"
  | "MFR_RESTRICTED_WINDOW"
  // Contract Pharmacy gates
  | "RXBE_NO_LINKED_ENCOUNTER"
  | "RXBE_LOOKBACK_EXCEEDED"
  | "RXBE_ORIGIN_EXCLUDED"
  // Orphan drug gates (RRC only)
  | "ORPHAN_INDICATION_NOT_SUPPORTED"
  | "ORPHAN_DOC_REQUIRED"
  // Account resolution
  | "GPO_PROHIBITED_OUTPATIENT"
  | "NO_ELIGIBLE_ACCOUNT_AVAILABLE"
  // Data validation
  | "DATA_MISSING_REQUIRED_FIELDS"
  | "NDC_NOT_IN_REFERENCE"
  | "NDC_INVALID_FORMAT";

// Core data structures
export interface Claim {
  claimId: string;
  ndc: string;
  fillDate: string; // ISO date
  quantity: number;
  daysSupply: number;
  encounterClass: EncounterClass;
  npi?: string;
  mrn?: string;
  encounterId?: string;
  rxId?: string;
  deptId?: string;
  visitAccount?: string;
  orderingNPI?: string;
  siteId?: string;
  payerType?: PayerType;
  payerId?: string;
  medicaidId?: string;
  modifiers?: string[];
  diagnosisCodes?: string[];
  originationType?: string; // for RxBE
  [key: string]: unknown; // Allow additional fields
}

export interface Provider {
  npi: string;
  role: string;
  employed: boolean;
  contracted: boolean;
  activeStartDate: string;
  activeEndDate?: string;
  terminationDate?: string;
  graceDays: number;
  sites: string[];
}

export interface Site {
  siteId: string;
  registered: boolean;
  withinFourWalls: boolean;
  childHospital: boolean;
  serviceLines: string[];
  inCostReport: boolean;
}

export interface Encounter {
  encounterId: string;
  mrn: string;
  encounterDate: string;
  encounterClass: EncounterClass;
  npi: string;
  siteId: string;
  deptId?: string;
  visitAccount?: string;
  diagnosisCodes?: string[];
  serviceLines?: string[];
}

export interface PayerConfig {
  payerId: string;
  payerType: PayerType;
  excluded: boolean;
  stateCarveOut: boolean;
  duplicateDiscountRisk: boolean;
  lookbackDays?: number;
}

export interface ManufacturerBlock {
  manufacturerId: string;
  productBlocks: string[]; // NDCs or patterns
  channelBlocks: string[];
  restrictedWindows: {
    startDate: string;
    endDate: string;
    reason: string;
  }[];
}

export interface OrphanDrugRule {
  listType: "NDC11" | "NDC";
  orphanNDCs: string[];
  allowIfNonOrphanIndication: boolean;
  dxLinkRequired: boolean;
  qualifyingDiagnosisCodes: string[];
}

export interface AccountConfig {
  has340B: boolean;
  hasGPO: boolean;
  hasWAC: boolean;
  defaultInpatient: AccountType;
  defaultOutpatient: AccountType;
}

// Rule configuration for each covered entity type
export interface RuleConfig {
  designation: CoveredEntityDesignation;
  
  // GPO prohibition rules
  gpoProhibitionOutpatient: boolean;
  gpoProhibitionInpatient: boolean;
  
  // Orphan drug rules (RRC only)
  orphanDrugRule?: OrphanDrugRule;
  
  // Default account resolution
  accountConfig: AccountConfig;
  
  // Lookback configuration
  lookbackDaysEncounterToFill: number;
  
  // Gate configurations
  providerGates: {
    requireNPI: boolean;
    checkRole: boolean;
    checkActiveStatus: boolean;
    enforcementGraceDays: number;
  };
  
  siteGates: {
    requireRegistration: boolean;
    requireFourWalls: boolean;
    allowChildHospital: boolean;
    requireServiceLine: boolean;
    requireCostReport: boolean;
  };
  
  encounterGates: {
    allowedClasses: EncounterClass[];
    requireMatching: boolean;
  };
  
  payerGates: {
    enforceStateCarveOut: boolean;
    enforcePayerExclusions: boolean;
    enforceDuplicateDiscountGuard: boolean;
  };
  
  manufacturerGates: {
    enforceProductBlocks: boolean;
    enforceChannelBlocks: boolean;
    enforceRestrictedWindows: boolean;
  };
  
  contractPharmacyGates: {
    requireLinkedEncounter: boolean;
    enforceLookbackDays: boolean;
    enforceOriginationTypes: boolean;
    allowedOriginationTypes: string[];
  };
}

// Complete rule set with reference data
export interface RuleSet {
  config: RuleConfig;
  providers: Provider[];
  sites: Site[];
  encounters: Encounter[];
  payers: PayerConfig[];
  manufacturerBlocks: ManufacturerBlock[];
  orphanNDCs?: string[]; // for RRC
  referenceNDCs: string[]; // valid NDCs in system
  stateCarveOutStates: string[];
}

// Evaluation results
export interface TraceStep {
  gate: string;
  passed: boolean;
  reason?: string;
  details?: unknown;
}

export interface EvaluationResult {
  claimId: string;
  status: EligibilityStatus;
  primaryReason?: ReasonCode;
  reasonCodes: ReasonCode[];
  resolvedAccount: AccountType;
  trace?: TraceStep[];
  evaluatedAt: string;
}

export interface BatchResult {
  results: EvaluationResult[];
  summary: {
    total: number;
    eligible: number;
    notEligible: number;
    flagReview: number;
    byAccount: Record<AccountType, number>;
    byReason: Record<ReasonCode, number>;
  };
  processedAt: string;
}

export interface ScenarioComparison {
  current: BatchResult;
  draft: BatchResult;
  differences: {
    claimId: string;
    currentStatus: EligibilityStatus;
    draftStatus: EligibilityStatus;
    currentAccount: AccountType;
    draftAccount: AccountType;
    impact: "POSITIVE" | "NEGATIVE" | "NEUTRAL";
  }[];
  reasonHistogram: {
    reason: ReasonCode;
    currentCount: number;
    draftCount: number;
    delta: number;
  }[];
}

export interface RevenueDelta {
  eligibleCount: number;
  notEligibleCount: number;
  flagReviewCount: number;
  accountDistribution: Record<AccountType, number>;
  estimatedRevenueDelta: number;
  assumptions: string[];
}

// Preset configurations
export const DSH_PRESET: RuleConfig = {
  designation: "DSH",
  gpoProhibitionOutpatient: true,
  gpoProhibitionInpatient: false,
  accountConfig: {
    has340B: true,
    hasGPO: true,
    hasWAC: true,
    defaultInpatient: "GPO",
    defaultOutpatient: "340B"
  },
  lookbackDaysEncounterToFill: 30,
  providerGates: {
    requireNPI: true,
    checkRole: true,
    checkActiveStatus: true,
    enforcementGraceDays: 30
  },
  siteGates: {
    requireRegistration: true,
    requireFourWalls: true,
    allowChildHospital: true,
    requireServiceLine: true,
    requireCostReport: true
  },
  encounterGates: {
    allowedClasses: ["OP", "ED", "OBS"],
    requireMatching: true
  },
  payerGates: {
    enforceStateCarveOut: true,
    enforcePayerExclusions: true,
    enforceDuplicateDiscountGuard: true
  },
  manufacturerGates: {
    enforceProductBlocks: true,
    enforceChannelBlocks: true,
    enforceRestrictedWindows: true
  },
  contractPharmacyGates: {
    requireLinkedEncounter: true,
    enforceLookbackDays: true,
    enforceOriginationTypes: true,
    allowedOriginationTypes: ["LINKED_ENCOUNTER", "DIRECT_DISPENSE"]
  }
};

export const RRC_PRESET: RuleConfig = {
  designation: "RRC",
  gpoProhibitionOutpatient: false,
  gpoProhibitionInpatient: false,
  orphanDrugRule: {
    listType: "NDC11",
    orphanNDCs: [],
    allowIfNonOrphanIndication: true,
    dxLinkRequired: true,
    qualifyingDiagnosisCodes: []
  },
  accountConfig: {
    has340B: true,
    hasGPO: true,
    hasWAC: true,
    defaultInpatient: "GPO",
    defaultOutpatient: "340B"
  },
  lookbackDaysEncounterToFill: 30,
  providerGates: {
    requireNPI: true,
    checkRole: true,
    checkActiveStatus: true,
    enforcementGraceDays: 30
  },
  siteGates: {
    requireRegistration: true,
    requireFourWalls: true,
    allowChildHospital: true,
    requireServiceLine: true,
    requireCostReport: true
  },
  encounterGates: {
    allowedClasses: ["OP", "ED", "OBS"],
    requireMatching: true
  },
  payerGates: {
    enforceStateCarveOut: true,
    enforcePayerExclusions: true,
    enforceDuplicateDiscountGuard: true
  },
  manufacturerGates: {
    enforceProductBlocks: true,
    enforceChannelBlocks: true,
    enforceRestrictedWindows: true
  },
  contractPharmacyGates: {
    requireLinkedEncounter: true,
    enforceLookbackDays: true,
    enforceOriginationTypes: true,
    allowedOriginationTypes: ["LINKED_ENCOUNTER", "DIRECT_DISPENSE"]
  }
};
