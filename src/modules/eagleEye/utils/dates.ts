// src/modules/eagleEye/utils/dates.ts
export function isDateInRange(date: string, from?: string, to?: string): boolean {
  const d = new Date(date);
  if (from && d < new Date(from)) return false;
  if (to && d > new Date(to)) return false;
  return true;
}

export function overlap(fromA: string, toA: string, fromB: string, toB: string): boolean {
  const aStart = new Date(fromA).getTime();
  const aEnd = new Date(toA).getTime();
  const bStart = new Date(fromB).getTime();
  const bEnd = new Date(toB).getTime();
  return aStart <= bEnd && bStart <= aEnd;
}
