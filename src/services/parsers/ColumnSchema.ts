// Canonical column schema and synonyms for auto-mapping OCR generic columns
export interface ColumnSchemaEntry {
  id: string;          // canonical machine name
  label: string;       // human friendly label
  synonyms: string[];  // lower-case synonyms / variants
}

// Provided target headers
export const COLUMN_SCHEMA: ColumnSchemaEntry[] = [
  { id: 'Revenue_Location_MU_CCN', label: 'Revenue Location MU CCN', synonyms: ['revenue location', 'location', 'mu ccn', 'revenue_location', 'revenue_loc'] },
  { id: 'Department_ID', label: 'Department ID', synonyms: ['dept id', 'department id', 'deptid'] },
  { id: 'Department_Abbreviation', label: 'Department Abbreviation', synonyms: ['dept abbreviation', 'dept abbr', 'department abbr', 'dept_abbrev'] },
  { id: 'Department_Name', label: 'Department Name', synonyms: ['dept name', 'department name'] },
  { id: 'Department_External_Name', label: 'Department External Name', synonyms: ['external name', 'dept external', 'department external name'] },
  { id: 'Department_340bHRSA_Identifiers', label: 'Department 340B HRSA Identifiers', synonyms: ['340b hrsa', 'hrsa id', 'department hrsa', '340bhrsa identifiers', '340bhrsa'] },
  { id: 'HB_CostCenter_Name', label: 'HB CostCenter Name', synonyms: ['hb cost center name', 'hospital billing cost center name', 'hb costcenter'] },
  { id: 'HB_Peoplesoft_Costcentercodes', label: 'HB Peoplesoft Cost Center Codes', synonyms: ['hb peoplesoft codes', 'hb ps cost center', 'hb_ps_costcenter'] },
  { id: 'PB_Peoplesoft_Costcentercodes', label: 'PB Peoplesoft Cost Center Codes', synonyms: ['pb peoplesoft codes', 'pb ps cost center', 'pb_ps_costcenter'] },
  { id: 'Department_Billing_Type', label: 'Department Billing Type', synonyms: ['billing type', 'dept billing type', 'department billing'] },
  { id: 'Department_Address', label: 'Department Address', synonyms: ['dept address', 'address', 'department addr'] },
];

export function normalizeToken(s: string): string {
  return s.toLowerCase().replace(/[^a-z0-9]+/g, ' ').trim();
}

export function buildSynonymLookup() {
  const map = new Map<string, string>();
  for (const entry of COLUMN_SCHEMA) {
    const normId = normalizeToken(entry.id);
    map.set(normId, entry.id);
    map.set(normalizeToken(entry.label), entry.id);
    for (const syn of entry.synonyms) map.set(normalizeToken(syn), entry.id);
  }
  return map;
}

export function similarity(a: string, b: string): number {
  if (a === b) return 1;
  const as = new Set(a.split(/\s+/));
  const bs = new Set(b.split(/\s+/));
  let inter = 0;
  for (const t of as) if (bs.has(t)) inter++;
  const union = as.size + bs.size - inter;
  return union === 0 ? 0 : inter / union;
}
