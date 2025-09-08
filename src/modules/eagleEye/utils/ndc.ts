// src/modules/eagleEye/utils/ndc.ts
/** Normalize any input to 11-digit NDC, accept hyphenated forms, compute ndc9 */

export function normalizeNdc11(input: string): string {
  // Remove non-digit chars, pad left if needed
  const digits = input.replace(/[^0-9]/g, "");
  if (digits.length === 11) return digits;
  if (digits.length === 10) return digits.padStart(11, "0");
  return digits;
}

export function toNdc9(ndc11: string): string {
  // NDC-11: labeler(5) + product(4) + package(2)
  const ndc = normalizeNdc11(ndc11);
  return ndc.length === 11 ? ndc.slice(0, 9) : "";
}
