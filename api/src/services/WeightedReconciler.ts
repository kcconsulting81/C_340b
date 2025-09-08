/**
 * Advanced Weighted Reconciliation Engine
 * Supports data source prioritization and confidence-based conflict resolution
 */

export interface SourceWeight {
  source: string;
  weight: number;      // 0-1, higher = more trusted
  priority: number;    // 1-10, lower = higher priority
  reliability: number; // 0-1, historical accuracy score
}

export interface WeightedStrategy {
  name: 'weighted';
  weights: SourceWeight[];
  conflictThreshold: number; // 0-1, auto-resolve if confidence above threshold
  fallbackStrategy: 'prefer-complete' | 'prefer-recent' | 'manual-review';
}

export interface ConflictResolution {
  field: string;
  values: Array<{
    value: any;
    source: string;
    confidence: number;
    weight: number;
  }>;
  resolvedValue: any;
  resolutionMethod: string;
  confidence: number;
  requiresReview: boolean;
}

export interface WeightedReconcileResult {
  resolvedRecord: Record<string, any>;
  conflicts: ConflictResolution[];
  overallConfidence: number;
  qualityScore: number;
  reviewRequired: boolean;
  metadata: {
    sourcesUsed: string[];
    processingTime: number;
    algorithm: string;
    version: string;
  };
}

/**
 * Advanced weighted reconciliation with ML-inspired confidence scoring
 */
export class WeightedReconciler {
  private defaultWeights: Map<string, SourceWeight> = new Map();

  constructor() {
    // Initialize default source weights for 340B data
    this.setDefaultWeights();
  }

  private setDefaultWeights(): void {
    // Contract data is typically most authoritative for 340B
    this.defaultWeights.set('contract', {
      source: 'contract',
      weight: 0.9,
      priority: 1,
      reliability: 0.95
    });

    // Invoice data is reliable for actual transactions
    this.defaultWeights.set('invoice', {
      source: 'invoice',
      weight: 0.8,
      priority: 2,
      reliability: 0.85
    });

    // Dispensing records show actual usage
    this.defaultWeights.set('dispensing', {
      source: 'dispensing',
      weight: 0.7,
      priority: 3,
      reliability: 0.80
    });

    // Inventory might be less current
    this.defaultWeights.set('inventory', {
      source: 'inventory',
      weight: 0.6,
      priority: 4,
      reliability: 0.75
    });
  }

  /**
   * Perform weighted reconciliation with confidence scoring
   */
  reconcile(
    records: Array<Record<string, any>>,
    keyField: string,
    strategy: WeightedStrategy
  ): Map<string, WeightedReconcileResult> {
    const grouped = this.groupByKey(records, keyField);
    const results = new Map<string, WeightedReconcileResult>();

    for (const [key, recordGroup] of grouped) {
      const result = this.reconcileGroup(recordGroup, strategy);
      results.set(key, result);
    }

    return results;
  }

  private groupByKey(
    records: Array<Record<string, any>>,
    keyField: string
  ): Map<string, Array<Record<string, any>>> {
    const grouped = new Map<string, Array<Record<string, any>>>();

    for (const record of records) {
      const key = record[keyField];
      if (!grouped.has(key)) {
        grouped.set(key, []);
      }
      grouped.get(key)!.push(record);
    }

    return grouped;
  }

  private reconcileGroup(
    records: Array<Record<string, any>>,
    strategy: WeightedStrategy
  ): WeightedReconcileResult {
    const startTime = Date.now();
    const conflicts: ConflictResolution[] = [];
    const resolvedRecord: Record<string, any> = {};
    const sourcesUsed: string[] = [];

    // Get all unique fields across all records
    const allFields = new Set<string>();
    records.forEach(record => {
      Object.keys(record).forEach(field => allFields.add(field));
      if (record._source && !sourcesUsed.includes(record._source)) {
        sourcesUsed.push(record._source);
      }
    });

    // Resolve each field using weighted strategy
    for (const field of allFields) {
      const resolution = this.resolveField(field, records, strategy);
      resolvedRecord[field] = resolution.resolvedValue;
      
      if (resolution.values.length > 1) {
        conflicts.push(resolution);
      }
    }

    // Calculate overall quality metrics
    const overallConfidence = this.calculateOverallConfidence(conflicts);
    const qualityScore = this.calculateQualityScore(resolvedRecord, records);
    const reviewRequired = this.requiresManualReview(conflicts, strategy);

    return {
      resolvedRecord,
      conflicts,
      overallConfidence,
      qualityScore,
      reviewRequired,
      metadata: {
        sourcesUsed,
        processingTime: Date.now() - startTime,
        algorithm: 'weighted-ml-v1',
        version: '1.0.0'
      }
    };
  }

