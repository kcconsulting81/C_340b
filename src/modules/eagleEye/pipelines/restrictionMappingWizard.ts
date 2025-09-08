// src/modules/eagleEye/pipelines/restrictionMappingWizard.ts
import { RestrictionUploadSchema } from '../types/io';
import { z } from 'zod';

export function validateRestrictions(data: any[]): { score: string; reasons: string[]; invalidRows: number; totalRows: number } {
  let invalidRows = 0;
  let reasons: string[] = [];
  data.forEach((row, idx) => {
    const result = RestrictionUploadSchema.safeParse(row);
    if (!result.success) {
      invalidRows++;
      reasons.push(`Row ${idx + 1}: ${result.error.issues.map(i => i.message).join(', ')}`);
    }
  });
  const score = invalidRows === 0 ? 'A' : invalidRows < data.length / 10 ? 'B' : invalidRows < data.length / 3 ? 'C' : 'D';
  return { score, reasons, invalidRows, totalRows: data.length };
}

export function runRestrictionMappingWizard(uploadedData: any[]): {
  validRestrictions: any[];
  invalidRestrictions: any[];
  validation: ReturnType<typeof validateRestrictions>;
} {
  const validation = validateRestrictions(uploadedData);
  const validRestrictions = uploadedData.filter((row, idx) => {
    return RestrictionUploadSchema.safeParse(row).success;
  });
  const invalidRestrictions = uploadedData.filter((row, idx) => {
    return !RestrictionUploadSchema.safeParse(row).success;
  });
  return { validRestrictions, invalidRestrictions, validation };
}
