// Mock query functions for CPFinancialDashboard
// Replace with real database queries as needed

export function getMonthlyReport() {
  return [
    { month: 'Jan 2025', revenue: 120000, cost: 90000, margin: 30000, incrementalImpact: 5000 },
    { month: 'Feb 2025', revenue: 130000, cost: 95000, margin: 35000, incrementalImpact: 6000 },
    { month: 'Mar 2025', revenue: 125000, cost: 92000, margin: 33000, incrementalImpact: 5500 },
  ];
}

export function getFeeSummary() {
  return [
    { type: 'Admin Fee', amount: 4000 },
    { type: 'Service Fee', amount: 2500 },
    { type: 'Other Fee', amount: 1200 },
  ];
}

export function getAdjustmentSummary() {
  return [
    { type: 'Reversal', amount: -800 },
    { type: 'Refund', amount: -1200 },
    { type: 'Chargeback', amount: -500 },
  ];
}

export function getNetImpact() {
  // Example calculation: sum of incremental impacts minus fees and adjustments
  const monthly = getMonthlyReport();
  const fees = getFeeSummary();
  const adjustments = getAdjustmentSummary();
  const incrementalTotal = monthly.reduce((sum, row) => sum + row.incrementalImpact, 0);
  const feeTotal = fees.reduce((sum, fee) => sum + fee.amount, 0);
  const adjustmentTotal = adjustments.reduce((sum, adj) => sum + adj.amount, 0);
  return incrementalTotal - feeTotal + adjustmentTotal;
}
