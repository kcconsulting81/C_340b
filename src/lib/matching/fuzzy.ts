import { compareTwoStrings } from 'string-similarity';

export function bestStringMatch(source: string, candidates: string[]) {
  let best = { value: undefined as string|undefined, score: 0 };
  const src = (source||'').toUpperCase();
  for (const c of candidates) {
    const score = compareTwoStrings(src, (c||'').toUpperCase());
    if (score > best.score) best = { value: c, score };
  }
  return best;
}
