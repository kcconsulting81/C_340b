import React, { useState } from "react";
import { Card } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Line, Bar, Pie } from "react-chartjs-2";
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

const initialFinanceData = [
  { month: "Jan", revenue: 120000, cost: 80000 },
  { month: "Feb", revenue: 130000, cost: 85000 },
  { month: "Mar", revenue: 125000, cost: 83000 },
  { month: "Apr", revenue: 140000, cost: 90000 },
  { month: "May", revenue: 150000, cost: 95000 },
];

interface AnalyticsModuleProps {
  selectedArea: string;
  searchTerm: string;
}

export default function AnalyticsModule({ selectedArea, searchTerm }: AnalyticsModuleProps) {
  const [slider, setSlider] = useState(0);
  const financeData = initialFinanceData.map(d => ({
    ...d,
    revenue: d.revenue + slider * 1000,
    cost: d.cost + slider * 500
  }));

  const lineData = {
    labels: financeData.map(d => d.month),
    datasets: [
      {
        label: "Revenue",
        data: financeData.map(d => d.revenue),
        borderColor: "#2563eb",
        backgroundColor: "#2563eb22",
        fill: true,
        tension: 0.4,
      },
      {
        label: "Cost",
        data: financeData.map(d => d.cost),
        borderColor: "#ef4444",
        backgroundColor: "#ef444422",
        fill: true,
        tension: 0.4,
      }
    ]
  };

  const barData = {
    labels: financeData.map(d => d.month),
    datasets: [
      {
        label: "Profit",
        data: financeData.map(d => d.revenue - d.cost),
        backgroundColor: "#22c55e",
      }
    ]
  };

  const pieData = {
    labels: ["Revenue", "Cost", "Profit"],
    datasets: [
      {
        data: [
          financeData.reduce((sum, d) => sum + d.revenue, 0),
          financeData.reduce((sum, d) => sum + d.cost, 0),
          financeData.reduce((sum, d) => sum + (d.revenue - d.cost), 0)
        ],
        backgroundColor: ["#2563eb", "#ef4444", "#22c55e"],
      }
    ]
  };

  return (
    <div className="p-8 max-w-4xl mx-auto">
      <h1 className="text-3xl font-bold mb-6 text-red-700">Analytics</h1>
      <div className="mb-4">Area: <span className="font-semibold">{selectedArea}</span></div>
      <div className="mb-4">Search: <span className="font-semibold">{searchTerm}</span></div>
      <Card className="mb-6 p-6 bg-red-50 border-red-200">
        <h2 className="text-xl font-semibold mb-4">Finance Trends</h2>
        <Line data={lineData} />
      </Card>
      <Card className="mb-6 p-6 bg-red-50 border-red-200">
        <h2 className="text-xl font-semibold mb-4">Profit by Month</h2>
        <Bar data={barData} />
      </Card>
      <Card className="mb-6 p-6 bg-red-50 border-red-200">
        <h2 className="text-xl font-semibold mb-4">Revenue vs Cost vs Profit</h2>
        <Pie data={pieData} />
      </Card>
      <Card className="mb-6 p-6 bg-red-50 border-red-200">
        <h2 className="text-xl font-semibold mb-4">Predictive Modeling</h2>
        <label className="font-semibold mr-2">Scenario Slider:</label>
  <input type="range" min={-10} max={10} value={slider} onChange={e=>setSlider(Number(e.target.value))} className="w-64" title="Scenario Slider" placeholder="Adjust scenario" />
        <span className="ml-2">{slider > 0 ? `+${slider}` : slider}</span>
        <div className="mt-4 text-sm text-muted-foreground">Adjust the slider to model increase or decrease in revenue/cost. All charts update automatically.</div>
      </Card>
    </div>
  );
}
