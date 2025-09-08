/*
 * 340B Billing Logic Engine - Main Engine
 * Core functions for claim evaluation and account resolution
 */

// Baseline value per claim unit for revenue estimation
const CLAIM_VALUE_BASELINE = 100;

import type {
  Claim,
  RuleSet,
  EvaluationResult,
  BatchResult,
  ScenarioComparison,
  RevenueDelta,
  EligibilityStatus,
  AccountType,
  ReasonCode,
  TraceStep
} from './types';

import {
  validateClaimData,
  isValidNDC,
  normalizeNDC
} from './utils';

import {
  evaluateProviderGates,
  evaluateSiteGates,
  evaluateEncounterGates,
  evaluatePayerGates,
  evaluateManufacturerGates,
  evaluateContractPharmacyGates,
  evaluateOrphanDrugGates
} from './evaluationGates';

/**
 * Resolves the appropriate account for a claim based on eligibility and rules
 */
export function resolveAccountForClaim(
  claim: Claim,
  rules: RuleSet,
  isEligible: boolean = true,
  reasonCodes: ReasonCode[] = []
): { account: AccountType; reasonCodes: ReasonCode[] } {
  const { config } = rules;
  const additionalReasons: ReasonCode[] = [...reasonCodes];

  // If eligible for 340B and no blocking reasons
  if (isEligible && !hasBlockingReasons(reasonCodes)) {
    return { account: "340B", reasonCodes: additionalReasons };
  }

  // Account resolution based on designation and encounter class
  const { designation } = config;
  const { encounterClass } = claim;

  // Inpatient defaults to GPO (if available)
  if (encounterClass === "IP") {
    if (config.accountConfig.hasGPO) {
      return { account: "GPO", reasonCodes: additionalReasons };
    } else if (config.accountConfig.hasWAC) {
      return { account: "WAC", reasonCodes: additionalReasons };
    } else {
      additionalReasons.push("NO_ELIGIBLE_ACCOUNT_AVAILABLE");
      return { account: "WAC", reasonCodes: additionalReasons };
    }
  }

  // Outpatient account resolution
  const hasGPOProhibition = config.gpoProhibitionOutpatient;
  const hasOrphanBlock = reasonCodes.includes("ORPHAN_INDICATION_NOT_SUPPORTED");
  const hasManufacturerBlock = reasonCodes.some(r => 
    r.startsWith("MFR_BLOCK") || r === "MFR_RESTRICTED_WINDOW"
  );

  // DSH outpatient with GPO prohibition
  if (designation === "DSH" && hasGPOProhibition) {
    if (hasManufacturerBlock) {
      additionalReasons.push("GPO_PROHIBITED_OUTPATIENT");
      if (config.accountConfig.hasWAC) {
        return { account: "WAC", reasonCodes: additionalReasons };
      } else {
        additionalReasons.push("NO_ELIGIBLE_ACCOUNT_AVAILABLE");
        return { account: "WAC", reasonCodes: additionalReasons };
      }
    }
  }

  // RRC can route to GPO unless prohibited
  if (designation === "RRC") {
    if (hasOrphanBlock || hasManufacturerBlock) {
      // Try GPO first, then WAC
      if (config.accountConfig.hasGPO) {
        return { account: "GPO", reasonCodes: additionalReasons };
      } else if (config.accountConfig.hasWAC) {
        return { account: "WAC", reasonCodes: additionalReasons };
      }
    }
  }

  // Default resolution
  if (config.accountConfig.hasWAC) {
    return { account: "WAC", reasonCodes: additionalReasons };
  } else if (config.accountConfig.hasGPO) {
    return { account: "GPO", reasonCodes: additionalReasons };
  } else {
    additionalReasons.push("NO_ELIGIBLE_ACCOUNT_AVAILABLE");
    return { account: "WAC", reasonCodes: additionalReasons };
  }
}

/**
 * Evaluates a single claim against the rule set
 */
