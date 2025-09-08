// src/modules/eagleEye/pipelines/purchaseMappingWizard.ts
import { PurchaseUploadSchema } from '../types/io';
import { z } from 'zod';

export function validatePurchases(data: any[]): { score: string; reasons: string[]; invalidRows: number; totalRows: number } {
  let invalidRows = 0;
  let reasons: string[] = [];
  data.forEach((row, idx) => {
    const result = PurchaseUploadSchema.safeParse(row);
    if (!result.success) {
      invalidRows++;
      reasons.push(`Row ${idx + 1}: ${result.error.issues.map(i => i.message).join(', ')}`);
    }
  });
  const score = invalidRows === 0 ? 'A' : invalidRows < data.length / 10 ? 'B' : invalidRows < data.length / 3 ? 'C' : 'D';
  return { score, reasons, invalidRows, totalRows: data.length };
}

export function runPurchaseMappingWizard(uploadedData: any[]): {
  validPurchases: any[];
  invalidPurchases: any[];
  validation: ReturnType<typeof validatePurchases>;
} {
  const validation = validatePurchases(uploadedData);
  const validPurchases = uploadedData.filter((row, idx) => {
    return PurchaseUploadSchema.safeParse(row).success;
  });
  const invalidPurchases = uploadedData.filter((row, idx) => {
    return !PurchaseUploadSchema.safeParse(row).success;
  });
  return { validPurchases, invalidPurchases, validation };
}
