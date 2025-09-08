// src/modules/eagleEye/utils/dedupe.ts
import { Purchase } from '../types/domain';

/** Detect reversal pairs (same ndc11 + date + qty with +/− pairs) */
export function detectReversals(purchases: Purchase[]): { adjustments: Purchase[]; filtered: Purchase[] } {
  const seen = new Map<string, Purchase[]>();
  const adjustments: Purchase[] = [];
  const filtered: Purchase[] = [];

  purchases.forEach(p => {
    const key = `${p.ndc11}-${p.date}-${Math.abs(p.qty)}`;
    if (!seen.has(key)) seen.set(key, []);
    seen.get(key)!.push(p);
  });

  seen.forEach(group => {
    if (group.length === 2 && group[0].qty === -group[1].qty) {
      adjustments.push(...group);
    } else {
      filtered.push(...group);
    }
  });

  return { adjustments, filtered };
}