export function evaluateClaim(
  claim: Claim,
  rules: RuleSet,
  includeTrace: boolean = false
): EvaluationResult {
  const trace: TraceStep[] = [];
  const allReasons: ReasonCode[] = [];
  let primaryReason: ReasonCode | undefined;
  let status: EligibilityStatus = "ELIGIBLE";

  // Step 1: Data validation
  const dataValidationErrors = validateClaimData(claim);
  if (dataValidationErrors.length > 0) {
    allReasons.push(...dataValidationErrors);
    primaryReason = dataValidationErrors[0];
    status = "NOT_ELIGIBLE";
    trace.push({ gate: "data_validation", passed: false, reason: "Data validation failed" });
  } else {
    trace.push({ gate: "data_validation", passed: true });
  }

  // Step 2: NDC reference check
  if (!isValidNDC(claim.ndc, rules.referenceNDCs)) {
    allReasons.push("NDC_NOT_IN_REFERENCE");
    if (!primaryReason) {
      primaryReason = "NDC_NOT_IN_REFERENCE";
      status = "NOT_ELIGIBLE";
    }
    trace.push({ gate: "ndc_reference", passed: false, reason: "NDC not in reference data" });
  } else {
    trace.push({ gate: "ndc_reference", passed: true });
  }

  // Step 3: Provider gates
  const providerResult = evaluateProviderGates(claim, rules, trace);
  if (!providerResult.passed) {
    allReasons.push(...providerResult.reasons);
    if (!primaryReason) {
      primaryReason = providerResult.reasons[0];
      status = "NOT_ELIGIBLE";
    }
  }

  // Step 4: Encounter gates (also returns matched encounter for subsequent gates)
  const encounterResult = evaluateEncounterGates(claim, rules, trace);
  if (!encounterResult.passed) {
    allReasons.push(...encounterResult.reasons);
    if (!primaryReason) {
      primaryReason = encounterResult.reasons[0];
      // Encounter class ineligibility for IP should still resolve account
      if (encounterResult.reasons.includes("ENC_CLASS_NOT_ELIGIBLE") && claim.encounterClass === "IP") {
        status = "NOT_ELIGIBLE"; // But continue to resolve account
      } else {
        status = "NOT_ELIGIBLE";
      }
    }
  }

  // Step 5: Site gates
  const siteResult = evaluateSiteGates(claim, encounterResult.encounter, rules, trace);
  if (!siteResult.passed) {
    allReasons.push(...siteResult.reasons);
    if (!primaryReason) {
      primaryReason = siteResult.reasons[0];
      status = "NOT_ELIGIBLE";
    }
  }

  // Step 6: Payer gates
  const payerResult = evaluatePayerGates(claim, rules, trace);
  if (!payerResult.passed) {
    allReasons.push(...payerResult.reasons);
    if (!primaryReason) {
      primaryReason = payerResult.reasons[0];
      status = "NOT_ELIGIBLE";
    }
  }

  // Step 7: Manufacturer gates
  const manufacturerResult = evaluateManufacturerGates(claim, rules, trace);
  if (!manufacturerResult.passed) {
    allReasons.push(...manufacturerResult.reasons);
    if (!primaryReason) {
      primaryReason = manufacturerResult.reasons[0];
      status = "NOT_ELIGIBLE";
    }
  }

  // Step 8: Contract pharmacy gates
  const contractPharmacyResult = evaluateContractPharmacyGates(claim, encounterResult.encounter, rules, trace);
  if (!contractPharmacyResult.passed) {
    allReasons.push(...contractPharmacyResult.reasons);
    if (!primaryReason) {
      primaryReason = contractPharmacyResult.reasons[0];
      status = "NOT_ELIGIBLE";
    }
  }

  // Step 9: Orphan drug gates (RRC only)
  const orphanResult = evaluateOrphanDrugGates(claim, encounterResult.encounter, rules, trace);
  if (!orphanResult.passed) {
    allReasons.push(...orphanResult.reasons);
    if (!primaryReason) {
      primaryReason = orphanResult.reasons[0];
      // Orphan documentation requirement should flag for review
      if (orphanResult.reasons.includes("ORPHAN_DOC_REQUIRED")) {
        status = "FLAG_REVIEW";
      } else {
        status = "NOT_ELIGIBLE";
      }
    }
  }

  // Step 10: Account resolution
  const isEligible = status === "ELIGIBLE";
  const accountResult = resolveAccountForClaim(claim, rules, isEligible, allReasons);
  
  // Add any additional reasons from account resolution
  allReasons.push(...accountResult.reasonCodes.filter(r => !allReasons.includes(r)));

  return {
    claimId: claim.claimId,
    status,
    primaryReason,
    reasonCodes: allReasons,
    resolvedAccount: accountResult.account,
    ...(includeTrace && { trace }),
    evaluatedAt: new Date().toISOString()
  };
}

