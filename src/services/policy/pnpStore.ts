import localforage from 'localforage';
import { computeAutofillAnswers } from './policyAutofill';

export type PnpSectionStatus = 'draft' | 'submitted' | 'in-review' | 'approved';

export interface PnpAttachmentMeta {
  id: string;
  filename: string;
  mime: string;
  size: number;
  addedAt: string; // ISO
  data?: string; // base64 small files
}

export interface PnpSectionVersionEntry {
  version: number;
  updatedAt: string; // ISO
  editedBy: string;
  status: PnpSectionStatus;
  content: string;
  diffSummary?: string; // quick diff line count summary
  overrideApplied?: boolean;
  overrideJustification?: string;
}

export interface PnpSectionOverrideFlag {
  active: boolean;
  justification?: string;
  setBy?: string;
  setAt?: string; // ISO
}

export interface PnpSection {
  id: string;
  key: string; // canonical identifier
  title: string;
  help: string;
  content: string;
  // structured JSON data specific to the section (aligned to SectionDataMap shape when available)
  data?: any;
  // Q&A driven generation data
  qaAnswers?: Record<string, any>; // raw answers keyed by question id
  qaAutofill?: Record<string, boolean>; // flags indicating which answers were autofilled
  generatedPolicy?: {
    templateVersion: number;
    generatedAt: string; // ISO
    content: string; // latest generated markdown before manual edits
    editedContent?: string; // if user modified post-generation
  answersHash?: string; // hash of answers at generation time to detect drift
  };
  status: PnpSectionStatus;
  lastEditedBy?: string;
  lastEditedAt?: string; // ISO
  attachments: PnpAttachmentMeta[];
  overrideFlag?: PnpSectionOverrideFlag;
  versions: PnpSectionVersionEntry[]; // chronological
}

export interface PnpBackupSnapshotMeta {
  id: string; // uuid
  createdAt: string;
  version: number;
  sectionCount: number;
  sizeBytes: number;
}

export interface PnpDocument {
  id: string;
  version: number;
  updatedAt: string;
  sections: PnpSection[];
  backups?: PnpBackupSnapshotMeta[]; // metadata list
  auditLog?: { id: string; at: string; user: string; action: string; sectionKey?: string; details?: string }[];
  profile?: PnpProfile; // quick start profile driving defaults & conditional logic
  mcr?: McrData; // Medicare Cost Report manual entry data
}

export interface PnpProfile {
  hospitalType?: string; // DSH, PED, CAN, SCH, RRC, CH, etc.
  ownershipClass?: string; // gov-owned, private-nonprofit, public-corp
  contractPharmacy?: boolean;
  medicaidBilling?: boolean;
  carveIn?: boolean; // carve-in status
  medicaidMethod?: string; // by-npi, by-site, both
  inventoryType?: string; // virtual | physical
  usesVirtualReplenishment?: boolean;
  gpoProhibited?: boolean; // derived for certain hospital types
}

// Medicare Cost Report structured data (simplified)
export interface McrData {
  s2?: {
    typeOfControl?: string; // line 21
    dshPercent?: number; // line 41
    reportingPeriodStart?: string; // line30 start
    reportingPeriodEnd?: string; // line30 end
  };
  worksheetA?: Array<{ id: string; line?: string; costCenterName?: string; cost?: number; ftes?: number; locationCode?: string }>;
  worksheetA6?: Array<{ id: string; description?: string; adjustment?: number }>;
  worksheetC?: Array<{ id: string; line?: string; description?: string; revenue?: number }>;
  lastUpdatedAt?: string;
}

const STORAGE_KEY = 'pnp_document_v2';
const BACKUP_PREFIX = 'pnp_backup_';

