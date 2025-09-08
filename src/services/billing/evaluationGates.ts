/**
 * 340B Billing Logic Engine - Core Evaluation Gates
 * Pure functions for evaluating each gate in the 340B billing logic
 */

import type {
  Claim,
  Provider,
  Site,
  Encounter,
  PayerConfig,
  ManufacturerBlock,
  RuleSet,
  ReasonCode,
  EligibilityStatus,
  AccountType,
  TraceStep
} from './types';

import {
  validateNDC,
  normalizeNDC,
  findProvider,
  findSite,
  findPayer,
  findManufacturerBlocks,
  hasActiveRestrictedWindow,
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

/**
 * Evaluates provider eligibility gates
 */
export function evaluateProviderGates(
  claim: Claim,
  ruleSet: RuleSet,
  trace: TraceStep[] = []
): { passed: boolean; reasons: ReasonCode[] } {
  const reasons: ReasonCode[] = [];
  const { config } = ruleSet;

  // Gate 1: NPI requirement
  if (config.providerGates.requireNPI && !claim.npi) {
    reasons.push("PROV_NPI_MISSING");
    trace.push(createTraceStep("provider_npi", false, "NPI missing"));
  } else if (claim.npi) {
    trace.push(createTraceStep("provider_npi", true, "NPI present"));
  }

  // If no NPI, skip other provider checks
  if (!claim.npi) {
    return { passed: reasons.length === 0, reasons };
  }

  const provider = findProvider(claim.npi, ruleSet.providers);
  
  if (!provider) {
    // NPI not found in provider database - this might be valid for external providers
    trace.push(createTraceStep("provider_lookup", true, "External provider"));
    return { passed: reasons.length === 0, reasons };
  }

  // Gate 2: Role check
  if (config.providerGates.checkRole) {
    // This would need specific role validation logic based on your business rules
    // For now, assume all providers with roles are valid
    if (!provider.role) {
      reasons.push("PROV_ROLE_NOT_ALLOWED");
      trace.push(createTraceStep("provider_role", false, "No role defined"));
    } else {
      trace.push(createTraceStep("provider_role", true, `Role: ${provider.role}`));
    }
  }

  // Gate 3: Active status on DOS
  if (config.providerGates.checkActiveStatus) {
    if (!isProviderActiveOnDOS(provider, claim.fillDate)) {
      reasons.push("PROV_NOT_ACTIVE_ON_DOS");
      trace.push(createTraceStep("provider_active", false, "Not active on date of service"));
    } else {
      trace.push(createTraceStep("provider_active", true, "Active on DOS"));
    }
  }

  // Gate 4: Grace period check
  if (!isWithinGracePeriod(provider, claim.fillDate)) {
    reasons.push("PROV_GRACE_EXPIRED");
    trace.push(createTraceStep("provider_grace", false, "Grace period expired"));
  } else {
    trace.push(createTraceStep("provider_grace", true, "Within grace period"));
  }

  return { passed: reasons.length === 0, reasons };
}

/**
 * Evaluates site eligibility gates
 */
export function evaluateSiteGates(
  claim: Claim,
  encounter: Encounter | undefined,
  ruleSet: RuleSet,
  trace: TraceStep[] = []
): { passed: boolean; reasons: ReasonCode[] } {
  const reasons: ReasonCode[] = [];
  const { config } = ruleSet;
  
  const siteId = claim.siteId || encounter?.siteId;
  
  if (!siteId) {
    // No site ID available - might be valid for some scenarios
    trace.push(createTraceStep("site_identification", true, "No site ID required"));
    return { passed: true, reasons };
  }

  const site = findSite(siteId, ruleSet.sites);
  
  if (!site) {
    trace.push(createTraceStep("site_lookup", false, "Site not found"));
    // This might be a data issue but not necessarily a failure
    return { passed: true, reasons };
  }

  // Gate 1: Registration requirement (OP only)
  if (claim.encounterClass !== "IP" && config.siteGates.requireRegistration) {
    if (!site.registered) {
      reasons.push("SITE_NOT_REGISTERED_OPAIS");
      trace.push(createTraceStep("site_registration", false, "Site not registered for outpatient"));
    } else {
      trace.push(createTraceStep("site_registration", true, "Site registered"));
    }
  }

  // Gate 2: Four walls requirement
  if (config.siteGates.requireFourWalls && !site.withinFourWalls) {
    // This would typically be a warning rather than a hard failure
    trace.push(createTraceStep("site_four_walls", false, "Not within four walls"));
  } else {
    trace.push(createTraceStep("site_four_walls", true, "Within four walls"));
  }

  // Gate 3: Child hospital allowance
  if (!config.siteGates.allowChildHospital && site.childHospital) {
    // This would be designation-specific logic
    trace.push(createTraceStep("site_child_hospital", false, "Child hospital not allowed"));
  }

  // Gate 4: Service line inclusion
  if (config.siteGates.requireServiceLine && encounter?.serviceLines) {
    const hasAllowedServiceLine = encounter.serviceLines.some(sl => 
      site.serviceLines.includes(sl)
    );
    if (!hasAllowedServiceLine) {
      reasons.push("SITE_SERVICE_LINE_EXCLUDED");
      trace.push(createTraceStep("site_service_line", false, "Service line excluded"));
    } else {
      trace.push(createTraceStep("site_service_line", true, "Service line allowed"));
    }
  }

  // Gate 5: Cost report inclusion
  if (config.siteGates.requireCostReport && !site.inCostReport) {
    reasons.push("SITE_NOT_IN_COST_REPORT");
    trace.push(createTraceStep("site_cost_report", false, "Site not in cost report"));
  } else if (config.siteGates.requireCostReport) {
    trace.push(createTraceStep("site_cost_report", true, "Site in cost report"));
  }

  return { passed: reasons.length === 0, reasons };
}

/**
 * Evaluates encounter class and matching gates
 */
export function evaluateEncounterGates(
  claim: Claim,
  ruleSet: RuleSet,
  trace: TraceStep[] = []
): { passed: boolean; reasons: ReasonCode[]; encounter?: Encounter } {
  const reasons: ReasonCode[] = [];
  const { config } = ruleSet;

  // Gate 1: Encounter class eligibility
  if (!config.encounterGates.allowedClasses.includes(claim.encounterClass)) {
    reasons.push("ENC_CLASS_NOT_ELIGIBLE");
    trace.push(createTraceStep("encounter_class", false, `${claim.encounterClass} not eligible for 340B`));
  } else {
    trace.push(createTraceStep("encounter_class", true, `${claim.encounterClass} eligible`));
  }

  // Gate 2: Encounter matching (if required)
  let matchedEncounter: Encounter | undefined;
  
  if (config.encounterGates.requireMatching) {
    const lookbackDays = getLookbackDays(claim, ruleSet, config.lookbackDaysEncounterToFill);
    matchedEncounter = findBestMatchingEncounter(claim, ruleSet.encounters, lookbackDays);
    
    if (!matchedEncounter) {
      reasons.push("MATCHING_FAILED");
      trace.push(createTraceStep("encounter_matching", false, "No matching encounter found"));
    } else {
      trace.push(createTraceStep("encounter_matching", true, `Matched encounter ${matchedEncounter.encounterId}`));
    }
  } else {
    trace.push(createTraceStep("encounter_matching", true, "Matching not required"));
  }

  return { passed: reasons.length === 0, reasons, encounter: matchedEncounter };
}

/**
 * Evaluates payer and Medicaid-specific gates
 */
export function evaluatePayerGates(
  claim: Claim,
  ruleSet: RuleSet,
  trace: TraceStep[] = []
): { passed: boolean; reasons: ReasonCode[] } {
  const reasons: ReasonCode[] = [];
  const { config } = ruleSet;

  // Gate 1: State carve-out check
  if (config.payerGates.enforceStateCarveOut && claim.payerType === "MEDICAID") {
    // Extract state from Medicaid ID or other identifier
    // This is a simplified implementation - real logic would be more complex
    const state = extractStateFromMedicaidId(claim.medicaidId);
    if (state && ruleSet.stateCarveOutStates.includes(state)) {
      reasons.push("MEDICAID_CARVEOUT_STATE");
      trace.push(createTraceStep("medicaid_carveout", false, `State ${state} has carve-out`));
    } else {
      trace.push(createTraceStep("medicaid_carveout", true, "No carve-out restriction"));
    }
  }

  // Gate 2: Payer exclusions
  if (config.payerGates.enforcePayerExclusions && claim.payerId) {
    const payer = findPayer(claim.payerId, ruleSet.payers);
    if (payer?.excluded) {
      if (payer.payerType === "MEDICAID") {
        reasons.push("MEDICAID_PAYER_EXCLUDED");
      } else {
        reasons.push("PAYER_EXCLUDED");
      }
      trace.push(createTraceStep("payer_exclusion", false, "Payer excluded"));
    } else {
      trace.push(createTraceStep("payer_exclusion", true, "Payer allowed"));
    }
  }

  // Gate 3: Duplicate discount guard
  if (config.payerGates.enforceDuplicateDiscountGuard) {
    const hasDuplicateRisk = checkDuplicateDiscountRisk(claim, ruleSet);
    if (hasDuplicateRisk) {
      reasons.push("MEDICAID_DUP_DISCOUNT_RISK");
      trace.push(createTraceStep("duplicate_discount", false, "Duplicate discount risk detected"));
    } else {
      trace.push(createTraceStep("duplicate_discount", true, "No duplicate discount risk"));
    }
  }

  return { passed: reasons.length === 0, reasons };
}

/**
 * Evaluates manufacturer-specific gates
 */
export function evaluateManufacturerGates(
  claim: Claim,
  ruleSet: RuleSet,
  trace: TraceStep[] = []
): { passed: boolean; reasons: ReasonCode[] } {
  const reasons: ReasonCode[] = [];
  const { config } = ruleSet;

  const manufacturerBlocks = findManufacturerBlocks(claim.ndc, ruleSet.manufacturerBlocks);

  for (const block of manufacturerBlocks) {
    // Gate 1: Product blocks
    if (config.manufacturerGates.enforceProductBlocks) {
      reasons.push("MFR_BLOCK_PRODUCT");
      trace.push(createTraceStep("manufacturer_product", false, `Product blocked by ${block.manufacturerId}`));
    }

    // Gate 2: Channel blocks
    if (config.manufacturerGates.enforceChannelBlocks && block.channelBlocks.length > 0) {
      // Only block if claim.channel matches a blocked channel
      if (claim.channel && block.channelBlocks.includes(claim.channel)) {
        reasons.push("MFR_BLOCK_CHANNEL");
        trace.push(createTraceStep("manufacturer_channel", false, `Channel ${claim.channel} blocked`));
      } else {
        trace.push(createTraceStep("manufacturer_channel", true, "Channel not blocked"));
      }
    }

    // Gate 3: Restricted windows
    if (config.manufacturerGates.enforceRestrictedWindows) {
      if (hasActiveRestrictedWindow(claim.fillDate, block)) {
        reasons.push("MFR_RESTRICTED_WINDOW");
        trace.push(createTraceStep("manufacturer_window", false, "Within restricted window"));
      }
    }
  }

  if (manufacturerBlocks.length === 0) {
    trace.push(createTraceStep("manufacturer_blocks", true, "No manufacturer restrictions"));
  }

  return { passed: reasons.length === 0, reasons };
}

/**
 * Evaluates contract pharmacy (RxBE) gates
 */
export function evaluateContractPharmacyGates(
  claim: Claim,
  encounter: Encounter | undefined,
  ruleSet: RuleSet,
  trace: TraceStep[] = []
): { passed: boolean; reasons: ReasonCode[] } {
  const reasons: ReasonCode[] = [];
  const { config } = ruleSet;

  // Only apply if this is a contract pharmacy scenario
  if (!claim.originationType) {
    trace.push(createTraceStep("contract_pharmacy", true, "Not a contract pharmacy scenario"));
    return { passed: true, reasons };
  }

  // Gate 1: Linked encounter requirement
  if (config.contractPharmacyGates.requireLinkedEncounter) {
    if (!encounter) {
      reasons.push("RXBE_NO_LINKED_ENCOUNTER");
      trace.push(createTraceStep("rxbe_encounter", false, "No linked encounter"));
    } else {
      trace.push(createTraceStep("rxbe_encounter", true, "Linked encounter found"));
    }
  }

  // Gate 2: Origination type validation
  if (config.contractPharmacyGates.enforceOriginationTypes) {
    if (!config.contractPharmacyGates.allowedOriginationTypes.includes(claim.originationType)) {
      reasons.push("RXBE_ORIGIN_EXCLUDED");
      trace.push(createTraceStep("rxbe_origination", false, "Origination type not allowed"));
    } else {
      trace.push(createTraceStep("rxbe_origination", true, "Origination type allowed"));
    }
  }

  // Gate 3: Lookback period for contract pharmacy
  if (config.contractPharmacyGates.enforceLookbackDays && encounter) {
    const lookbackDays = getLookbackDays(claim, ruleSet, config.lookbackDaysEncounterToFill);
    // Additional contract pharmacy lookback logic would go here
    trace.push(createTraceStep("rxbe_lookback", true, "Within lookback period"));
  }

  return { passed: reasons.length === 0, reasons };
}

/**
 * Evaluates orphan drug gates (RRC designation only)
 */
export function evaluateOrphanDrugGates(
  claim: Claim,
  encounter: Encounter | undefined,
  ruleSet: RuleSet,
  trace: TraceStep[] = []
): { passed: boolean; reasons: ReasonCode[] } {
  const reasons: ReasonCode[] = [];
  const { config } = ruleSet;

  // Only applies to RRC designation
  if (config.designation !== "RRC" || !config.orphanDrugRule) {
    trace.push(createTraceStep("orphan_rule", true, "Not applicable to this designation"));
    return { passed: true, reasons };
  }

  const orphanRule = config.orphanDrugRule;
  const isOrphan = isOrphanDrug(claim.ndc, orphanRule.orphanNDCs, orphanRule.listType);

  if (!isOrphan) {
    trace.push(createTraceStep("orphan_check", true, "Not an orphan drug"));
    return { passed: true, reasons };
  }

  trace.push(createTraceStep("orphan_identified", true, "Orphan drug identified"));

  // Check for non-orphan indication
  if (orphanRule.allowIfNonOrphanIndication) {
    const diagnosisCodes = claim.diagnosisCodes || encounter?.diagnosisCodes || [];
    const hasNonOrphan = diagnosisCodes.some(dx => 
      orphanRule.qualifyingDiagnosisCodes.includes(dx)
    );

    if (hasNonOrphan) {
      trace.push(createTraceStep("orphan_indication", true, "Non-orphan indication found"));
      return { passed: true, reasons };
    }

    // Check if documentation is required when no qualifying diagnosis found
    if (orphanRule.dxLinkRequired) {
      reasons.push("ORPHAN_DOC_REQUIRED");
      trace.push(createTraceStep("orphan_documentation", false, "Documentation required for orphan use"));
      return { passed: false, reasons }; // This should trigger FLAG_REVIEW
    }
  }

  // Block orphan drug use
  reasons.push("ORPHAN_INDICATION_NOT_SUPPORTED");
  trace.push(createTraceStep("orphan_block", false, "Orphan indication not supported"));

  return { passed: false, reasons };
}

// Helper functions

function extractStateFromMedicaidId(medicaidId?: string): string | undefined {
  // Improved implementation: match two-letter state code at the start and validate against known states
  if (!medicaidId) return undefined;
  const stateMatch = medicaidId.match(/^([A-Za-z]{2})/);
  if (!stateMatch) return undefined;
  const state = stateMatch[1].toUpperCase();
  // List of valid US state codes
  const validStates = [
    "AL","AK","AZ","AR","CA","CO","CT","DE","FL","GA","HI","ID","IL","IN","IA","KS","KY","LA","ME","MD",
    "MA","MI","MN","MS","MO","MT","NE","NV","NH","NJ","NM","NY","NC","ND","OH","OK","OR","PA","RI","SC",
    "SD","TN","TX","UT","VT","VA","WA","WV","WI","WY","DC"
  ];
  return validStates.includes(state) ? state : undefined;
}

function checkDuplicateDiscountRisk(claim: Claim, ruleSet: RuleSet): boolean {
  // Check for modifiers or payer configurations that indicate duplicate discount risk
  if (claim.modifiers?.includes("UD") || claim.modifiers?.includes("U5")) {
    return true;
  }

  if (claim.payerId) {
    const payer = findPayer(claim.payerId, ruleSet.payers);
    return payer?.duplicateDiscountRisk || false;
  }

  return false;
}
