// src/modules/eagleEye/components/CrosswalkCharts.tsx
import React from 'react';
import { Link } from 'react-router-dom';
import { Bar, Pie } from 'react-chartjs-2';
import { Provider, Site, Purchase, CatalogItem, Restriction } from '../types/domain';
import { Chart, ArcElement, CategoryScale, LinearScale, BarElement, PointElement, LineElement, Title, Tooltip, Legend } from 'chart.js';

Chart.register(
  ArcElement,
  CategoryScale,
  LinearScale,
  BarElement,
  PointElement,
  LineElement,
  Title,
  Tooltip,
  Legend
);
interface CrosswalkChartsProps {
  providers: Provider[];
  sites: Site[];
  purchases: Purchase[];
  catalog: CatalogItem[];
  restrictions: Restriction[];
}

export const CrosswalkCharts: React.FC<CrosswalkChartsProps> = ({ providers, sites, purchases, catalog, restrictions }) => {
  const eligibleSites = sites.filter(s => s.status === 'eligible').length;
  const ineligibleSites = sites.filter(s => s.status === 'ineligible').length;
  const sitePieData = {
    labels: ['Eligible', 'Ineligible'],
    datasets: [
      {
        data: [eligibleSites, ineligibleSites],
        backgroundColor: [
          '#8B1E41', // Mustum
          '#232023', // Charcoal
        ],
      },
    ],
  };

  const ndc9Counts: Record<string, number> = {};
  purchases.forEach(p => {
    if (p.ndc9) ndc9Counts[p.ndc9] = (ndc9Counts[p.ndc9] || 0) + 1;
  });
  const chartColors = [
    '#8B1E41', // Mustum
    '#232023', // Charcoal
    '#51C2B9', // Turquoise
    '#EF4A81', // Cerise
    '#2F246C', // Indigo
    '#F26A21', // Amber
  ];
  const ndc9BarData = {
    labels: Object.keys(ndc9Counts),
    datasets: [
      {
        label: 'Purchases by NDC9',
        data: Object.values(ndc9Counts),
        backgroundColor: chartColors.slice(0, Object.keys(ndc9Counts).length),
      },
    ],
  };

  return (
    <>
      <div className="mb-4">
        <Link to="/" className="text-blue-600 hover:underline font-semibold">← Back to Dashboard</Link>
      </div>
      <div className="grid grid-cols-1 md:grid-cols-2 gap-4 mb-4">
        <div className="bg-white rounded shadow p-4">
          <h3 className="font-bold mb-2">Site Eligibility</h3>
          <Pie data={sitePieData} />
        </div>
        <div className="bg-white rounded shadow p-4">
          <h3 className="font-bold mb-2">Purchases by NDC9</h3>
          <Bar data={ndc9BarData} />
        </div>
      </div>
    </>
  );
}
// ...existing code...
