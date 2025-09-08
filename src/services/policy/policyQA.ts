// Q&A schema and generation utilities for Policy sections
// Lightweight mustache-style template replacement {{id}}

export interface PolicyQuestion {
  id: string;
  type: 'text' | 'textarea' | 'select' | 'boolean';
  label: string;
  required?: boolean;
  options?: string[]; // for select
  help?: string;
}

export interface PolicySectionQAConfig {
  sectionKey: string;
  questions: PolicyQuestion[];
  template: string; // markdown template
}

export type PolicyAnswers = Record<string, any>;

export interface GeneratedPolicySection {
  sectionKey: string;
  answers: PolicyAnswers;
  generatedAt: string; // ISO
  templateVersion: number;
  content: string; // generated markdown
  editedContent?: string; // if user modified
}

// Define question sets (minimal initial examples; expand as needed)
export const POLICY_QA_SECTIONS: PolicySectionQAConfig[] = [
  // 1. Entity Eligibility (expanded from request)
  {
    sectionKey: 'entity-eligibility',
    questions: [
      { id: 'entity_type', type: 'select', label: 'What type of entity are you?', options: ['DSH','PED','CAN','SCH','RRC','Grantee'], required: true },
      { id: 'mcr_or_award', type: 'text', label: 'What is your MCR line reference or grant award number?', required: true },
      { id: 'ownership_type', type: 'select', label: 'What is your ownership type?', options: ['Government','Nonprofit','Private w/ Contract'], required: true },
      { id: 'cost_report_period', type: 'text', label: 'What is the cost reporting period?', required: true }
    ],
    template: `### Entity Eligibility\n\nEntity type: **{{entity_type}}**.\n\nMedicare Cost Report line / Grant award: {{mcr_or_award}}.\n\nOwnership type: {{ownership_type}}.\n\nCost reporting period: {{cost_report_period}}.`
  },
  // 2. Site Eligibility
  {
    sectionKey: 'site-eligibility',
    questions: [
      { id: 'site_listed_mcr', type: 'boolean', label: 'Is this site listed on the most recent MCR Worksheet A?', required: true },
      { id: 'site_cost_center_ref', type: 'text', label: 'If yes, cost center name and line number?' },
      { id: 'site_services', type: 'select', label: 'What services are provided?', options: ['Outpatient','Observation','Other'], required: true },
      { id: 'site_registered_opais', type: 'boolean', label: 'Is the site registered in OPAIS?', required: true },
      { id: 'site_opais_id', type: 'text', label: 'If registered, what is the OPAIS ID?' }
    ],
    template: `### Site Eligibility\n\nListed on MCR Worksheet A: {{site_listed_mcr}}.\n\nCost center reference: {{site_cost_center_ref}}.\n\nServices: {{site_services}}.\n\nRegistered in OPAIS: {{site_registered_opais}}.\n\nOPAIS ID: {{site_opais_id}}.`
  },
  // 3. Provider Eligibility (roster & provider context)
  {
    sectionKey: 'provider-eligibility',
    questions: [
      { id: 'provider_npis', type: 'textarea', label: 'List all prescribing providers’ NPIs at this site.', required: true },
      { id: 'provider_engagement_type', type: 'select', label: 'Are the providers employed, contracted, or volunteers?', options: ['Employed','Contracted','Volunteer','Mixed'], required: true },
      { id: 'providers_maintain_records', type: 'boolean', label: 'Do providers maintain medical records at the covered entity?', required: true },
      { id: 'providers_authorized_scope', type: 'boolean', label: 'Are providers authorized to prescribe outpatient drugs under the CE’s scope?', required: true }
    ],
    template: `### Provider Eligibility\n\nProviders (NPIs): {{provider_npis}}.\n\nEngagement: {{provider_engagement_type}}.\n\nMaintain medical records at CE: {{providers_maintain_records}}.\n\nAuthorized under CE scope: {{providers_authorized_scope}}.`
  },
  // 4. Patient Definition
  {
    sectionKey: 'patient-definition',
    questions: [
      { id: 'eligible_patient_definition', type: 'textarea', label: 'How does the CE define an “eligible patient”?', required: true },
      { id: 'patient_record_location', type: 'text', label: 'Where is the patient’s medical record stored?', required: true },
      { id: 'outpatient_required', type: 'boolean', label: 'Must the encounter be outpatient to qualify?', required: true },
      { id: 'discharge_rx_covered', type: 'boolean', label: 'Are discharge prescriptions covered under your policy?', required: true }
    ],
    template: `### Patient Definition\n\nDefinition of eligible patient: {{eligible_patient_definition}}.\n\nRecord location: {{patient_record_location}}.\n\nOutpatient encounter required: {{outpatient_required}}.\n\nDischarge prescriptions covered: {{discharge_rx_covered}}.`
  },
  // 5. Diversion Prevention
  {
    sectionKey: 'diversion-prevention',
    questions: [
      { id: 'diversion_prevent_methods', type: 'textarea', label: 'How do you prevent 340B drugs from being used for ineligible patients?', required: true },
      { id: 'encounter_cross_checks', type: 'boolean', label: 'Do you use encounter cross-checks before dispensing?', required: true },
      { id: 'reconcile_written_encounter', type: 'textarea', label: 'How do you reconcile prescriptions between written and encounter sites?', required: true },
      { id: 'internal_audit_diversion', type: 'textarea', label: 'Process for identifying diversion during internal audits.', required: true }
    ],
    template: `### Diversion Prevention\n\nPrevention methods: {{diversion_prevent_methods}}.\n\nEncounter cross-checks prior to dispense: {{encounter_cross_checks}}.\n\nReconciliation of written vs encounter sites: {{reconcile_written_encounter}}.\n\nInternal audit diversion detection: {{internal_audit_diversion}}.`
  },
  // 6. Covered Outpatient Drugs
  {
    sectionKey: 'covered-outpatient-drug',
    questions: [
      { id: 'covered_drug_definition', type: 'textarea', label: 'How do you define a covered outpatient drug under your policy?', required: true },
      { id: 'vaccines_included', type: 'boolean', label: 'Are vaccines included in your 340B program?', required: true },
      { id: 'exclude_inpatient_bundled', type: 'boolean', label: 'Do you exclude drugs bundled into inpatient stays?', required: true },
      { id: 'capitated_arrangements_handling', type: 'textarea', label: 'How do you handle drugs reimbursed under capitated arrangements?', required: true }
    ],
    template: `### Covered Outpatient Drugs\n\nDefinition: {{covered_drug_definition}}.\n\nVaccines included: {{vaccines_included}}.\n\nExclude inpatient bundled drugs: {{exclude_inpatient_bundled}}.\n\nCapitated arrangement handling: {{capitated_arrangements_handling}}.`
  },
  // 7. Purchasing, Inventory & GPO Compliance
  {
    sectionKey: 'purchasing-inventory-gpo',
    questions: [
      { id: 'inventory_model', type: 'select', label: 'Do you use virtual or physical inventory?', options: ['Virtual','Physical','Hybrid'], required: true },
      { id: 'accounts_maintained', type: 'textarea', label: 'Which accounts do you maintain? (340B, GPO, WAC)', required: true },
      { id: 'gpo_prohibition_enforcement', type: 'textarea', label: 'If GPO prohibited, how do you enforce this restriction?', required: true },
      { id: 'purchase_reconcile_dispense', type: 'textarea', label: 'How are purchases reconciled with dispenses?', required: true }
    ],
    template: `### Purchasing, Inventory & GPO Compliance\n\nInventory model: {{inventory_model}}.\n\nAccounts maintained: {{accounts_maintained}}.\n\nGPO prohibition enforcement: {{gpo_prohibition_enforcement}}.\n\nPurchase to dispense reconciliation: {{purchase_reconcile_dispense}}.`
  },
  // 8. Contract Pharmacy Oversight
  {
    sectionKey: 'contract-pharmacy-oversight',
    questions: [
      { id: 'use_contract_pharmacies', type: 'boolean', label: 'Do you use contract pharmacies?', required: true },
      { id: 'cp_audit_frequency', type: 'select', label: 'If yes, how often are they audited?', options: ['Quarterly','Annually','Other'], required: true },
      { id: 'cp_oversight_responsible', type: 'text', label: 'Who is responsible for contract pharmacy oversight?', required: true },
      { id: 'cp_medicaid_duplicate_prevention', type: 'textarea', label: 'How do you ensure Medicaid duplicate discount prevention at CPs?', required: true }
    ],
    template: `### Contract Pharmacy Oversight\n\nUse of contract pharmacies: {{use_contract_pharmacies}}.\n\nAudit frequency: {{cp_audit_frequency}}.\n\nOversight responsible role: {{cp_oversight_responsible}}.\n\nMedicaid duplicate discount prevention: {{cp_medicaid_duplicate_prevention}}.`
  },
  // 9. Pricing Verification Practices
  {
    sectionKey: 'pricing-verification',
    questions: [
      { id: 'pricing_verification_method', type: 'select', label: 'How do you verify 340B pricing accuracy?', options: ['Apexus','OPAIS','Wholesaler Report','Multiple'], required: true },
      { id: 'pricing_check_frequency', type: 'text', label: 'How often do you conduct price checks?', required: true },
      { id: 'pricing_escalation_process', type: 'textarea', label: 'What is your escalation process if incorrect pricing is found?', required: true }
    ],
    template: `### Pricing Verification Practices\n\nVerification method: {{pricing_verification_method}}.\n\nPrice check cadence: {{pricing_check_frequency}}.\n\nEscalation process: {{pricing_escalation_process}}.`
  },
  // 10. Duplicate Discount Prevention
  {
    sectionKey: 'duplicate-discount-prevention',
    questions: [
      { id: 'carve_in_out_status', type: 'select', label: 'Is the CE carved in or carved out for Medicaid?', options: ['Carve-In','Carve-Out','Mixed'], required: true },
      { id: 'status_documented_mef', type: 'textarea', label: 'How is this status documented on the MEF?', required: true },
      { id: 'claims_flagging', type: 'textarea', label: 'How are Medicaid claims flagged to avoid duplicate discounts?', required: true },
      { id: 'medicaid_reconcile_frequency', type: 'text', label: 'How often do you reconcile Medicaid claims?', required: true }
    ],
    template: `### Duplicate Discount Prevention\n\nCarve status: {{carve_in_out_status}}.\n\nMEF documentation: {{status_documented_mef}}.\n\nClaims flagging: {{claims_flagging}}.\n\nMedicaid reconciliation frequency: {{medicaid_reconcile_frequency}}.`
  },
  // 11. Medicaid Carve Status
  {
    sectionKey: 'medicaid-carve-status',
    questions: [
      { id: 'carve_status_level', type: 'select', label: 'Is Medicaid carve status set at NPI or site level?', options: ['NPI','Site','Both'], required: true },
      { id: 'multiple_carve_decisions', type: 'boolean', label: 'Do you have multiple carve decisions across sites?', required: true },
      { id: 'mef_updates_owner', type: 'text', label: 'Who maintains MEF registration updates?', required: true },
      { id: 'carve_alignment_validation', type: 'textarea', label: 'How do you validate carve status alignment with billing?', required: true }
    ],
    template: `### Medicaid Carve Status\n\nCarve decision level: {{carve_status_level}}.\n\nMultiple carve decisions across sites: {{multiple_carve_decisions}}.\n\nMEF updates owner: {{mef_updates_owner}}.\n\nAlignment validation: {{carve_alignment_validation}}.`
  },
  // 12. Internal & External Audits
  {
    sectionKey: 'audits-internal-external',
    questions: [
      { id: 'internal_audit_frequency', type: 'select', label: 'How often do you conduct internal audits?', options: ['Monthly','Quarterly','Annually','Other'], required: true },
      { id: 'internal_audit_performer', type: 'select', label: 'Who performs them?', options: ['Internal team','Third-party vendor','Hybrid'], required: true },
      { id: 'separate_cp_audits', type: 'boolean', label: 'Do you conduct contract pharmacy audits separately?', required: true },
      { id: 'audit_findings_process', type: 'textarea', label: 'How are audit findings documented and corrected?', required: true }
    ],
    template: `### Internal & External Audits\n\nInternal audit cadence: {{internal_audit_frequency}}.\n\nPerformed by: {{internal_audit_performer}}.\n\nSeparate contract pharmacy audits: {{separate_cp_audits}}.\n\nFindings documentation & correction: {{audit_findings_process}}.`
  },
  // 13. Annual Recertification
  {
    sectionKey: 'annual-recertification',
    questions: [
      { id: 'annual_recert_owner', type: 'text', label: 'Who is responsible for recertifying the CE annually?', required: true },
      { id: 'opais_data_verification', type: 'textarea', label: 'Process for verifying OPAIS data prior to recertification?', required: true },
      { id: 'last_recert_date', type: 'text', label: 'When was your last recertification completed?', required: true }
    ],
    template: `### Annual Recertification\n\nRecertification responsible role: {{annual_recert_owner}}.\n\nOPAIS data verification process: {{opais_data_verification}}.\n\nLast recertification date: {{last_recert_date}}.`
  },
  // 14. Breach Reporting
  {
    sectionKey: 'breach-reporting',
    questions: [
      { id: 'material_breach_definition', type: 'textarea', label: 'What defines a “material breach” under your policy?', required: true },
      { id: 'breach_reporting_owner', type: 'text', label: 'Who is responsible for reporting breaches to HRSA?', required: true },
      { id: 'breach_disclosure_timeline', type: 'text', label: 'Timeline for disclosure after discovery?', required: true },
      { id: 'corrective_action_documentation', type: 'textarea', label: 'How do you document corrective actions?', required: true }
    ],
    template: `### Breach Reporting\n\nMaterial breach definition: {{material_breach_definition}}.\n\nReporting responsible role: {{breach_reporting_owner}}.\n\nDisclosure timeline: {{breach_disclosure_timeline}}.\n\nCorrective action documentation: {{corrective_action_documentation}}.`
  },
  // 15. Emergency Preparedness
  {
    sectionKey: 'emergency-preparedness',
    questions: [
      { id: 'written_emergency_plan', type: 'boolean', label: 'Do you have a written emergency operations plan?', required: true },
      { id: 'plan_activation_role', type: 'text', label: 'Who activates the plan during emergencies?', required: true },
      { id: 'temp_dispense_location_mgmt', type: 'textarea', label: 'How are temporary 340B dispensing locations managed?', required: true },
      { id: 'hrsa_notification_process', type: 'textarea', label: 'How do you notify HRSA of emergency operations?', required: true }
    ],
    template: `### Emergency Preparedness\n\nWritten emergency operations plan present: {{written_emergency_plan}}.\n\nPlan activation role: {{plan_activation_role}}.\n\nTemporary dispensing location management: {{temp_dispense_location_mgmt}}.\n\nHRSA notification process: {{hrsa_notification_process}}.`
  },
  // 16. Alternate Site Documentation
  {
    sectionKey: 'alternate-site-documentation',
    questions: [
      { id: 'use_alternate_sites', type: 'boolean', label: 'Do you use alternate or temporary sites?', required: true },
      { id: 'alternate_listed_mcr_or_hrsa', type: 'boolean', label: 'Are they listed on the MCR or HRSA guidance?', required: true },
      { id: 'alternate_care_documentation', type: 'textarea', label: 'How do you document care provided at alternate sites?', required: true },
      { id: 'alternate_removal_timing', type: 'text', label: 'When do you remove alternate sites from OPAIS?', required: true }
    ],
    template: `### Alternate Site Documentation\n\nUse of alternate / temporary sites: {{use_alternate_sites}}.\n\nListed on MCR or HRSA temporary guidance: {{alternate_listed_mcr_or_hrsa}}.\n\nDocumentation of care at alternate sites: {{alternate_care_documentation}}.\n\nRemoval timing from OPAIS: {{alternate_removal_timing}}.`
  }
];

export function getQAConfig(sectionKey: string): PolicySectionQAConfig | undefined {
  return POLICY_QA_SECTIONS.find(s => s.sectionKey === sectionKey);
}

const TEMPLATE_TOKEN = /{{\s*([a-zA-Z0-9_-]+)\s*}}/g;

export function generateFromTemplate(template: string, answers: PolicyAnswers): string {
  return template.replace(TEMPLATE_TOKEN, (_m, id) => {
    const val = answers[id];
    if (val === undefined || val === null || val === '') return `[MISSING: ${id}]`;
    if (Array.isArray(val)) return val.join(', ');
    return String(val);
  });
}

export function computeCompletion(config: PolicySectionQAConfig, answers: PolicyAnswers): { answered: number; required: number; percent: number; missing: string[] } {
  const required = config.questions.filter(q => q.required).length;
  const answeredRequired = config.questions.filter(q => q.required && !!answers[q.id]).length;
  const missing = config.questions.filter(q => q.required && !answers[q.id]).map(q => q.id);
  return { answered: answeredRequired, required, percent: required ? Math.round((answeredRequired/required)*100) : 100, missing };
}
