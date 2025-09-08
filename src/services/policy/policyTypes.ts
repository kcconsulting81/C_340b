export type PolicyDocType = 'policy' | 'procedure' | 'sop';

export interface PolicyDocumentRecord {
  id: string;
  title: string;
  type: PolicyDocType;
  version?: string;
  effectiveDate?: string; // ISO
  lastReviewed?: string; // ISO
  content: string; // full extracted text or authored template
  createdAt: string; // ISO
  updatedAt: string; // ISO
  sourceFilename?: string;
}

export interface SectionPresenceResult {
  section: string;
  present: boolean;
  matches: string[];
  suggestion?: string; // if missing, suggested placeholder
}

export interface PolicyAnalysisSummary {
  docId: string;
  title: string;
  type: PolicyDocType;
  sections: SectionPresenceResult[];
  missingCount: number;
}

export const CORE_SECTIONS: { key: string; patterns: RegExp[]; suggestion: string }[] = [
  { key: 'Purpose', patterns: [/^purpose\b/i], suggestion: 'Describe the objective of this document.' },
  { key: 'Scope', patterns: [/^scope\b/i, /applicability/i], suggestion: 'Define who and what areas this applies to.' },
  { key: 'Definitions', patterns: [/^definitions?\b/i], suggestion: 'List and define key terms (e.g., 340B, WAC, GPO).' },
  { key: 'Responsibilities', patterns: [/^responsibilit/i, /roles?\b/i], suggestion: 'Outline roles and accountable parties.' },
  { key: 'Procedure', patterns: [/^procedure\b/i, /process\b/i], suggestion: 'Step-by-step procedural instructions.' },
  { key: 'Monitoring & Auditing', patterns: [/monitor/i, /audit/i], suggestion: 'Describe monitoring, auditing cadence, metrics.' },
  { key: 'Corrective Action', patterns: [/corrective action/i, /remediation/i], suggestion: 'Steps when non-compliance is identified.' },
  { key: 'Record Retention', patterns: [/record retention/i, /retain(ed)? records?/i], suggestion: 'Retention timelines & storage methods.' },
  { key: 'Training', patterns: [/training/i], suggestion: 'Training requirements and frequency.' },
  { key: 'References', patterns: [/references?/i, /authority/i], suggestion: 'List laws, regulations, internal documents.' },
  { key: 'Revision History', patterns: [/revision history/i, /version history/i], suggestion: 'Table or list of prior revisions.' },
];