/**
 * Processes a batch of claims
 */
export function runBatch(
  claims: Claim[],
  rules: RuleSet,
  includeTrace: boolean = false
): BatchResult {
  const results: EvaluationResult[] = [];
  
  for (const claim of claims) {
    try {
      const result = evaluateClaim(claim, rules, includeTrace);
      results.push(result);
    } catch (error) {
      // Log the actual error for debugging
      console.error(`Error evaluating claim ${claim.claimId}:`, error);
      // Handle evaluation errors gracefully
      results.push({
        claimId: claim.claimId,
        status: "NOT_ELIGIBLE",
        primaryReason: "DATA_MISSING_REQUIRED_FIELDS",
        reasonCodes: ["DATA_MISSING_REQUIRED_FIELDS"],
        resolvedAccount: "WAC",
        evaluatedAt: new Date().toISOString()
      });
    }
  }

  // Generate summary statistics
  const summary = generateBatchSummary(results);

  return {
    results,
    summary,
    processedAt: new Date().toISOString()
  };
}

/**
 * Compares two rule scenarios
 */
export function compareScenarios(
  currentRules: RuleSet,
  draftRules: RuleSet,
  claims: Claim[]
): ScenarioComparison {
  const currentResults = runBatch(claims, currentRules);
  const draftResults = runBatch(claims, draftRules);

  const differences: ScenarioComparison['differences'] = [];
  const reasonCounts: Record<string, { current: number; draft: number }> = {};

  // Compare results claim by claim
  for (let i = 0; i < claims.length; i++) {
    const current = currentResults.results[i];
    const draft = draftResults.results[i];

    if (current.status !== draft.status || current.resolvedAccount !== draft.resolvedAccount) {
      differences.push({
        claimId: current.claimId,
        currentStatus: current.status,
        draftStatus: draft.status,
        currentAccount: current.resolvedAccount,
        draftAccount: draft.resolvedAccount,
        impact: determineImpact(current, draft)
      });
    }

    // Count reasons
    current.reasonCodes.forEach(reason => {
      if (!reasonCounts[reason]) reasonCounts[reason] = { current: 0, draft: 0 };
      reasonCounts[reason].current++;
    });

    draft.reasonCodes.forEach(reason => {
      if (!reasonCounts[reason]) reasonCounts[reason] = { current: 0, draft: 0 };
      reasonCounts[reason].draft++;
    });
  }

  const reasonHistogram = Object.entries(reasonCounts).map(([reason, counts]) => ({
    reason: reason as ReasonCode,
    currentCount: counts.current,
    draftCount: counts.draft,
    delta: counts.draft - counts.current
  }));

  return {
    current: currentResults,
    draft: draftResults,
    differences,
    reasonHistogram
  };
}

/**
 * Estimates revenue impact of evaluation results
 */
