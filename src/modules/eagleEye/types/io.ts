// src/modules/eagleEye/types/io.ts
import { z } from 'zod';

export const ProviderUploadSchema = z.object({
  npi: z.string(),
  firstName: z.string(),
  lastName: z.string(),
  dob: z.string().optional(),
  credentialedSites: z.array(z.string()).optional(),
  effectiveFrom: z.string().optional(),
  effectiveTo: z.string().optional(),
  source: z.string().optional(),
});

export const SiteUploadSchema = z.object({
  code: z.string(),
  name: z.string(),
  cmsId: z.string().optional(),
  status: z.enum(["eligible", "ineligible"]).optional(),
  eligibleFrom: z.string().optional(),
  eligibleTo: z.string().optional(),
});

export const PurchaseUploadSchema = z.object({
  siteId: z.string(),
  ndc11: z.string(),
  ndc9: z.string(),
  date: z.string(),
  qty: z.number(),
  unitCost: z.number(),
  payer: z.string().optional(),
  source: z.string().optional(),
});

export const CatalogUploadSchema = z.object({
  ndc11: z.string(),
  ndc9: z.string(),
  price: z.number(),
  effectiveFrom: z.string().optional(),
  effectiveTo: z.string().optional(),
});

export const RestrictionUploadSchema = z.object({
  ndc9: z.string(),
  label: z.string().optional(),
  severity: z.enum(["info", "warn", "error"]),
  effectiveFrom: z.string().optional(),
  effectiveTo: z.string().optional(),
});

export type DataQualityScore = "A" | "B" | "C" | "D";

export interface DataQuality {
  score: DataQualityScore;
  reasons: string[];
  invalidRows: number;
  totalRows: number;
}
