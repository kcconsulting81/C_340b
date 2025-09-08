import React, { useEffect, useState } from 'react';
import { getMonthlyReport, getFeeSummary, getAdjustmentSummary, getNetImpact } from '../db/queries';
import '../App.css';

const CPFinancialDashboard: React.FC = () => {
	const [monthlyReport, setMonthlyReport] = useState<
		{ month: string; revenue: number; cost: number; margin: number; incrementalImpact: number }[]
	>([]);
	const [feeSummary, setFeeSummary] = useState<{ type: string; amount: number }[]>([]);
	const [adjustmentSummary, setAdjustmentSummary] = useState<{ type: string; amount: number }[]>([]);
	const [netImpact, setNetImpact] = useState<number | null>(null);

	useEffect(() => {
		// Fetch data from queries (replace with actual async calls if needed)
		setMonthlyReport(getMonthlyReport());
		setFeeSummary(getFeeSummary());
		setAdjustmentSummary(getAdjustmentSummary());
		setNetImpact(getNetImpact());
	}, []);

	return (
		<div className="p-6 bg-white rounded shadow-md">
			<h2 className="text-2xl font-bold mb-4">Contract Pharmacy Financial Dashboard</h2>

			<section className="mb-6">
				<h3 className="text-xl font-semibold mb-2">Monthly Financial Report</h3>
				<table className="min-w-full table-auto border">
					<thead>
						<tr>
							<th className="border px-2 py-1">Month</th>
							<th className="border px-2 py-1">Revenue</th>
							<th className="border px-2 py-1">Cost</th>
							<th className="border px-2 py-1">Margin</th>
							<th className="border px-2 py-1">Incremental Impact</th>
						</tr>
					</thead>
					<tbody>
						{monthlyReport.map((row: any, idx: number) => (
							<tr key={idx}>
								<td className="border px-2 py-1">{row.month}</td>
								<td className="border px-2 py-1">${row.revenue.toLocaleString()}</td>
								<td className="border px-2 py-1">${row.cost.toLocaleString()}</td>
								<td className="border px-2 py-1">${row.margin.toLocaleString()}</td>
								<td className="border px-2 py-1">${row.incrementalImpact.toLocaleString()}</td>
							</tr>
						))}
					</tbody>
				</table>
			</section>

			<section className="mb-6">
				<h3 className="text-xl font-semibold mb-2">Fee Summary</h3>
				<table className="min-w-full table-auto border">
					<thead>
						<tr>
							<th className="border px-2 py-1">Fee Type</th>
							<th className="border px-2 py-1">Amount</th>
						</tr>
					</thead>
					<tbody>
						{feeSummary.map((fee: any, idx: number) => (
							<tr key={idx}>
								<td className="border px-2 py-1">{fee.type}</td>
								<td className="border px-2 py-1">${fee.amount.toLocaleString()}</td>
							</tr>
						))}
					</tbody>
				</table>
			</section>

			<section className="mb-6">
				<h3 className="text-xl font-semibold mb-2">Adjustment Summary</h3>
				<table className="min-w-full table-auto border">
					<thead>
						<tr>
							<th className="border px-2 py-1">Adjustment Type</th>
							<th className="border px-2 py-1">Amount</th>
						</tr>
					</thead>
					<tbody>
						{adjustmentSummary.map((adj: any, idx: number) => (
							<tr key={idx}>
								<td className="border px-2 py-1">{adj.type}</td>
								<td className="border px-2 py-1">${adj.amount.toLocaleString()}</td>
							</tr>
						))}
					</tbody>
				</table>
			</section>

			<section>
				<h3 className="text-xl font-semibold mb-2">Net Impact</h3>
				<div className="text-lg font-bold">
					{netImpact !== null ? `$${netImpact.toLocaleString()}` : 'Loading...'}
				</div>
			</section>
		</div>
	);
};

export default CPFinancialDashboard;