const SECTION_DEFS: { key: string; title: string; help: string }[] = [
  {
    key: 'entity-eligibility',
    title: 'Entity Eligibility',
    help: 'Hospital / grantee qualification, child site registration, eligibility maintenance.'
  },
  {
    key: 'site-eligibility',
    title: 'Site Eligibility',
    help: 'Confirmation of child site listing, cost report references, services and registration status.'
  },
  {
    key: 'site-provider-eligibility',
    title: 'Site & Provider Eligibility',
    help: 'Criteria for eligible outpatient facilities and prescribers (credentialing, privileging).'
  },
  {
    key: 'provider-eligibility',
    title: 'Provider Eligibility',
    help: 'Provider registry tracking NPI, start/end dates, relationship to covered entity.'
  },
  {
    key: 'patient-definition',
    title: 'Patient Definition',
    help: 'Operational patient definition aligned to HRSA guidance.'
  },
  {
    key: 'diversion-prevention',
    title: 'Diversion Prevention',
    help: 'Controls and reconciliation steps preventing diversion.'
  },
  {
    key: 'patient-definition-diversion',
    title: 'Patient Definition & Diversion Prevention',
  help: 'LEGACY combined section (replaced by separate Patient Definition & Diversion Prevention sections).'
  },
  {
    key: 'covered-outpatient-drug',
    title: 'Covered Outpatient Drug Rules',
    help: 'In / out of scope drug determinations, mixed-use handling, infusion / clinic meds.'
  },
  {
    key: 'purchasing-inventory-gpo',
    title: 'Purchasing, Inventory & GPO Compliance',
    help: 'Accumulation logic, split billing, GPO prohibition process, WAC use, replenishment.'
  },
  {
    key: 'contract-pharmacy-oversight',
    title: 'Contract Pharmacy Oversight',
    help: 'Agreements, auditing, data feeds, diversion / duplicate discount monitoring for contract pharmacies.'
  },
  {
    key: 'pricing-verification',
    title: 'Pricing Verification Practices',
    help: 'Covered entity validation of 340B ceiling prices, overcharge dispute process.'
  },
  {
    key: 'duplicate-discount-prevention',
    title: 'Duplicate Discount Prevention',
    help: 'Processes and identifiers used to prevent duplicate discounts across Medicaid / other payers.'
  },
  {
    key: 'medicaid-duplicate-discount',
    title: 'Medicaid Carve-In / Carve-Out & Duplicate Discount Prevention',
    help: 'Decision logic, MEF accuracy, managed Medicaid handling, claim identifiers.'
  },
  {
    key: 'medicaid-carve-status',
    title: 'Medicaid Carve Status',
    help: 'Granular carve status methodology, governance & alignment validation.'
  },
  {
    key: 'audits-internal-external',
    title: 'Internal & External Audits',
    help: 'Scheduled self-audits, independent audits, corrective action tracking.'
  },
  {
    key: 'annual-recertification',
    title: 'Annual Recertification',
    help: 'Roles, preparatory validation steps, timing for HRSA recertification.'
  },
  {
    key: 'breach-reporting',
    title: 'Breach Reporting',
    help: 'Definition, escalation, disclosure timelines, corrective action documentation.'
  },
  {
    key: 'annual-recertification-breach',
    title: 'Annual Recertification & Breach Reporting',
  help: 'LEGACY combined section (replaced by separate Annual Recertification & Breach Reporting sections).'
  },
  {
    key: 'emergency-preparedness',
    title: 'Emergency Preparedness & Alternate Site Documentation',
    help: 'Alternate site use, disaster declarations, documentation retention.'
  },
  {
    key: 'alternate-site-documentation',
    title: 'Alternate Site Documentation',
    help: 'Use, documentation & retirement of temporary / alternate dispensing or encounter locations.'
  },
];

function uuid() {
  if (typeof crypto !== 'undefined' && typeof crypto.randomUUID === 'function') {
    return crypto.randomUUID();
  }
  return 'px_' + Math.random().toString(36).slice(2,10) + Date.now().toString(36);
}

function diffSummary(oldText: string, newText: string) {
  if (!oldText) return `+${newText.split(/\n/).length} lines`;
  const o = oldText.split(/\n/); const n = newText.split(/\n/);
  let changes = 0;
  const max = Math.max(o.length, n.length);
  for (let i = 0; i < max; i++) {
    if (o[i] !== n[i]) changes++;
  }
  return `${changes} line changes`;
}

