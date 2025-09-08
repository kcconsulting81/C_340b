// src/modules/eagleEye/pipelines/siteMappingWizard.ts
import { SiteUploadSchema } from '../types/io';
import { z } from 'zod';

export function validateSites(data: any[]): { score: string; reasons: string[]; invalidRows: number; totalRows: number } {
  let invalidRows = 0;
  let reasons: string[] = [];
  data.forEach((row, idx) => {
    const result = SiteUploadSchema.safeParse(row);
    if (!result.success) {
      invalidRows++;
      reasons.push(`Row ${idx + 1}: ${result.error.issues.map(i => i.message).join(', ')}`);
    }
  });
  const score = invalidRows === 0 ? 'A' : invalidRows < data.length / 10 ? 'B' : invalidRows < data.length / 3 ? 'C' : 'D';
  return { score, reasons, invalidRows, totalRows: data.length };
}

export function runSiteMappingWizard(uploadedData: any[]): {
  validSites: any[];
  invalidSites: any[];
  validation: ReturnType<typeof validateSites>;
} {
  const validation = validateSites(uploadedData);
  const validSites = uploadedData.filter((row, idx) => {
    return SiteUploadSchema.safeParse(row).success;
  });
  const invalidSites = uploadedData.filter((row, idx) => {
    return !SiteUploadSchema.safeParse(row).success;
  });
  return { validSites, invalidSites, validation };
}
