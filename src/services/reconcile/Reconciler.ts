// Reconciliation utilities for comparing multiple tabular sources
import Papa from "papaparse";

export type CanonicalRow = Record<string, unknown>;

export interface SourceDoc {
  id: string;
  name: string;
  uploadedAt: number;
  headers: string[]; // canonicalized headers for this source
  rows: CanonicalRow[]; // rows with canonical headers
}

export type ConflictStatus = "match" | "conflict" | "missing";

export interface CompareCell {
  field: string;
  values: (string | number | null)[]; // aligned by source index
  status: ConflictStatus;
}

export interface CompareRow {
  key: string;
  cells: CompareCell[];
  hasConflict: boolean;
  hasMissing: boolean;
}

const strip = (v: unknown): string => (v === null || v === undefined ? "" : String(v).trim());
const normVal = (v: unknown): string => strip(v).toLowerCase();

export const normalizeHeader = (h: string) =>
  h
    .toLowerCase()
    .replace(/#/g, "")
    .replace(/[^a-z0-9]+/g, " ")
    .trim()
    .replace(/\s+/g, "_");

const HEADER_SYNONYMS: Record<string, string[]> = {
  npi: ["npi", "npi_number", "npiid", "npiid_number", "npiidno"],
  name: ["name", "provider", "full_name", "provider_name"],
  first_name: ["first_name", "firstname", "given_name"],
  last_name: ["last_name", "lastname", "surname", "family_name"],
  term_date: ["term_date", "termination_date", "term_dt", "termdate", "term"],
  start_date: ["start_date", "hire_date", "effective_date", "eff_date"],
  cost_center: ["cost_center", "costcenter", "cc", "ccode", "cost_center_code"],
  department_id: ["department_id", "dept_id", "dept", "department"],
  site: ["site", "location", "clinic", "facility"],
  status: ["status", "active", "is_active"],
};

const synonymToCanonical = new Map<string, string>();
Object.entries(HEADER_SYNONYMS).forEach(([canon, syns]) => {
  syns.forEach((s) => synonymToCanonical.set(s, canon));
});

function pickBestCanonical(normHeader: string, preferredCanon: Set<string>): string | null {
  if (preferredCanon.has(normHeader)) return normHeader;
  const mapped = synonymToCanonical.get(normHeader);
  if (mapped && preferredCanon.has(mapped)) return mapped;
  // token containment heuristic against preferred set
  const tokens = new Set(normHeader.split("_"));
  let best: string | null = null;
  let bestScore = 0;
  preferredCanon.forEach((c) => {
    const cToks = new Set(c.split("_"));
    const inter = [...tokens].filter((t) => cToks.has(t)).length;
    const score = inter / Math.max(1, cToks.size);
    if (score > bestScore) {
      bestScore = score;
      best = c;
    }
  });
  return bestScore >= 0.6 ? best : mapped ?? null;
}

export function buildHeaderMapForSource(headers: string[], preferred: string[]): Record<string, string> {
  const preferredSet = new Set(preferred);
  const map: Record<string, string> = {};
  headers.forEach((h) => {
    const n = normalizeHeader(h);
    const best = pickBestCanonical(n, preferredSet) || n;
    map[h] = best;
  });
  return map;
}

export function applyHeaderMap(rows: Record<string, unknown>[], headerMap: Record<string, string>): CanonicalRow[] {
  return rows.map((r) => {
    const out: CanonicalRow = {};
    Object.entries(r).forEach(([k, v]) => {
      const target = headerMap[k] ?? normalizeHeader(k);
      out[target] = strip(v);
    });
    return out;
  });
}

export function inferDelimiter(text: string): "," | "\t" | "|" {
  const sample = text.split(/\r?\n/).slice(0, 5);
  const counts = [",", "\t", "|"].map((d) => sample.map((l) => l.split(d).length).reduce((a, b) => a + b, 0));
  const delims: ("," | "\t" | "|")[] = [",", "\t", "|"];
  return delims[counts.indexOf(Math.max(...counts))];
}

export function coerceTextToTable(name: string, text: string): { headers: string[]; rows: Record<string, unknown>[] } {
  const delimiter = inferDelimiter(text);
  // Lazy import Papa locally to avoid extra bundle where unused
  // Note: papaparse is already installed in project
  const result = Papa.parse(text, { header: true, skipEmptyLines: true, delimiter });
  const rows = (Array.isArray(result.data) ? result.data : [])
    .filter((r): r is Record<string, unknown> => r !== null && typeof r === "object")
    .map((r) => r as Record<string, unknown>);
  const headers = (result.meta?.fields as string[] | undefined) ?? Object.keys(rows[0] ?? {});
  return { headers, rows };
}

export function buildComparison(
  sources: SourceDoc[],
  keyField: string
): { rows: CompareRow[]; unionFields: string[] } {
  const unionFields = Array.from(
    new Set(sources.flatMap((s) => s.headers)).values()
  ).filter((f) => f !== keyField);

  // Index each source by key
  const indexed = sources.map((s) => {
    const map = new Map<string, CanonicalRow>();
    s.rows.forEach((r) => map.set(normVal(r[keyField]), r));
    return map;
  });

  const allKeys = new Set<string>();
  indexed.forEach((m) => m.forEach((_v, k) => allKeys.add(k)));

  const rows: CompareRow[] = [];
  allKeys.forEach((k) => {
    const cells: CompareCell[] = [];
    let hasConflict = false;
    let hasMissing = false;

    unionFields.forEach((field) => {
      const values: (string | number | null)[] = indexed.map((m) => {
        const row = m.get(k);
        const raw = row ? (row[field] as string | number | null | undefined) : null;
        return raw ?? (row ? "" : null);
      });
      const normValues = values.map((v) => (v === null ? null : normVal(v)));
      const present = normValues.filter((v) => v && v.length > 0) as string[];
      const unique = Array.from(new Set(present));
      let status: ConflictStatus = "match";
      if (present.length === 0) status = "missing";
      else if (unique.length > 1) status = "conflict";
      else if (values.some((v) => v === null || v === "")) status = "missing";

      if (status === "conflict") hasConflict = true;
      if (status === "missing") hasMissing = true;

      cells.push({ field, values, status });
    });

    rows.push({ key: k, cells, hasConflict, hasMissing });
  });

  // sort keys: conflicts first
  rows.sort((a, b) => Number(b.hasConflict) - Number(a.hasConflict));

  return { rows, unionFields };
}

export type ResolutionStrategy = "keep-main" | "prefer-non-empty" | "manual";

export function buildFinalResolved(
  comparison: { rows: CompareRow[]; unionFields: string[] },
  sources: SourceDoc[],
  keyField: string,
  mainIndex: number,
  strategy: ResolutionStrategy,
  overrides: Record<string, Record<string, unknown>> = {}
) {
  const out: CanonicalRow[] = [];

  for (const r of comparison.rows) {
    const row: CanonicalRow = { [keyField]: r.key };
    for (const c of r.cells) {
      const ov = overrides[r.key]?.[c.field];
      if (strategy === "manual" && ov !== undefined) {
        row[c.field] = ov;
        continue;
      }
      const mainVal = c.values[mainIndex] ?? "";
      if (strategy === "keep-main") row[c.field] = mainVal;
      else if (strategy === "prefer-non-empty") {
        const firstNonEmpty = c.values.find((v) => strip(v).length > 0);
        row[c.field] = strip(firstNonEmpty ?? mainVal);
      }
    }
    out.push(row);
  }

  return out;
}
