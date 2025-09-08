import { app, HttpRequest, HttpResponseInit, InvocationContext } from "@azure/functions";
import { buildComparison, buildFinalResolved, normalizeHeader, SourceDoc } from "./reconciler-core.js";

// Enhanced types for advanced reconciliation
interface SourceWeight {
  source: string;
  weight: number;      // 0-1, higher = more trusted
  priority: number;    // 1-10, lower = higher priority
  reliability: number; // 0-1, historical accuracy score
}

interface WeightedStrategy {
  name: 'weighted';
  weights: SourceWeight[];
  conflictThreshold: number; // 0-1, auto-resolve if confidence above threshold
  fallbackStrategy: 'prefer-complete' | 'prefer-recent' | 'manual-review';
}

interface ReconcileRequest {
  sources: { name: string; rows: Record<string, unknown>[] }[];
  keyField: string;
  strategy: "keep-main" | "prefer-non-empty" | "manual" | WeightedStrategy;
  overrides?: Record<string, Record<string, unknown>>;
  includeProvenance?: boolean; // currently not returned explicitly; clients can infer via _source suffix logic
  
  // Enhanced features
  enableAdvanced?: boolean;     // Enable weighted reconciliation and advanced features
  qualityScoring?: boolean;     // Include data quality metrics
  conflictAnalysis?: boolean;   // Detailed conflict resolution analysis
}

export async function reconcileHandler(req: HttpRequest, ctx: InvocationContext): Promise<HttpResponseInit> {
  try {
    const body = (await req.json()) as ReconcileRequest;
    if (!body || !Array.isArray(body.sources) || !body.keyField || !body.strategy) {
      return { status: 400, jsonBody: { error: "Invalid request. Required: sources, keyField, strategy" } };
    }

    // Enhanced validation for weighted strategy
    if (typeof body.strategy === 'object' && body.strategy.name === 'weighted') {
      if (!Array.isArray(body.strategy.weights) || body.strategy.conflictThreshold < 0 || body.strategy.conflictThreshold > 1) {
        return { status: 400, jsonBody: { error: "Invalid weighted strategy configuration" } };
      }
    }

    // Build SourceDoc[] with normalized headers
    const uploadedAt = Date.now();
    const canonSources: SourceDoc[] = body.sources.map((s, i) => {
      const headers = Array.from(new Set((s.rows[0] ? Object.keys(s.rows[0]) : []).map((h) => normalizeHeader(h))));
      return {
        id: String(i + 1),
        name: s.name,
        uploadedAt,
        headers,
        rows: s.rows.map((r) => {
          const out: Record<string, unknown> = {};
          Object.entries(r).forEach(([k, v]) => (out[normalizeHeader(k)] = v));
          // Add source metadata for weighted reconciliation
          out._source = s.name;
          out._timestamp = uploadedAt;
          return out;
        }),
      };
    });

    const keyField = normalizeHeader(body.keyField);
    const mainIndex = 0; // first source as main by default; client can order sources accordingly

    // Check if we should use advanced weighted reconciliation
    if (body.enableAdvanced && typeof body.strategy === 'object' && body.strategy.name === 'weighted') {
      return await handleWeightedReconciliation(canonSources, keyField, body.strategy, body, ctx);
    }

    // Standard reconciliation path (backward compatibility)
    const strategy = typeof body.strategy === 'string' ? body.strategy : 'prefer-non-empty';
    
    const preferred = canonSources[mainIndex]?.headers ?? canonSources[0]?.headers ?? [];
    // Simple alignment: ensure union of headers
    const aligned = canonSources.map((s) => ({
      ...s,
      headers: Array.from(new Set([...preferred, ...s.headers])),
      rows: s.rows.map((r) => {
        const nr: Record<string, unknown> = {};
        Object.keys(r).forEach((k) => (nr[k] = r[k]));
        return nr;
      }),
    }));

    const cmp = buildComparison(aligned, keyField);
    const resolvedRows = buildFinalResolved(cmp, aligned, keyField, mainIndex, strategy, body.overrides);

    const conflicts = cmp.rows.filter((r) => r.hasConflict).length;
    const missing = cmp.rows.filter((r) => r.hasMissing).length;

    return {
      status: 200,
      jsonBody: {
        success: true,
        stats: {
          sources: aligned.length,
          keys: cmp.rows.length,
          conflicts,
          missing,
          resolved: resolvedRows.length,
        },
        data: resolvedRows,
        conflicts: [], // Enhanced in weighted mode
        message: "Standard reconciliation completed successfully"
      },
    };
  } catch (err: any) {
    ctx.error?.(err);
    return { status: 500, jsonBody: { success: false, error: "Server error", details: err?.message } };
  }
}

