// src/modules/eagleEye/utils/autoMapHeaders.ts
import { headerMap } from './headerMap';

/**
 * Auto-maps raw data headers to canonical field names using headerMap.
 * Returns new rows with mapped keys, preserving unmapped keys as-is.
 */
export function autoMapHeaders<T extends Record<string, any>>(rows: T[]): Record<string, any>[] {
  if (!rows.length) return [];
  return rows.map(row => {
    const mapped: Record<string, any> = {};
    for (const key of Object.keys(row)) {
      const canonical = headerMap[key.trim()] ?? key.trim();
      mapped[canonical] = row[key];
    }
    return mapped;
  });
}
