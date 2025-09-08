// Receivable calculation logic for contract pharmacy financial reporting
// Replace mock logic with real calculations as needed

export type Receivable = {
  id: string;
  date: string;
  revenue: number;
  cost: number;
  fees: number;
  adjustments: number;
};

export type ReceivableSummary = {
  totalRevenue: number;
  totalCost: number;
  totalFees: number;
  totalAdjustments: number;
  margin: number;
  incrementalImpact: number;
};

export function calculateReceivableSummary(receivables: Receivable[]): ReceivableSummary {
  const totalRevenue = receivables.reduce((sum, r) => sum + r.revenue, 0);
  const totalCost = receivables.reduce((sum, r) => sum + r.cost, 0);
  const totalFees = receivables.reduce((sum, r) => sum + r.fees, 0);
  const totalAdjustments = receivables.reduce((sum, r) => sum + r.adjustments, 0);
  const margin = totalRevenue - totalCost;
  const incrementalImpact = margin - totalFees + totalAdjustments;
  return {
    totalRevenue,
    totalCost,
    totalFees,
    totalAdjustments,
    margin,
    incrementalImpact,
  };
}

// Example usage:
// const summary = calculateReceivableSummary(receivablesArray);
