// src/lib/reversalCleaner.ts

export type ClaimRow = {
  [key: string]: any;
  ChargeID?: string;
  TransactionID?: string;
  OrderNumber?: string;
  MR_Num?: string;
  Visit_Num?: string;
  NDC?: string;
  Insurance?: string;
  Insurance2?: string;
  Insurance3?: string;
  Amount?: string | number | null;
  Quantity?: string | number | null;
  PatientType?: string;
};

export type RemovedPair = {
  pairId: string;
  positive: ClaimRow;
  negative: ClaimRow;
};

export type ReversalCleanResult = {
  removedPairs: RemovedPair[];
  unmatchedRefunds: ClaimRow[];
  cleaned: ClaimRow[];
};

function normalizeNumber(val: any): number | null {
  if (val == null || val === '') return null;
  let str = String(val).replace(/[$,()]/g, '').trim();
  if (str.startsWith('-')) return parseFloat(str);
  if (str.includes('(') && str.includes(')')) return -parseFloat(str.replace(/[()]/g, ''));
  return parseFloat(str);
}

function trimOrNull(val: any): string | null {
  if (val == null) return null;
  let s = String(val).trim();
  return s === '' ? null : s;
}

function getGroupKey(row: ClaimRow): string {
  return [
    trimOrNull(row.MR_Num),
    trimOrNull(row.Visit_Num),
    trimOrNull(row.NDC),
    trimOrNull(row.Insurance) || trimOrNull(row.Insurance2) || trimOrNull(row.Insurance3)
  ].join('|');
}

function getId(row: ClaimRow): string | null {
  return trimOrNull(row.ChargeID) || trimOrNull(row.TransactionID) || trimOrNull(row.OrderNumber);
}

function isNegative(row: ClaimRow): boolean {
  const amt = normalizeNumber(row.Amount);
  const qty = normalizeNumber(row.Quantity);
  return (amt != null && amt < 0) || (qty != null && qty < 0);
}

function isPositive(row: ClaimRow): boolean {
  const amt = normalizeNumber(row.Amount);
  const qty = normalizeNumber(row.Quantity);
  return (amt != null && amt > 0) || (qty != null && qty > 0);
}

function amountsMatch(a: number | null, b: number | null): boolean {
  if (a == null || b == null) return false;
  return Math.abs(Math.abs(a) - Math.abs(b)) <= 0.01;
}

function quantitiesMatch(a: number | null, b: number | null): boolean {
  if (a == null || b == null) return false;
  return Math.abs(Math.abs(a) - Math.abs(b)) <= 0.01;
}

export function reversalCleaner(rows: ClaimRow[]): ReversalCleanResult {
  const usedNegatives = new Set<number>();
  const removedPairs: RemovedPair[] = [];
  const unmatchedRefunds: ClaimRow[] = [];
  const cleaned: ClaimRow[] = [];

  // Normalize all rows
  const normalizedRows = rows.map((row, idx) => ({
    ...row,
    Amount: normalizeNumber(row.Amount),
    Quantity: normalizeNumber(row.Quantity),
    _idx: idx
  }));

  // Index by ID
  const idMap = new Map<string, ClaimRow[]>();
  normalizedRows.forEach(row => {
    const id = getId(row);
    if (id) {
      if (!idMap.has(id)) idMap.set(id, []);
      idMap.get(id)!.push(row);
    }
  });

  // Pair by ID first
  normalizedRows.forEach((row, idx) => {
    if (!isPositive(row)) return;
    const id = getId(row);
    if (id && idMap.has(id)) {
      const candidates = idMap.get(id)!.filter(r => isNegative(r) && !usedNegatives.has(r._idx));
      for (const neg of candidates) {
        if (
          amountsMatch(normalizeNumber(row.Amount), normalizeNumber(neg.Amount)) ||
          quantitiesMatch(normalizeNumber(row.Quantity), normalizeNumber(neg.Quantity))
        ) {
          removedPairs.push({ pairId: `ID:${id}`, positive: row, negative: neg });
          usedNegatives.add(neg._idx);
          usedNegatives.add(row._idx);
          return;
        }
      }
    }
  });

  // Pair by group key
  const groupMap = new Map<string, ClaimRow[]>();
  normalizedRows.forEach(row => {
    const key = getGroupKey(row);
    if (!groupMap.has(key)) groupMap.set(key, []);
    groupMap.get(key)!.push(row);
  });

  normalizedRows.forEach((row, idx) => {
    if (!isPositive(row) || usedNegatives.has(row._idx)) return;
    const key = getGroupKey(row);
    const group = groupMap.get(key)!;
    const candidates = group.filter(r => isNegative(r) && !usedNegatives.has(r._idx));
    // Prefer Amount match
    for (const neg of candidates) {
      if (amountsMatch(normalizeNumber(row.Amount), normalizeNumber(neg.Amount))) {
        removedPairs.push({ pairId: `GROUP:${key}`, positive: row, negative: neg });
        usedNegatives.add(neg._idx);
        usedNegatives.add(row._idx);
        return;
      }
    }
    // Fallback to Quantity match
    for (const neg of candidates) {
      if (quantitiesMatch(normalizeNumber(row.Quantity), normalizeNumber(neg.Quantity))) {
        removedPairs.push({ pairId: `GROUP:${key}`, positive: row, negative: neg });
        usedNegatives.add(neg._idx);
        usedNegatives.add(row._idx);
        return;
      }
    }
  });

  // Collect unmatched negatives
  normalizedRows.forEach(row => {
    if (isNegative(row) && !usedNegatives.has(row._idx)) {
      unmatchedRefunds.push(row);
    }
  });

  // Cleaned = everything not paired
  normalizedRows.forEach(row => {
    if (!usedNegatives.has(row._idx)) {
      cleaned.push(row);
    }
  });

  return { removedPairs, unmatchedRefunds, cleaned };
}

// Helper to flag Outpatient/Emergency rows
export function flagOutpatientEmergency(rows: ClaimRow[]): ClaimRow[] {
  return rows.filter(row => {
    const pt = trimOrNull(row.PatientType);
    return pt && /outpatient|emergency/i.test(pt);
  });
}

// --- Unit Tests ---
if (process.env.NODE_ENV === 'test') {
  const testRows: ClaimRow[] = [
    { ChargeID: 'A1', Amount: '100', Quantity: '1' },
    { ChargeID: 'A1', Amount: '-100', Quantity: '-1' },
    { MR_Num: 'M1', Visit_Num: 'V1', NDC: 'N1', Insurance: 'I1', Amount: '50', Quantity: '2' },
    { MR_Num: 'M1', Visit_Num: 'V1', NDC: 'N1', Insurance: 'I1', Amount: '-50', Quantity: '-2' },
    { MR_Num: 'M1', Visit_Num: 'V1', NDC: 'N1', Insurance: 'I1', Amount: '-49.99', Quantity: '-2' },
    { PatientType: 'Outpatient', Amount: '10' }
  ];
  const result = reversalCleaner(testRows);
  console.assert(result.removedPairs.length === 2, 'Should find 2 pairs');
  console.assert(result.unmatchedRefunds.length === 1, 'Should find 1 unmatched refund');
  console.assert(result.cleaned.length === 3, 'Should have 3 cleaned rows');
  const flagged = flagOutpatientEmergency(testRows);
  console.assert(flagged.length === 1 && flagged[0].PatientType === 'Outpatient', 'Should flag Outpatient');
}
