import { CORE_SECTIONS, PolicyAnalysisSummary, PolicyDocumentRecord, SectionPresenceResult } from './policyTypes';

// Simple text normalization: collapse multiple spaces, unify line endings
function normalizeContent(content: string): string {
  return content.replace(/\r\n?/g, '\n');
}

export function analyzePolicy(doc: PolicyDocumentRecord): PolicyAnalysisSummary {
  const text = normalizeContent(doc.content);
  const lines = text.split(/\n+/);
  const lowered = text.toLowerCase();

  const sections: SectionPresenceResult[] = CORE_SECTIONS.map(sec => {
    const matches: string[] = [];
    // Match by pattern scanning lines for stronger section boundary evidence
    for (const ln of lines) {
      if (sec.patterns.some(p => p.test(ln))) {
        matches.push(ln.trim());
      }
    }
    // Fallback: any pattern anywhere in text
    if (matches.length === 0 && sec.patterns.some(p => p.test(lowered))) {
      matches.push('(inline match)');
    }
    return {
      section: sec.key,
      present: matches.length > 0,
      matches,
      suggestion: matches.length ? undefined : sec.suggestion,
    };
  });

  return {
    docId: doc.id,
    title: doc.title,
    type: doc.type,
    sections,
    missingCount: sections.filter(s => !s.present).length,
  };
}

function getChunkRange(lineCount: number, chunkSize: number, chunkIndex: number) {
  const start = chunkIndex * chunkSize;
  const end = Math.min(start + chunkSize, lineCount);
  return { start, end };
}

function diffLines(aLines: string[], bLines: string[], start: number, end: number) {
  const changes: { index: number; a?: string; b?: string }[] = [];
  for (let i = start; i < end; i++) {
    if (aLines[i] !== bLines[i]) {
      changes.push({ index: i, a: aLines[i], b: bLines[i] });
    }
  }
  return changes;
}

export function diffPolicyVersions(
  a: PolicyDocumentRecord,
  b: PolicyDocumentRecord,
  chunkSize: number = 500,
  chunkIndex: number = 0
) {
  const aLines = normalizeContent(a.content).split(/\n/);
  const bLines = normalizeContent(b.content).split(/\n/);
  const max = Math.max(aLines.length, bLines.length);

  const { start, end } = getChunkRange(max, chunkSize, chunkIndex);
  const changes = diffLines(aLines, bLines, start, end);

  return {
    changes,
    aLineCount: aLines.length,
    bLineCount: bLines.length,
    chunkIndex,
    chunkSize,
    hasMore: end < max
  };
}
