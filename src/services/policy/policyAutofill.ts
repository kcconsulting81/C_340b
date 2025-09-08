import { PnpProfile, PnpDocument } from './pnpStore';

// Returns map of sectionKey -> partial answers to seed if currently empty / missing.
export function computeAutofillAnswers(doc: PnpDocument, profile: PnpProfile | undefined) : Record<string, Record<string, any>> {
  if (!profile) return {};
  const out: Record<string, Record<string, any>> = {};
  const add = (section: string, kv: Record<string, any>) => { if (!out[section]) out[section] = {}; Object.entries(kv).forEach(([k,v]) => { if (v!==undefined) out[section][k]=v; }); };
  function isVirtualInventory(profile: PnpProfile): boolean {
    return profile.inventoryType === 'virtual';
  }
  const virt = isVirtualInventory(profile);
  // Covered outpatient drug rules
  add('covered-outpatient-drug', {
    drug_scope_logic: 'All covered outpatient prescriptions and clinic-administered drugs excluding inpatient and expressly excluded categories per HRSA guidance.',
    mixed_use_methodology: virt ? 'Virtual replenishment: dispense accumulates WAC, replenished with 340B once threshold reached.' : undefined,
    ndc_crosswalk_source: 'EHR formulary & 340B split-billing / accumulation platform maintained monthly.'
  });
  // Purchasing / Inventory / GPO
  add('purchasing-inventory-gpo', {
    accumulation_engine: virt ? 'Virtual accumulation (split-billing) platform' : 'Physical inventory segregation with periodic manual reconciliation',
    gpo_exclusion_process: profile.gpoProhibited ? 'Automated exclusion: system blocks GPO purchases for covered outpatient NDCs + quarterly audit validation.' : undefined,
    inventory_cycle_count: 'Quarterly'
  });
  // Medicaid Duplicate Discount
  add('medicaid-duplicate-discount', {
    carve_in_out_logic: profile.carveIn ? 'Entity elects carve-in; all Medicaid fee-for-service and selected MCO claims billed under CE identifiers to prevent duplicate discounts.' : 'Entity elects carve-out; Medicaid claims excluded from 340B accumulations.',
    mef_update_process: 'MEF reviewed quarterly and within 30 days of material changes.',
    duplicate_prevention_controls: profile.carveIn ? 'Eligibility flags + claim level Medicaid indicators; nightly reconciliation prevents double discounts.' : undefined
  });
  // Contract Pharmacy Oversight
  if (profile.contractPharmacy) {
    add('contract-pharmacy-oversight', {
      contract_selection_criteria: 'Geographic access, volume, compliance history, data feed capability.',
      contract_audit_frequency: 'Quarterly',
      data_feed_validation: 'Daily automated feed validation with exception reporting.'
    });
  }
  // Pricing Verification
  add('pricing-verification', {
    ceiling_price_source: 'Apexus PVP portal & wholesaler catalog cross-check',
    overcharge_review_frequency: 'Monthly'
  });
  return out;
}