// Advanced weighted reconciliation handler
async function handleWeightedReconciliation(
  sources: SourceDoc[],
  keyField: string, 
  strategy: WeightedStrategy,
  body: ReconcileRequest,
  ctx: InvocationContext
): Promise<HttpResponseInit> {
  try {
    // Flatten all records for weighted processing
    const allRecords: Record<string, any>[] = [];
    
    for (const source of sources) {
      for (const row of source.rows) {
        allRecords.push({
          ...row,
          _source: source.name,
          _uploadedAt: source.uploadedAt
        });
      }
    }

    // Simple weighted reconciliation (placeholder for full WeightedReconciler)
    const grouped = new Map<string, Record<string, any>[]>();
    
    // Group by key field
    for (const record of allRecords) {
      const key = record[keyField];
      if (!grouped.has(key)) {
        grouped.set(key, []);
      }
      grouped.get(key)!.push(record);
    }

    const resolvedRecords: Record<string, any>[] = [];
    const conflicts: any[] = [];
    let totalConflicts = 0;
    let reviewRequired = 0;
    let totalConfidence = 0;

    // Process each group
    for (const [key, recordGroup] of grouped) {
      if (recordGroup.length === 1) {
        // No conflict, just use the single record
        const resolved = { ...recordGroup[0] };
        delete resolved._source;
        delete resolved._uploadedAt;
        resolvedRecords.push(resolved);
        totalConfidence += 1.0;
      } else {
        // Multiple records - apply weighted resolution
        const resolved = resolveWeightedConflict(recordGroup, strategy);
        resolvedRecords.push(resolved.record);
        
        if (resolved.conflicts.length > 0) {
          conflicts.push(...resolved.conflicts);
          totalConflicts += resolved.conflicts.length;
        }
        
        if (resolved.requiresReview) {
          reviewRequired++;
        }
        
        totalConfidence += resolved.confidence;
      }
    }

    const avgConfidence = resolvedRecords.length > 0 ? totalConfidence / resolvedRecords.length : 0;
    const qualityScore = calculateQualityScore(resolvedRecords);

    return {
      status: 200,
      jsonBody: {
        success: true,
        data: resolvedRecords,
        conflicts,
        stats: {
          sources: sources.length,
          keys: grouped.size,
          conflicts: totalConflicts,
          missing: 0, // Calculate if needed
          resolved: resolvedRecords.length,
          avgConfidence: Number(avgConfidence.toFixed(3)),
          qualityScore: Number(qualityScore.toFixed(3)),
          reviewRequired
        },
        message: `Weighted reconciliation completed. ${reviewRequired} records require review.`
      }
    };

  } catch (err: any) {
    ctx.error?.(`Weighted reconciliation error: ${err.message}`);
    return { 
      status: 500, 
      jsonBody: { 
        success: false, 
        error: "Weighted reconciliation failed", 
        details: err?.message 
      } 
    };
  }
}

// Simplified weighted conflict resolution
function resolveWeightedConflict(records: Record<string, any>[], strategy: WeightedStrategy) {
  const resolved: Record<string, any> = {};
  const conflicts: any[] = [];
  let confidence = 1.0;
  let requiresReview = false;

  // Get all unique fields
  const allFields = new Set<string>();
  records.forEach(record => {
    Object.keys(record).forEach(field => {
      if (!field.startsWith('_')) {
        allFields.add(field);
      }
    });
  });

  // Resolve each field
  for (const field of allFields) {
    const values = records
      .filter(r => r[field] !== undefined && r[field] !== null && r[field] !== '')
      .map(r => ({
        value: r[field],
        source: r._source || 'unknown',
        weight: getSourceWeight(r._source, strategy)
      }));

    if (values.length === 0) {
      resolved[field] = null;
    } else if (values.length === 1) {
      resolved[field] = values[0].value;
    } else {
      // Multiple values - check for conflicts
      const uniqueValues = Array.from(new Set(values.map(v => JSON.stringify(v.value))));
      
      if (uniqueValues.length === 1) {
        // All values are the same
        resolved[field] = values[0].value;
      } else {
        // Actual conflict - resolve using weights
        const weightedValues = values.map(v => ({
          ...v,
          score: v.weight
        }));
        
        weightedValues.sort((a, b) => b.score - a.score);
        resolved[field] = weightedValues[0].value;
        
        conflicts.push({
          field,
          values: values.map(v => ({ value: v.value, source: v.source, weight: v.weight })),
          resolvedValue: weightedValues[0].value,
          resolutionMethod: 'weighted-priority',
          confidence: weightedValues[0].weight,
          requiresReview: weightedValues[0].weight < strategy.conflictThreshold
        });
        
        confidence *= weightedValues[0].weight;
        
        if (weightedValues[0].weight < strategy.conflictThreshold) {
          requiresReview = true;
        }
      }
    }
  }

  return {
    record: resolved,
    conflicts,
    confidence,
    requiresReview
  };
}

// Get source weight from strategy or defaults
function getSourceWeight(source: string, strategy: WeightedStrategy): number {
  const sourceWeight = strategy.weights.find(w => w.source === source);
  if (sourceWeight) {
    return sourceWeight.weight;
  }

  // Default weights for common 340B sources
  const defaults: Record<string, number> = {
    'contract': 0.9,
    'invoice': 0.8,
    'dispensing': 0.7,
    'inventory': 0.6
  };

  return defaults[source.toLowerCase()] || 0.5;
}

// Calculate overall quality score
function calculateQualityScore(records: Record<string, any>[]): number {
  if (records.length === 0) return 0;

  let totalScore = 0;
  
  for (const record of records) {
    const totalFields = Object.keys(record).length;
    const populatedFields = Object.values(record)
      .filter(value => value !== null && value !== undefined && value !== '').length;
    
    const completeness = totalFields > 0 ? populatedFields / totalFields : 0;
    totalScore += completeness;
  }

  return totalScore / records.length;
}

app.http("reconcile", {
  methods: ["POST"],
  authLevel: "function",
  handler: reconcileHandler,
});
