// src/modules/eagleEye/pipelines/providerMappingWizard.ts
import { ProviderUploadSchema } from '../types/io';
import { validateProviders } from '../utils/validation';

export function runProviderMappingWizard(uploadedData: any[]): {
  validProviders: any[];
  invalidProviders: any[];
  validation: ReturnType<typeof validateProviders>;
} {
  const validation = validateProviders(uploadedData);
  const validProviders = uploadedData.filter((row, idx) => {
    return ProviderUploadSchema.safeParse(row).success;
  });
  const invalidProviders = uploadedData.filter((row, idx) => {
    return !ProviderUploadSchema.safeParse(row).success;
  });
  return { validProviders, invalidProviders, validation };
}