export function estimateRevenueDelta(
  results: EvaluationResult[],
  claims: Claim[],
  pricingAssumptions: Record<string, number> = {}
): RevenueDelta {
  const defaultPricing = {
    "340B_DISCOUNT": 0.23, // Average 340B discount
    "GPO_DISCOUNT": 0.15,  // Average GPO discount
    "WAC_BASELINE": 1.0    // WAC as baseline
  };

  const pricing = { ...defaultPricing, ...pricingAssumptions };

  let eligibleCount = 0;
  let notEligibleCount = 0;
  let flagReviewCount = 0;
  const accountDistribution: Record<AccountType, number> = { "340B": 0, "GPO": 0, "WAC": 0 };

  let estimatedDelta = 0;

  for (let i = 0; i < results.length; i++) {
    const result = results[i];
    const claim = claims[i];

    // Count by status
    switch (result.status) {
      case "ELIGIBLE":
        eligibleCount++;
        break;
      case "NOT_ELIGIBLE":
        notEligibleCount++;
        break;
      case "FLAG_REVIEW":
        flagReviewCount++;
        break;
    }

    // Count by account
    accountDistribution[result.resolvedAccount]++;

    // Estimate revenue impact (simplified calculation)
    const claimValue = (claim.quantity || 1) * CLAIM_VALUE_BASELINE; // Use named constant for baseline
    
    switch (result.resolvedAccount) {
      case "340B":
        estimatedDelta += claimValue * pricing["340B_DISCOUNT"];
        break;
      case "GPO":
        estimatedDelta += claimValue * pricing["GPO_DISCOUNT"];
        break;
      case "WAC":
        // No discount
        break;
    }
  }

  return {
    eligibleCount,
    notEligibleCount,
    flagReviewCount,
    accountDistribution,
    estimatedRevenueDelta: estimatedDelta,
    assumptions: [
      "Revenue estimates are based on assumed pricing discounts",
      "Actual savings may vary based on contract terms",
      "340B discount assumed at 23% average",
      "GPO discount assumed at 15% average"
    ]
  };
}

// Helper functions

function hasBlockingReasons(reasons: ReasonCode[]): boolean {
  const blockingReasons = [
    "PROV_NPI_MISSING",
    "SITE_NOT_REGISTERED_OPAIS",
    "ENC_CLASS_NOT_ELIGIBLE",
    "MEDICAID_CARVEOUT_STATE",
    "MFR_BLOCK_PRODUCT",
    "ORPHAN_INDICATION_NOT_SUPPORTED"
  ];
  
  return reasons.some(reason => blockingReasons.includes(reason));
}

function generateBatchSummary(results: EvaluationResult[]): BatchResult['summary'] {
  const summary = {
    total: results.length,
    eligible: 0,
    notEligible: 0,
    flagReview: 0,
    byAccount: { "340B": 0, "GPO": 0, "WAC": 0 } as Record<AccountType, number>,
    byReason: {} as Record<ReasonCode, number>
  };

  for (const result of results) {
    // Count by status
    switch (result.status) {
      case "ELIGIBLE":
        summary.eligible++;
        break;
      case "NOT_ELIGIBLE":
        summary.notEligible++;
        break;
      case "FLAG_REVIEW":
        summary.flagReview++;
        break;
    }

    // Count by account
    summary.byAccount[result.resolvedAccount]++;

    // Count by reason
    result.reasonCodes.forEach(reason => {
      summary.byReason[reason] = (summary.byReason[reason] || 0) + 1;
    });
  }

  return summary;
}

function determineImpact(
  current: EvaluationResult,
  draft: EvaluationResult
): "POSITIVE" | "NEGATIVE" | "NEUTRAL" {
  // Simple impact determination - can be made more sophisticated
  if (current.status === "NOT_ELIGIBLE" && draft.status === "ELIGIBLE") {
    return "POSITIVE";
  }
  if (current.status === "ELIGIBLE" && draft.status === "NOT_ELIGIBLE") {
    return "NEGATIVE";
  }
  if (current.resolvedAccount === "WAC" && draft.resolvedAccount === "340B") {
    return "POSITIVE";
  }
  if (current.resolvedAccount === "340B" && draft.resolvedAccount === "WAC") {
    return "NEGATIVE";
  }
  return "NEUTRAL";
}