  private resolveField(
    field: string,
    records: Array<Record<string, any>>,
    strategy: WeightedStrategy
  ): ConflictResolution {
    // Collect all values for this field
    const values = records
      .filter(record => record[field] !== undefined && record[field] !== null)
      .map(record => {
        const source = record._source || 'unknown';
        const weight = this.getSourceWeight(source, strategy);
        const confidence = this.calculateFieldConfidence(record, field);
        
        return {
          value: record[field],
          source,
          confidence,
          weight: weight.weight
        };
      });

    if (values.length === 0) {
      return {
        field,
        values: [],
        resolvedValue: null,
        resolutionMethod: 'no-data',
        confidence: 0,
        requiresReview: false
      };
    }

    if (values.length === 1) {
      return {
        field,
        values,
        resolvedValue: values[0].value,
        resolutionMethod: 'single-source',
        confidence: values[0].confidence,
        requiresReview: false
      };
    }

    // Multiple values - resolve conflict
    return this.resolveConflict(field, values, strategy);
  }

  private resolveConflict(
    field: string,
    values: Array<{ value: any; source: string; confidence: number; weight: number }>,
    strategy: WeightedStrategy
  ): ConflictResolution {
    // Group identical values
    const valueGroups = new Map<string, typeof values>();
    for (const valueInfo of values) {
      const key = JSON.stringify(valueInfo.value);
      if (!valueGroups.has(key)) {
        valueGroups.set(key, []);
      }
      valueGroups.get(key)!.push(valueInfo);
    }

    // If all values are the same, no conflict
    if (valueGroups.size === 1) {
      const firstValue = values[0];
      return {
        field,
        values,
        resolvedValue: firstValue.value,
        resolutionMethod: 'consensus',
        confidence: Math.max(...values.map(v => v.confidence)),
        requiresReview: false
      };
    }

    // Calculate weighted scores for each unique value
    const scoredValues = Array.from(valueGroups.entries()).map(([valueKey, valueGroup]) => {
      const totalWeight = valueGroup.reduce((sum, v) => sum + v.weight, 0);
      const avgConfidence = valueGroup.reduce((sum, v) => sum + v.confidence, 0) / valueGroup.length;
      const sourceCount = valueGroup.length;
      
      // Combined score: weight + confidence + source agreement
      const score = (totalWeight * 0.5) + (avgConfidence * 0.3) + (sourceCount * 0.2);
      
      return {
        value: JSON.parse(valueKey),
        score,
        weight: totalWeight,
        confidence: avgConfidence,
        sources: valueGroup.map(v => v.source)
      };
    });

    // Sort by score (highest first)
    scoredValues.sort((a, b) => b.score - a.score);
    const winner = scoredValues[0];

    // Determine if manual review is needed
    const confidenceGap = scoredValues.length > 1 ? 
      winner.score - scoredValues[1].score : winner.score;
    
    const requiresReview = winner.confidence < strategy.conflictThreshold || 
                          confidenceGap < 0.2;

    return {
      field,
      values,
      resolvedValue: winner.value,
      resolutionMethod: 'weighted-scoring',
      confidence: winner.confidence,
      requiresReview
    };
  }

  private getSourceWeight(source: string, strategy: WeightedStrategy): SourceWeight {
    // Look for configured weight first
    const configuredWeight = strategy.weights.find(w => w.source === source);
    if (configuredWeight) {
      return configuredWeight;
    }

    // Fall back to default weights
    const defaultWeight = this.defaultWeights.get(source);
    if (defaultWeight) {
      return defaultWeight;
    }

    // Unknown source gets low weight
    return {
      source,
      weight: 0.3,
      priority: 10,
      reliability: 0.5
    };
  }

