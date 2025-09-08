// src/modules/eagleEye/pipelines/catalogMappingWizard.ts
import { CatalogUploadSchema } from '../types/io';
import { z } from 'zod';

export function validateCatalog(data: any[]): { score: string; reasons: string[]; invalidRows: number; totalRows: number } {
  let invalidRows = 0;
  let reasons: string[] = [];
  data.forEach((row, idx) => {
    const result = CatalogUploadSchema.safeParse(row);
    if (!result.success) {
      invalidRows++;
      reasons.push(`Row ${idx + 1}: ${result.error.issues.map(i => i.message).join(', ')}`);
    }
  });
  const score = invalidRows === 0 ? 'A' : invalidRows < data.length / 10 ? 'B' : invalidRows < data.length / 3 ? 'C' : 'D';
  return { score, reasons, invalidRows, totalRows: data.length };
}

export function runCatalogMappingWizard(uploadedData: any[]): {
  validCatalog: any[];
  invalidCatalog: any[];
  validation: ReturnType<typeof validateCatalog>;
} {
  const validation = validateCatalog(uploadedData);
  const validCatalog = uploadedData.filter((row, idx) => {
    return CatalogUploadSchema.safeParse(row).success;
  });
  const invalidCatalog = uploadedData.filter((row, idx) => {
    return !CatalogUploadSchema.safeParse(row).success;
  });
  return { validCatalog, invalidCatalog, validation };
}
