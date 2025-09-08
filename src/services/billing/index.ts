/**
 * 340B Billing Logic Engine - Main Entry Point
 * 
 * A comprehensive, designation-aware 340B billing logic engine that evaluates
 * pharmacy claims for eligibility and resolves appropriate billing accounts.
 * 
 * Features:
 * - Pure, deterministic functions
 * - Support for DSH and RRC covered entity designations
 * - Comprehensive evaluation gates (Provider, Site, Encounter, Payer, Manufacturer, etc.)
 * - Account resolution logic (340B, GPO, WAC)
 * - Batch processing capabilities
 * - Scenario comparison tools
 * - Revenue impact estimation
 * 
 * @author Mount Carmel 340B Platform
 * @version 1.0.0
 */

// Core types and configurations
export type {
  // Main types
  Claim,
  RuleSet,
  RuleConfig,
  EvaluationResult,
  BatchResult,
  ScenarioComparison,
  RevenueDelta,
  
  // Supporting types
  Provider,
  Site,
  Encounter,
  PayerConfig,
  ManufacturerBlock,
  OrphanDrugRule,
  AccountConfig,
  TraceStep,
  
  // Enums
  CoveredEntityDesignation,
  EligibilityStatus,
  AccountType,
  EncounterClass,
  PayerType,
  ReasonCode
} from './types';

// Preset configurations
export { DSH_PRESET, RRC_PRESET } from './types';

// Core engine functions
export {
  evaluateClaim,
  runBatch,
  compareScenarios,
  estimateRevenueDelta,
  resolveAccountForClaim
} from './billingEngine';

// Utility functions
export {
  validateNDC,
  normalizeNDC,
  toNDC11,
  daysBetween,
  isWithinLookback,
  findProvider,
  findSite,
  findPayer,
  findManufacturerBlocks,
  hasActiveRestrictedWindow,
  findMatchingEncounters,
  findBestMatchingEncounter,
  isProviderActiveOnDOS,
  isWithinGracePeriod,
  isOrphanDrug,
  hasNonOrphanIndication,
  validateClaimData,
  isValidNDC,
  getLookbackDays,
  createTraceStep
} from './utils';

// Individual gate evaluation functions (for testing and debugging)
export {
  evaluateProviderGates,
  evaluateSiteGates,
  evaluateEncounterGates,
  evaluatePayerGates,
  evaluateManufacturerGates,
  evaluateContractPharmacyGates,
  evaluateOrphanDrugGates
} from './evaluationGates';

/**
 * Quick start example:
 * 
 * ```typescript
 * import { evaluateClaim, runBatch, DSH_PRESET, RRC_PRESET } from './billing';
 * 
 * // Create a rule set
 * const dshRules: RuleSet = {
 *   config: DSH_PRESET,
 *   providers: [...],
 *   sites: [...],
 *   encounters: [...],
 *   payers: [...],
 *   manufacturerBlocks: [...],
 *   referenceNDCs: [...],
 *   stateCarveOutStates: ["TX", "CA"]
 * };
 * 
 * // Evaluate a single claim
 * const result = evaluateClaim(claim, dshRules, true); // include trace
 * 
 * // Process multiple claims
 * const batchResults = runBatch(claims, dshRules);
 * 
 * // Compare scenarios
 * const comparison = compareScenarios(currentRules, draftRules, claims);
 * ```
 */

// Version and metadata
export const VERSION = "1.0.0";
export const ENGINE_NAME = "Eagle Eye 340B Billing Logic Engine";
export const SUPPORTED_DESIGNATIONS = ["DSH", "RRC"] as const;

/**
 * Engine capabilities and compliance
 */
export const ENGINE_CAPABILITIES = {
  designations: ["DSH", "RRC"],
  evaluationGates: [
    "Provider Eligibility",
    "Site Registration & Four Walls",
    "Encounter Class & Matching", 
    "Payer & Medicaid Rules",
    "Manufacturer Restrictions",
    "Contract Pharmacy (RxBE)",
    "Orphan Drug Rules (RRC)"
  ],
  accountTypes: ["340B", "GPO", "WAC"],
  features: [
    "Pure deterministic functions",
    "Comprehensive tracing",
    "Batch processing",
    "Scenario comparison",
    "Revenue impact estimation",
    "Lookback period configuration",
    "Flexible rule configuration"
  ]
} as const;

/**
 * Standard reason codes for consistent reporting
 */
export const REASON_CODE_DESCRIPTIONS = {
  // Provider gates
  "PROV_NPI_MISSING": "Provider NPI is missing or invalid",
  "PROV_ROLE_NOT_ALLOWED": "Provider role is not allowed for 340B",
  "PROV_NOT_ACTIVE_ON_DOS": "Provider was not active on date of service",
  "PROV_GRACE_EXPIRED": "Provider termination grace period has expired",
  
  // Site gates  
  "SITE_NOT_REGISTERED_OPAIS": "Site is not registered for outpatient 340B",
  "SITE_NOT_IN_COST_REPORT": "Site is not included in cost report",
  "SITE_SERVICE_LINE_EXCLUDED": "Service line is excluded from 340B",
  
  // Encounter gates
  "ENC_CLASS_NOT_ELIGIBLE": "Encounter class is not eligible for 340B",
  "ENC_DATE_OUT_OF_LOOKBACK": "Encounter date is outside lookback period",
  "MATCHING_FAILED": "No qualifying encounter found for claim",
  
  // Payer/Medicaid gates
  "MEDICAID_CARVEOUT_STATE": "State has Medicaid carve-out policy",
  "MEDICAID_PAYER_EXCLUDED": "Medicaid payer is excluded from 340B",
  "MEDICAID_DUP_DISCOUNT_RISK": "Risk of duplicate Medicaid discount",
  "PAYER_EXCLUDED": "Payer is excluded from 340B program",
  
  // Manufacturer gates
  "MFR_BLOCK_PRODUCT": "Manufacturer has blocked this product",
  "MFR_BLOCK_CHANNEL": "Manufacturer has blocked this channel",
  "MFR_RESTRICTED_WINDOW": "Product is in manufacturer restricted window",
  
  // Contract Pharmacy gates
  "RXBE_NO_LINKED_ENCOUNTER": "No linked encounter found for contract pharmacy",
  "RXBE_LOOKBACK_EXCEEDED": "Contract pharmacy lookback period exceeded", 
  "RXBE_ORIGIN_EXCLUDED": "Contract pharmacy origination type not allowed",
  
  // Orphan drug gates (RRC)
  "ORPHAN_INDICATION_NOT_SUPPORTED": "Orphan drug indication not supported",
  "ORPHAN_DOC_REQUIRED": "Documentation required for orphan drug use",
  
  // Account resolution
  "GPO_PROHIBITED_OUTPATIENT": "GPO prohibited for outpatient (DSH)",
  "NO_ELIGIBLE_ACCOUNT_AVAILABLE": "No eligible billing account available",
  
  // Data validation
  "DATA_MISSING_REQUIRED_FIELDS": "Required claim data fields are missing",
  "NDC_NOT_IN_REFERENCE": "NDC not found in reference data",
  "NDC_INVALID_FORMAT": "NDC format is invalid"
} as const;
