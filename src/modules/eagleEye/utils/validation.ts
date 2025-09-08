// src/modules/eagleEye/utils/validation.ts
import { z } from 'zod';
import { ProviderUploadSchema, SiteUploadSchema, PurchaseUploadSchema, CatalogUploadSchema, RestrictionUploadSchema } from '../types/io';

export function validateProviders(data: any[]): { score: string; reasons: string[]; invalidRows: number; totalRows: number } {
  let invalidRows = 0;
  let reasons: string[] = [];
  data.forEach((row, idx) => {
    const result = ProviderUploadSchema.safeParse(row);
    if (!result.success) {
      invalidRows++;
      reasons.push(`Row ${idx + 1}: ${result.error.issues.map(i => i.message).join(', ')}`);
    }
  });
  const score = invalidRows === 0 ? 'A' : invalidRows < data.length / 10 ? 'B' : invalidRows < data.length / 3 ? 'C' : 'D';
  return { score, reasons, invalidRows, totalRows: data.length };
}

// Repeat for sites, purchases, catalog, restrictions as needed
