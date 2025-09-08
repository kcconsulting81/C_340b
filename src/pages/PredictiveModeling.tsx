import React, { useState, useMemo } from "react";
import { FileUpload } from "../components/FileUpload";
import Papa from "papaparse";
import jsPDF from "jspdf";
import { Bar, Pie } from "react-chartjs-2";

function ScenarioBarChart({ summary }) {
  const data = {
    labels: ["DSH 340B", "DSH GPO", "DSH WAC", "RRC 340B", "RRC GPO", "Exit GPO"],
    datasets: [
      {
        label: "Spend",
        data: [
          summary.dshSpend340b,
          summary.dshSpendGpo,
          summary.dshSpendWac,
          summary.rrcSpend340b,
          summary.rrcSpendGpo,
          summary.exitSpendGpo
        ],
        backgroundColor: ["#6366f1", "#10b981", "#f59e42", "#2563eb", "#a78bfa", "#fbbf24"],
      },
    ],
  };
  return <Bar data={data} options={{ responsive: true, plugins: { legend: { display: false } } }} />;
}

function TopNdcPieChart({ ndcs }) {
  const data = {
    labels: ndcs.map(n => n.ndc),
    datasets: [
      {
        data: ndcs.map(n => n.b_total + n.gpo_total + n.wac_total),
        backgroundColor: ["#6366f1", "#10b981", "#f59e42", "#ef4444", "#a78bfa", "#f472b6", "#34d399", "#fbbf24", "#eab308", "#3b82f6"],
      },
    ],
  };
  return <Pie data={data} options={{ responsive: true, plugins: { legend: { position: "right" } } }} />;
}

function AIRecommendations({ ndcBreakdown }) {
  const orphanNDCs = ndcBreakdown.filter(n => n.orphan);
  const orphanSpend = orphanNDCs.reduce((sum, n) => sum + n.b_total + n.gpo_total + n.wac_total, 0);
  return (
    <div className="mb-8 p-4 bg-green-50 rounded">
      <h2 className="text-lg font-bold mb-2">AI-Based Recommendations</h2>
      <ul className="list-disc ml-6 mb-2">
        <li>Consider moving orphan drugs ({orphanNDCs.map(n => n.ndc).join(", ")}) to a DSH hospital to preserve 340B savings.</li>
        <li>Estimated orphan drug impact: ${orphanSpend.toLocaleString(undefined, {minimumFractionDigits: 2})}</li>
        <li>Mitigation: Increase GPO contract negotiation, optimize formulary, and review alternative funding sources.</li>
        <li>Site impact: Loss of 340B savings for non-orphan drugs, increased spend at GPO/WAC rates.</li>
      </ul>
    </div>
  );
}

