// Minimal copy of reconciler helpers used by the API to avoid cross-package imports
export type CanonicalRow = Record<string, unknown>;

export interface SourceDoc {
  id: string;
  name: string;
  uploadedAt: number;
  headers: string[];
  rows: CanonicalRow[];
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

export interface CompareCell {
  field: string;
  values: (string | number | null)[];
  status: "match" | "conflict" | "missing";
}

export interface CompareRow {
  key: string;
  cells: CompareCell[];
  hasConflict: boolean;
  hasMissing: boolean;
}

export function buildComparison(
  sources: SourceDoc[],
  keyField: string
): { rows: CompareRow[]; unionFields: string[] } {
  const unionFields = Array.from(new Set(sources.flatMap((s) => s.headers)).values()).filter((f) => f !== keyField);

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
      let status: "match" | "conflict" | "missing" = "match";
      if (present.length === 0) status = "missing";
      else if (unique.length > 1) status = "conflict";
      else if (values.some((v) => v === null || v === "")) status = "missing";

      if (status === "conflict") hasConflict = true;
      if (status === "missing") hasMissing = true;

      cells.push({ field, values, status });
    });

    rows.push({ key: k, cells, hasConflict, hasMissing });
  });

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