  private calculateFieldConfidence(record: Record<string, any>, field: string): number {
    const value = record[field];
    let confidence = 0.5; // Base confidence

    // Completeness factor
    if (value !== null && value !== undefined && value !== '') {
      confidence += 0.2;
    }

    // Data type consistency (for numbers)
    if (typeof value === 'number' && !isNaN(value)) {
      confidence += 0.1;
    }

    // String length (longer might be more descriptive)
    if (typeof value === 'string' && value.length > 5) {
      confidence += 0.1;
    }

    // Timestamp recency (if available)
    if (record._timestamp) {
      const age = Date.now() - new Date(record._timestamp).getTime();
      const daysSinceUpdate = age / (1000 * 60 * 60 * 24);
      if (daysSinceUpdate < 30) confidence += 0.1;
    }

    return Math.min(confidence, 1.0);
  }

  private calculateOverallConfidence(conflicts: ConflictResolution[]): number {
    if (conflicts.length === 0) return 1.0;

    const avgConfidence = conflicts.reduce((sum, conflict) => 
      sum + conflict.confidence, 0) / conflicts.length;
    
    // Penalize based on number of conflicts
    const conflictPenalty = Math.min(conflicts.length * 0.05, 0.3);
    
    return Math.max(avgConfidence - conflictPenalty, 0);
  }

  private calculateQualityScore(
    resolvedRecord: Record<string, any>,
    originalRecords: Array<Record<string, any>>
  ): number {
    const totalFields = Object.keys(resolvedRecord).length;
    const populatedFields = Object.values(resolvedRecord)
      .filter(value => value !== null && value !== undefined && value !== '').length;
    
    const completeness = totalFields > 0 ? populatedFields / totalFields : 0;
    
    // Bonus for having multiple source agreement
    const sourceBonus = originalRecords.length > 1 ? 0.1 : 0;
    
    return Math.min(completeness + sourceBonus, 1.0);
  }

  private requiresManualReview(
    conflicts: ConflictResolution[],
    strategy: WeightedStrategy
  ): boolean {
    // Check if any conflict requires review
    return conflicts.some(conflict => conflict.requiresReview) ||
           // Or if overall confidence is too low
           this.calculateOverallConfidence(conflicts) < strategy.conflictThreshold;
  }

  /**
   * Generate a detailed reconciliation report
   */
  generateReport(results: Map<string, WeightedReconcileResult>): string {
    const totalRecords = results.size;
    const reviewRequired = Array.from(results.values()).filter(r => r.reviewRequired).length;
    const avgConfidence = Array.from(results.values())
      .reduce((sum, r) => sum + r.overallConfidence, 0) / totalRecords;

    return `
# Weighted Reconciliation Report

## Summary
- **Total Records**: ${totalRecords}
- **Requires Review**: ${reviewRequired} (${((reviewRequired/totalRecords)*100).toFixed(1)}%)
- **Average Confidence**: ${(avgConfidence * 100).toFixed(1)}%
- **Auto-Resolved**: ${totalRecords - reviewRequired} (${(((totalRecords-reviewRequired)/totalRecords)*100).toFixed(1)}%)

## Quality Metrics
${Array.from(results.values()).map(result => 
  `- Record Confidence: ${(result.overallConfidence * 100).toFixed(1)}%, Quality: ${(result.qualityScore * 100).toFixed(1)}%`
).join('\n')}

## Conflict Analysis
${Array.from(results.entries()).map(([key, result]) => {
  if (result.conflicts.length === 0) return '';
  return `
### Record: ${key}
${result.conflicts.map(conflict => 
  `- **${conflict.field}**: ${conflict.values.length} sources, resolved via ${conflict.resolutionMethod}, confidence: ${(conflict.confidence * 100).toFixed(1)}%`
).join('\n')}`;
}).filter(Boolean).join('\n')}
`;
  }
}

// Export for use in the API
export default WeightedReconciler;