function initDocument(): PnpDocument {
  const now = new Date().toISOString();
  return {
    id: 'pnp-root',
    version: 1,
    updatedAt: now,
    sections: SECTION_DEFS.map(def => ({
  id: def.key,
  key: def.key,
  title: def.title,
  help: def.help,
  content: `/* Draft ${def.title} */\n\nDescribe policies, controls, responsibilities, monitoring & documentation for: ${def.title}.`,
  data: {},
  status: 'draft',
  lastEditedBy: 'system',
  lastEditedAt: now,
  attachments: [
  ],
  overrideFlag: { active: false },
  versions: [{ version: 1, updatedAt: now, editedBy: 'system', status: 'draft', content: `/* Draft ${def.title} */\n`, diffSummary: '+1', overrideApplied: false }],
    }))
  };
}

export async function loadPnp(): Promise<PnpDocument> {
  const stored = await localforage.getItem<PnpDocument>(STORAGE_KEY);
  if (stored) {
    // ensure any new sections are appended without overwriting existing
    const existingKeys = new Set(stored.sections.map(s => s.key));
    const now = new Date().toISOString();
    const additions: PnpSection[] = SECTION_DEFS.filter(d => !existingKeys.has(d.key)).map(def => ({
      id: def.key,
      key: def.key,
      title: def.title,
      help: def.help,
      content: `/* Draft ${def.title} */`,
      data: {},
      status: 'draft',
      attachments: [],
      lastEditedBy: 'system',
      lastEditedAt: now,
      overrideFlag: { active: false },
      versions: [{ version: stored.version, updatedAt: now, editedBy: 'system', status: 'draft', content: `/* Draft ${def.title} */`, diffSummary: '+1' }]
    }));
    // migration: ensure data & auditLog fields exist
    stored.sections.forEach(sec => { if (sec.data === undefined) sec.data = {}; });
    if (!stored.auditLog) stored.auditLog = [];
    if (!stored.profile) {
      stored.profile = { };
    }
    if (stored.profile.hospitalType && stored.profile.gpoProhibited === undefined) {
      stored.profile.gpoProhibited = ['DSH','PED','CAN'].includes(stored.profile.hospitalType);
    }
    if (additions.length) {
      stored.sections.push(...additions);
    }
    // Migration: split legacy combined sections into new granular ones if those are empty
    try {
      const now = new Date().toISOString();
      const legacyPD = stored.sections.find(s=> s.key==='patient-definition-diversion');
      if (legacyPD) {
        const patientDef = stored.sections.find(s=> s.key==='patient-definition');
        const diversion = stored.sections.find(s=> s.key==='diversion-prevention');
        if (patientDef && !patientDef.content?.trim().replace(/\/\*.*?\*\//,'') && legacyPD.content) {
          patientDef.content = '/* Migrated from legacy combined section */\n' + legacyPD.content.split(/Diversion/i)[0];
          patientDef.lastEditedAt = now; patientDef.lastEditedBy = 'migration';
          patientDef.versions.push({ version: stored.version, updatedAt: now, editedBy: 'migration', status: patientDef.status, content: patientDef.content, diffSummary: 'migration from legacy' });
        }
        if (diversion && !diversion.content?.trim().replace(/\/\*.*?\*\//,'') && legacyPD.content) {
          diversion.content = '/* Migrated from legacy combined section */\n' + legacyPD.content;
          diversion.lastEditedAt = now; diversion.lastEditedBy = 'migration';
          diversion.versions.push({ version: stored.version, updatedAt: now, editedBy: 'migration', status: diversion.status, content: diversion.content, diffSummary: 'migration from legacy' });
        }
      }
      const legacyRecert = stored.sections.find(s=> s.key==='annual-recertification-breach');
      if (legacyRecert) {
        const recert = stored.sections.find(s=> s.key==='annual-recertification');
        const breach = stored.sections.find(s=> s.key==='breach-reporting');
        if (recert && !recert.content?.trim().replace(/\/\*.*?\*\//,'') && legacyRecert.content) {
          recert.content = '/* Migrated from legacy combined section */\n' + legacyRecert.content.split(/Breach/i)[0];
          recert.lastEditedAt = now; recert.lastEditedBy = 'migration';
          recert.versions.push({ version: stored.version, updatedAt: now, editedBy: 'migration', status: recert.status, content: recert.content, diffSummary: 'migration from legacy' });
        }
        if (breach && !breach.content?.trim().replace(/\/\*.*?\*\//,'') && legacyRecert.content) {
          breach.content = '/* Migrated from legacy combined section */\n' + legacyRecert.content;
          breach.lastEditedAt = now; breach.lastEditedBy = 'migration';
          breach.versions.push({ version: stored.version, updatedAt: now, editedBy: 'migration', status: breach.status, content: breach.content, diffSummary: 'migration from legacy' });
        }
      }
    } catch(e) { console.warn('Migration step failed', e); }
    // Save after migration and additions, regardless of migration errors
    await localforage.setItem(STORAGE_KEY, stored);
    return stored;
  }
  const doc = initDocument();
  doc.auditLog = [];
  await localforage.setItem(STORAGE_KEY, doc);
  return doc;
}

export async function saveProfile(profile: Partial<PnpProfile>, editor = 'admin'): Promise<PnpDocument> {
  const doc = await loadPnp();
  doc.profile = { ...(doc.profile||{}), ...profile };
  // derive gpoProhibited
  if (doc.profile.hospitalType) doc.profile.gpoProhibited = ['DSH','PED','CAN'].includes(doc.profile.hospitalType);
  // Autofill Q&A answers for sections that have no answers yet
  const auto = computeAutofillAnswers(doc, doc.profile);
  Object.entries(auto).forEach(([secKey, kv]) => {
    const sec = doc.sections.find(s=>s.key===secKey);
    if (sec) {
      sec.qaAnswers = { ...(sec.qaAnswers||{}) };
  sec.qaAutofill = { ...(sec.qaAutofill||{}) };
      Object.entries(kv).forEach(([k,v]) => { if (!sec.qaAnswers![k]) sec.qaAnswers![k]=v; });
  Object.keys(kv).forEach(k => { if (!sec.qaAutofill![k]) sec.qaAutofill![k] = true; });
    }
  });
  doc.version += 1; // profile changes bump version for audit traceability
  const now = new Date().toISOString();
  doc.updatedAt = now;
  doc.auditLog = doc.auditLog || [];
  doc.auditLog.push({ id: uuid(), at: now, user: editor, action: 'update-profile', details: JSON.stringify(profile) });
  await localforage.setItem(STORAGE_KEY, doc);
  return doc;
}

export async function saveMcrData(partial: Partial<McrData>, editor='admin'): Promise<PnpDocument> {
  const doc = await loadPnp();
  doc.mcr = { ...(doc.mcr||{}), ...partial, lastUpdatedAt: new Date().toISOString() };
  doc.version += 1;
  doc.updatedAt = doc.mcr.lastUpdatedAt!;
  doc.auditLog = doc.auditLog || [];
  doc.auditLog.push({ id: uuid(), at: doc.updatedAt, user: editor, action: 'save-mcr', details: Object.keys(partial).join(',') });
  await localforage.setItem(STORAGE_KEY, doc);
  return doc;
}

export function isSectionEnabled(profile: PnpProfile | undefined, key: string): boolean {
  if (!profile) return true; // default
  if (key === 'contract-pharmacy-oversight' && !profile.contractPharmacy) return false;
  if (key === 'medicaid-duplicate-discount' && !profile.medicaidBilling) return false;
  return true;
}

export interface SaveSectionOptions {
  editor?: string;
  status?: PnpSectionStatus;
  override?: { active: boolean; justification?: string };
  data?: any; // structured JSON update for section
  qaAnswers?: Record<string, any>;
  generated?: { templateVersion: number; content: string; editedContent?: string; answersHash?: string };
}

export async function saveSection(sectionKey: string, content: string, opts: SaveSectionOptions = {}): Promise<PnpDocument> {
  const doc = await loadPnp();
  const target = doc.sections.find(s => s.key === sectionKey);
  if (!target) throw new Error('Section not found');
  const now = new Date().toISOString();
  const editor = opts.editor || 'admin';
  doc.version += 1;
  const ds = diffSummary(target.content, content);
  target.content = content;
  if (opts.data) {
    // shallow merge for now
    target.data = { ...(target.data||{}), ...opts.data };
  }
  if (opts.qaAnswers) {
    target.qaAnswers = { ...(target.qaAnswers||{}), ...opts.qaAnswers };
  }
  if (opts.generated) {
    target.generatedPolicy = { ...opts.generated, generatedAt: now };
  }
  if (opts.status) target.status = opts.status;
  target.lastEditedAt = now;
  target.lastEditedBy = editor;
  if (opts.override) {
    target.overrideFlag = { active: opts.override.active, justification: opts.override.justification, setBy: editor, setAt: now };
  }
  target.versions.push({ version: doc.version, updatedAt: now, editedBy: editor, status: target.status, content, diffSummary: ds, overrideApplied: target.overrideFlag?.active, overrideJustification: target.overrideFlag?.justification });
  doc.updatedAt = now;
  // audit log event
  doc.auditLog = doc.auditLog || [];
  doc.auditLog.push({ id: uuid(), at: now, user: editor, action: 'save-section', sectionKey: sectionKey, details: ds });
  await createBackup(doc); // auto-backup
  await localforage.setItem(STORAGE_KEY, doc);
  return doc;
}

export async function addAttachment(sectionKey: string, file: File, data: string): Promise<PnpDocument> {
  const doc = await loadPnp();
  const target = doc.sections.find(s => s.key === sectionKey);
  if (!target) throw new Error('Section not found');
  const meta: PnpAttachmentMeta = { id: uuid(), filename: file.name, mime: file.type, size: file.size, addedAt: new Date().toISOString(), data };
  target.attachments.push(meta);
  target.lastEditedBy = 'admin';
  target.lastEditedAt = meta.addedAt;
  doc.version += 1;
  target.versions.push({ version: doc.version, updatedAt: meta.addedAt, editedBy: 'admin', status: target.status, content: target.content, diffSummary: `+attachment ${file.name}` });
  doc.updatedAt = meta.addedAt;
  doc.auditLog = doc.auditLog || [];
  doc.auditLog.push({ id: uuid(), at: meta.addedAt, user: 'admin', action: 'add-attachment', sectionKey: sectionKey, details: file.name });
  await createBackup(doc);
  await localforage.setItem(STORAGE_KEY, doc);
  return doc;
}

async function createBackup(doc: PnpDocument) {
  try {
    const meta: PnpBackupSnapshotMeta = { id: uuid(), createdAt: new Date().toISOString(), version: doc.version, sectionCount: doc.sections.length, sizeBytes: new Blob([JSON.stringify(doc)]).size };
    const key = BACKUP_PREFIX + meta.id;
    await localforage.setItem(key, doc);
    doc.backups = doc.backups || [];
    doc.backups.push(meta);
    // retain only last 10
    if (doc.backups.length > 10) {
      const removed = doc.backups.splice(0, doc.backups.length - 10);
      for (const r of removed) { await localforage.removeItem(BACKUP_PREFIX + r.id); }
    }
  } catch (e) {
    console.error('Failed to create backup:', e);
    // Optionally, provide user feedback here if needed
  }
}

export async function listBackups(): Promise<PnpBackupSnapshotMeta[]> {
  const doc = await loadPnp();
  return doc.backups || [];
}

export async function loadBackup(id: string): Promise<PnpDocument | null> {
  const stored = await localforage.getItem<PnpDocument>(BACKUP_PREFIX + id);
  return stored || null;
}

export async function overwriteDocument(newDoc: PnpDocument) {
  await localforage.setItem(STORAGE_KEY, newDoc);
}

export function exportPnpToJson(doc: PnpDocument): string {
  return JSON.stringify(doc, null, 2);
}

export { SECTION_DEFS };