export default function PredictiveModeling() {
  const [showTotals, setShowTotals] = useState(false);
  const [scenario, setScenario] = useState("rrc");
  const [purchaseData, setPurchaseData] = useState([]);
  const [catalogData, setCatalogData] = useState([]);
  const [orphanData, setOrphanData] = useState([]);
  const [impact, setImpact] = useState(null);
  const [analysisCreated, setAnalysisCreated] = useState(false);
  const [showTopNDCs, setShowTopNDCs] = useState(false);

  function handleScenarioChange(e) {
    setScenario(e.target.value);
    setImpact(null);
  }

  // Helper: identify and skip any "Grand Total" rows (including known sentinel NDC)
  function isGrandTotalRow(row: any): boolean {
    if (!row) return true;
    const ndc = String(row["NDC"] ?? "").trim();
    // Known total line in provided dataset
    if (ndc === "96705042300") return true;
    // Generic check: if any cell contains the phrase "Grand Total"
    const values = Object.values(row).map(v => String(v ?? "").trim().toLowerCase());
    if (values.some(v => v === "grand total" || v.includes("grand total"))) return true;
    return false;
  }

  function parseCsvFile(file, setter) {
    const reader = new FileReader();
    reader.onload = (e) => {
      const text = e.target?.result;
      Papa.parse(text, {
        header: true,
        skipEmptyLines: true,
        complete: (results) => {
          const data = Array.isArray(results.data) ? results.data.slice(2) : results.data;
          // Remove any trailing or embedded Grand Total rows before storing
          const cleaned = (Array.isArray(data) ? data : []).filter(r => !isGrandTotalRow(r));
          setter(cleaned);
        },
      });
    };
    reader.readAsText(file);
  }

  function onPurchaseFiles(files) {
    if (files.length === 0) return;
    parseCsvFile(files[0], setPurchaseData);
  }
  function onCatalogFiles(files) {
    if (files.length === 0) return;
    parseCsvFile(files[0], setCatalogData);
  }
  function onOrphanFiles(files) {
    if (files.length === 0) return;
    parseCsvFile(files[0], setOrphanData);
  }

  // Helper: Breakdown by Drug
  const breakdownByDrug = useMemo(() => {
    return purchaseData.reduce((acc, row) => {
      const drug = row["Drug"] || row["NDC"] || "Unknown";
      const amt = parseFloat(row["PurchaseAmount"] || "0");
      acc[drug] = (acc[drug] || 0) + amt;
      return acc;
    }, {});
  }, [purchaseData]);

  // Helper: Breakdown by Account Type
  const breakdownByAccountType = useMemo(() => {
    if (purchaseData.length > 0 && "AccountType" in purchaseData[0] && "Price" in purchaseData[0] && "Quantity" in purchaseData[0]) {
      return purchaseData.reduce((acc, row) => {
        const type = row["AccountType"] || "Unknown";
        const total = (parseFloat(row["Price"]) || 0) * (parseFloat(row["Quantity"]) || 0);
        acc[type] = (acc[type] || 0) + total;
        return acc;
      }, {});
    }
    return null;
  }, [purchaseData]);

  // Helper: Chart Data
  const chartData = useMemo(() => {
    const labels = Object.keys(breakdownByDrug);
    const data = Object.values(breakdownByDrug);
    return {
      labels,
      datasets: [
        {
          label: "Total Purchases",
          data,
          backgroundColor: "#2563eb",
        },
      ],
    };
  }, [breakdownByDrug]);

  // Helper: Parse and breakdown for 340B, GPO, WAC using spreadsheet columns
  const ndcBreakdown = useMemo(() => {
    if (purchaseData.length === 0) return [];
    return purchaseData.map(row => {
      // Use exact column names from the uploaded CSV
      const ndc = row["NDC"] || "Unknown";
      const b_packages = parseFloat(String(row["340b Sum of Pkgs"] ?? "0").toString().replace(/,/g, "")) || 0;
      const b_avg_price = parseFloat(String(row["340b Average of Price"] ?? "0").toString().replace(/[^\d.\-]/g, "")) || 0;
      const b_amount_raw = parseFloat(String(row["340b Sum of Amount"] ?? "0").toString().replace(/[^\d.\-]/g, ""));
      const b_total = Number.isFinite(b_amount_raw) && b_amount_raw !== 0 ? b_amount_raw : (b_packages * b_avg_price);

      const gpo_packages = parseFloat(String(row["GPO Sum of Pkgs"] ?? "0").toString().replace(/,/g, "")) || 0;
      const gpo_avg_price = parseFloat(String(row["GPO Average of Price"] ?? "0").toString().replace(/[^\d.\-]/g, "")) || 0;
      const gpo_amount_raw = parseFloat(String(row["GPO Sum of Amount"] ?? "0").toString().replace(/[^\d.\-]/g, ""));
      const gpo_total = Number.isFinite(gpo_amount_raw) && gpo_amount_raw !== 0 ? gpo_amount_raw : (gpo_packages * gpo_avg_price);

      const wac_packages = parseFloat(String(row["WAC Sum of Pkgs"] ?? "0").toString().replace(/,/g, "")) || 0;
      const wac_avg_price = parseFloat(String(row["WAC Average of Price"] ?? "0").toString().replace(/[^\d.\-]/g, "")) || 0;
      const wac_amount_raw = parseFloat(String(row["WAC Sum of Amount"] ?? "0").toString().replace(/[^\d.\-]/g, ""));
      const wac_total = Number.isFinite(wac_amount_raw) && wac_amount_raw !== 0 ? wac_amount_raw : (wac_packages * wac_avg_price);
      const orphan = (row["NDC is Orphan"] || "NO").toString().toLowerCase() === "yes";
      return {
        ndc,
        b_packages,
        b_avg_price,
        b_total,
        gpo_packages,
        gpo_avg_price,
        gpo_total,
        wac_packages,
        wac_avg_price,
        wac_total,
        orphan
      };
    });
  }, [purchaseData]);

  // Helper: Totals for each pricing type
  const totals = useMemo(() => {
    return ndcBreakdown.reduce(
      (acc, row) => {
        acc.b_total += row.b_total;
        acc.gpo_total += row.gpo_total;
        acc.wac_total += row.wac_total;
        return acc;
      },
      { b_total: 0, gpo_total: 0, wac_total: 0 }
    );
  }, [ndcBreakdown]);

  // Scenario calculations for summary table
  const scenarioSummary = useMemo(() => {
    let dshSpend340b = 0, dshSpendGpo = 0, dshSpendWac = 0;
    let rrcSpend340b = 0, rrcSpendGpo = 0;
    let exitSpendGpo = 0;
    let totalDSH = 0, totalRRC = 0, totalExit = 0;
    ndcBreakdown.forEach(row => {
      // DSH scenario: direct totals
      dshSpend340b += row.b_total;
      dshSpendGpo += row.gpo_total;
      dshSpendWac += row.wac_total;
      // DSH total
      totalDSH += row.b_total + row.gpo_total + row.wac_total;
      // RRC scenario
      if (row.orphan) {
        // All packages (B, E, H) × GPO avg price
        rrcSpendGpo += (row.b_packages + row.gpo_packages + row.wac_packages) * row.gpo_avg_price;
        // RRC total
        totalRRC += (row.b_packages + row.gpo_packages + row.wac_packages) * row.gpo_avg_price;
      } else {
        // 340B spend as above, GPO spend = (E + H) × F
        rrcSpend340b += row.b_total;
        rrcSpendGpo += (row.gpo_packages + row.wac_packages) * row.gpo_avg_price;
        // RRC total
        totalRRC += row.b_total + (row.gpo_packages + row.wac_packages) * row.gpo_avg_price;
      }
      // Program Exit: all packages × GPO avg price
      exitSpendGpo += (row.b_packages + row.gpo_packages + row.wac_packages) * row.gpo_avg_price;
      totalExit += (row.b_packages + row.gpo_packages + row.wac_packages) * row.gpo_avg_price;
    });
    return {
      dshSpend340b,
      dshSpendGpo,
      dshSpendWac,
      rrcSpend340b,
      rrcSpendGpo,
      exitSpendGpo,
      totalDSH,
      totalRRC,
      totalExit
    };
  }, [ndcBreakdown]);

  // Export CSV
  function exportCSV() {
    if (!purchaseData || purchaseData.length === 0) return;
    const headers = Object.keys(purchaseData[0]);
    const csvRows = [headers.join(",")].concat(
      purchaseData.map(row => headers.map(h => row[h]).join(","))
    );
    const csvContent = "data:text/csv;charset=utf-8," + csvRows.join("\n");
    const link = document.createElement("a");
    link.setAttribute("href", csvContent);
    link.setAttribute("download", "impact_breakdown.csv");
    document.body.appendChild(link);
    link.click();
    document.body.removeChild(link);
  }

  // Export PDF
  function exportPDF() {
    const doc = new jsPDF();
    doc.text("Predictive Analytics Impact Report", 10, 10);
    doc.text(`Scenario: ${scenario === "rrc" ? "RRC Conversion" : "Program Exit"}`, 10, 20);
    doc.text(`Total Impact: $${impact?.toLocaleString()}`, 10, 30);
    let y = 40;
    doc.text("Breakdown by Drug:", 10, y);
    y += 10;
    Object.entries(breakdownByDrug).forEach(([drug, amt], i) => {
      doc.text(`${drug}: $${Number(amt).toLocaleString()}`, 10, y + i * 8);
    });
    doc.save("impact_report.pdf");
  }

  // Debug: Show parsed keys from first row
  const parsedKeys = useMemo(() => {
    if (purchaseData.length === 0) return [];
    return Object.keys(purchaseData[0]);
  }, [purchaseData]);

  // Helper: Get top NDCs by impact
  // Top impact NDCs: those with highest increase in cost (Program Exit - DSH)
  const topNDCs = useMemo(() => {
    return [...ndcBreakdown]
      .map(row => {
        // DSH Spend: sum of all totals
        const dshSpend = row.b_total + row.gpo_total + row.wac_total;
        // RRC Spend: orphan = all packages * GPO avg price, non-orphan = 340B total + (GPO+WAC packages * GPO avg price)
        let rrcSpend = 0;
        if (row.orphan) {
          rrcSpend = (row.b_packages + row.gpo_packages + row.wac_packages) * row.gpo_avg_price;
        } else {
          rrcSpend = row.b_total + (row.gpo_packages + row.wac_packages) * row.gpo_avg_price;
        }
        // Program Exit Spend: all packages * GPO avg price
        const exitSpend = (row.b_packages + row.gpo_packages + row.wac_packages) * row.gpo_avg_price;
        // Cost increases
        const rrcIncrease = rrcSpend - dshSpend;
        const exitIncrease = exitSpend - dshSpend;
        return {
          ...row,
          dshSpend,
          rrcSpend,
          exitSpend,
          rrcIncrease,
          exitIncrease
        };
      })
      .sort((a, b) => b.exitIncrease - a.exitIncrease)
      .slice(0, 10);
  }, [ndcBreakdown]);

  if (showTotals) {
    return (
      <div className="p-8 max-w-5xl mx-auto">
        <h1 className="text-2xl font-bold mb-4">Scenario Totals & Impact</h1>
        <div className="mb-6">
          <table className="min-w-full text-sm border">
            <thead>
              <tr className="bg-gray-100">
                <th className="px-2 py-1 border">Scenario</th>
                <th className="px-2 py-1 border">Total Spend</th>
              </tr>
            </thead>
            <tbody>
              <tr>
                <td className="px-2 py-1 border">DSH</td>
                <td className="px-2 py-1 border">${scenarioSummary.totalDSH.toLocaleString(undefined, {minimumFractionDigits: 2})}</td>
              </tr>
              <tr>
                <td className="px-2 py-1 border">RRC</td>
                <td className="px-2 py-1 border">${scenarioSummary.totalRRC.toLocaleString(undefined, {minimumFractionDigits: 2})}</td>
              </tr>
              <tr>
                <td className="px-2 py-1 border">Program Exit</td>
                <td className="px-2 py-1 border">${scenarioSummary.totalExit.toLocaleString(undefined, {minimumFractionDigits: 2})}</td>
              </tr>
            </tbody>
          </table>
        </div>
        <button className="bg-green-600 text-white px-4 py-2 rounded mb-6" onClick={() => setAnalysisCreated(true)}>
          Create Analysis & Show Summary
        </button>
        {analysisCreated && (
          <div className="mb-8 p-4 bg-blue-50 rounded">
            <h2 className="text-lg font-bold mb-2">Analysis Summary</h2>
            <ScenarioBarChart summary={scenarioSummary} />
            <button className="bg-purple-600 text-white px-4 py-2 rounded mt-4" onClick={() => setShowTopNDCs(true)}>
              Show Top Impact NDCs
            </button>
          </div>
        )}
        {showTopNDCs && (
          <div className="mb-8 p-4 bg-yellow-50 rounded">
            <h2 className="text-lg font-bold mb-2">Top Impact NDCs (by cost increase)</h2>
            <TopNdcPieChart ndcs={topNDCs} />
            <table className="min-w-full text-sm border mb-6">
              <thead>
                <tr className="bg-gray-100">
                  <th className="px-2 py-1 border">NDC</th>
                  <th className="px-2 py-1 border">Orphan</th>
                  <th className="px-2 py-1 border">DSH Spend</th>
                  <th className="px-2 py-1 border">RRC Spend</th>
                  <th className="px-2 py-1 border">RRC Increase</th>
                  <th className="px-2 py-1 border">Program Exit Spend</th>
                  <th className="px-2 py-1 border">Exit Increase</th>
                </tr>
              </thead>
              <tbody>
                {topNDCs.map((row, idx) => (
                  <tr key={row.ndc + idx} className={row.orphan ? "bg-yellow-100" : ""}>
                    <td className="px-2 py-1 border">{row.ndc}</td>
                    <td className="px-2 py-1 border text-center">{row.orphan ? "🟡 Orphan" : ""}</td>
                    <td className="px-2 py-1 border">${row.dshSpend.toLocaleString(undefined, {minimumFractionDigits: 2})}</td>
                    <td className="px-2 py-1 border">${row.rrcSpend.toLocaleString(undefined, {minimumFractionDigits: 2})}</td>
                    <td className="px-2 py-1 border font-bold text-orange-600">${row.rrcIncrease.toLocaleString(undefined, {minimumFractionDigits: 2})}</td>
                    <td className="px-2 py-1 border">${row.exitSpend.toLocaleString(undefined, {minimumFractionDigits: 2})}</td>
                    <td className="px-2 py-1 border font-bold text-red-600">${row.exitIncrease.toLocaleString(undefined, {minimumFractionDigits: 2})}</td>
                  </tr>
                ))}
              </tbody>
            </table>
            <button className="bg-gray-600 text-white px-4 py-2 rounded" onClick={() => setShowTopNDCs(false)}>
              Hide Top Impact NDCs
            </button>
          </div>
        )}
        <AIRecommendations ndcBreakdown={ndcBreakdown} />
        <button className="bg-blue-600 text-white px-4 py-2 rounded" onClick={() => setShowTotals(false)}>Back to Modeling</button>
      </div>
    );
  }

  return (
    <div className="p-8 max-w-3xl mx-auto">
      <button className="bg-blue-600 text-white px-4 py-2 rounded mb-6 pm-mb-2rem" onClick={() => setShowTotals(true)}>
        View Totals & Impact
      </button>
      <h1 className="text-2xl font-bold mb-4">Predictive Analytics: RRC/Program Exit Modeling</h1>
      <div className="mb-6">
        <label htmlFor="scenario-select" className="block mb-2 font-semibold">Select Scenario</label>
        <select
          id="scenario-select"
          value={scenario}
          onChange={handleScenarioChange}
          className="border rounded px-3 py-2 mb-4"
        >
          <option value="rrc">RRC Conversion</option>
          <option value="exit">Program Exit</option>
        </select>
      </div>
      <div className="mb-6 grid grid-cols-1 md:grid-cols-3 gap-4">
        <FileUpload onFilesChange={onPurchaseFiles} acceptedTypes={[".csv"]} title="Upload Purchase Data (CSV)" description="Upload your purchase data as a CSV file." />
        <FileUpload onFilesChange={onCatalogFiles} acceptedTypes={[".csv"]} title="Upload Catalog List (CSV)" description="Upload your catalog list as a CSV file." />
        <FileUpload onFilesChange={onOrphanFiles} acceptedTypes={[".csv"]} title="Upload Orphan Drug List (CSV)" description="Upload your orphan drug list as a CSV file." />
      </div>
      {/* Impact summary and breakdown */}
      {impact !== null && (
        <div className="bg-white rounded shadow p-4 mb-4">
          <h2 className="text-lg font-semibold mb-2">Impact Summary</h2>
          <div className="text-xl font-bold">${impact.toLocaleString()}</div>
          <div className="mt-2 text-gray-600">Scenario: {scenario === "rrc" ? "RRC Conversion" : "Program Exit"}</div>
          {/* Breakdown Table */}
          <div className="mt-4">
            <h3 className="font-semibold mb-2">Breakdown by Drug</h3>
            <table className="min-w-full text-sm border">
              <thead>
                <tr className="bg-gray-100">
                  <th className="px-2 py-1 border">Drug</th>
                  <th className="px-2 py-1 border">Total Purchases</th>
                </tr>
              </thead>
              <tbody>
                {Object.entries(breakdownByDrug).map(([drug, total]) => (
                  <tr key={drug}>
                    <td className="px-2 py-1 border">{drug}</td>
                    <td className="px-2 py-1 border">${Number(total).toLocaleString()}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
          {/* Breakdown by Account Type */}
          {breakdownByAccountType && (
            <div className="mt-4">
              <h3 className="font-semibold mb-2">Breakdown by Account Type</h3>
              <table className="min-w-full text-sm border">
                <thead>
                  <tr className="bg-gray-100">
                    <th className="px-2 py-1 border">Account Type</th>
                    <th className="px-2 py-1 border">Total</th>
                  </tr>
                </thead>
                <tbody>
                  {Object.entries(breakdownByAccountType).map(([type, total]) => (
                    <tr key={type}>
                      <td className="px-2 py-1 border">{type}</td>
                      <td className="px-2 py-1 border">${Number(total).toLocaleString()}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
          {/* Chart Visualization */}
          <div className="mt-6">
            <h3 className="font-semibold mb-2">Impact Chart</h3>
            <Bar data={chartData} options={{ responsive: true, plugins: { legend: { display: false } } }} />
          </div>
          {/* Export Options */}
          <div className="mt-6 flex gap-4">
            <button className="bg-blue-600 text-white px-4 py-2 rounded" onClick={exportCSV}>
              Export CSV
            </button>
            <button className="bg-green-600 text-white px-4 py-2 rounded" onClick={exportPDF}>
              Export PDF
            </button>
          </div>
        </div>
      )}
      {/* Additional Chart: Pie Chart of Purchases by Drug */}
      {impact !== null && purchaseData.length > 0 && (
        <div className="bg-white rounded shadow p-4 mb-4">
          <h3 className="font-semibold mb-2">Pie Chart: Purchases by Drug</h3>
          <Pie data={chartData} options={{ responsive: true, plugins: { legend: { position: "right" } } }} />
        </div>
      )}
      {/* Pricing Type Breakdown Table with Orphan Indicator */}
      {ndcBreakdown.length > 0 && (
        <div className="mt-4">
          <h3 className="font-semibold mb-2">Breakdown by NDC and Pricing Type</h3>
          <table className="min-w-full text-sm border">
            <thead>
              <tr className="bg-gray-100">
                <th className="px-2 py-1 border">NDC</th>
                <th className="px-2 py-1 border">Orphan</th>
                <th className="px-2 py-1 border">340B Packages</th>
                <th className="px-2 py-1 border">340B Avg Price</th>
                <th className="px-2 py-1 border">340B Total</th>
                <th className="px-2 py-1 border">GPO Packages</th>
                <th className="px-2 py-1 border">GPO Avg Price</th>
                <th className="px-2 py-1 border">GPO Total</th>
                <th className="px-2 py-1 border">WAC Packages</th>
                <th className="px-2 py-1 border">WAC Avg Price</th>
                <th className="px-2 py-1 border">WAC Total</th>
              </tr>
            </thead>
            <tbody>
              {ndcBreakdown.map((row, idx) => (
                <tr key={row.ndc + idx} className={row.orphan ? "bg-yellow-100" : ""}>
                  <td className="px-2 py-1 border">{row.ndc}</td>
                  <td className="px-2 py-1 border text-center">{row.orphan ? "🟡 Orphan" : ""}</td>
                  <td className="px-2 py-1 border">{row.b_packages}</td>
                  <td className="px-2 py-1 border">${row.b_avg_price.toLocaleString()}</td>
                  <td className="px-2 py-1 border">${row.b_total.toLocaleString()}</td>
                  <td className="px-2 py-1 border">{row.gpo_packages}</td>
                  <td className="px-2 py-1 border">${row.gpo_avg_price.toLocaleString()}</td>
                  <td className="px-2 py-1 border">${row.gpo_total.toLocaleString()}</td>
                  <td className="px-2 py-1 border">{row.wac_packages}</td>
                  <td className="px-2 py-1 border">${row.wac_avg_price.toLocaleString()}</td>
                  <td className="px-2 py-1 border">${row.wac_total.toLocaleString()}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
      {/* Pricing Type Totals */}
      {ndcBreakdown.length > 0 && (
        <div className="mt-4">
          <h3 className="font-semibold mb-2">Totals by Pricing Type</h3>
          <table className="min-w-full text-sm border">
            <thead>
              <tr className="bg-gray-100">
                <th className="px-2 py-1 border">340B Total</th>
                <th className="px-2 py-1 border">GPO Total</th>
                <th className="px-2 py-1 border">WAC Total</th>
              </tr>
            </thead>
            <tbody>
              <tr>
                <td className="px-2 py-1 border">${totals.b_total.toLocaleString()}</td>
                <td className="px-2 py-1 border">${totals.gpo_total.toLocaleString()}</td>
                <td className="px-2 py-1 border">${totals.wac_total.toLocaleString()}</td>
              </tr>
            </tbody>
          </table>
        </div>
      )}
      {/* Site Scenario Summary Table */}
      <div className="mt-8">
        <h2 className="text-xl font-bold mb-4">Site Scenario Spend Summary</h2>
        <table className="min-w-full text-sm border">
          <thead>
            <tr className="bg-gray-100">
              <th className="px-2 py-1 border">Scenario</th>
              <th className="px-2 py-1 border">340B Spend</th>
              <th className="px-2 py-1 border">GPO Spend</th>
              <th className="px-2 py-1 border">WAC Spend</th>
            </tr>
          </thead>
          <tbody>
            <tr>
              <td className="px-2 py-1 border">DSH</td>
              <td className="px-2 py-1 border">${scenarioSummary.dshSpend340b.toLocaleString(undefined, {minimumFractionDigits: 2})}</td>
              <td className="px-2 py-1 border">${scenarioSummary.dshSpendGpo.toLocaleString(undefined, {minimumFractionDigits: 2})}</td>
              <td className="px-2 py-1 border">${scenarioSummary.dshSpendWac.toLocaleString(undefined, {minimumFractionDigits: 2})}</td>
            </tr>
            <tr>
              <td className="px-2 py-1 border">RRC</td>
              <td className="px-2 py-1 border">${scenarioSummary.rrcSpend340b.toLocaleString(undefined, {minimumFractionDigits: 2})}</td>
              <td className="px-2 py-1 border">${scenarioSummary.rrcSpendGpo.toLocaleString(undefined, {minimumFractionDigits: 2})}</td>
              <td className="px-2 py-1 border">-</td>
            </tr>
            <tr>
              <td className="px-2 py-1 border">Program Exit</td>
              <td className="px-2 py-1 border">-</td>
              <td className="px-2 py-1 border">${scenarioSummary.exitSpendGpo.toLocaleString(undefined, {minimumFractionDigits: 2})}</td>
              <td className="px-2 py-1 border">-</td>
            </tr>
          </tbody>
        </table>
      </div>
      {/* Debug: Show parsed keys */}
      {parsedKeys.length > 0 && (
        <div className="mb-4 p-2 bg-gray-100 text-xs rounded">
          <strong>Parsed column keys:</strong> {parsedKeys.join(", ")}
        </div>
      )}
    </div>
  );
}
