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


function PredictiveModeling() {
  const [showTotals, setShowTotals] = useState(false);
  const [scenario, setScenario] = useState("rrc");
  const [purchaseData, setPurchaseData] = useState([]);
  const [catalogData, setCatalogData] = useState([]);
  const [orphanData, setOrphanData] = useState([]);
  const [impact, setImpact] = useState(null);
  const [ndcBreakdown, setNdcBreakdown] = useState([]); // <-- Add this line
    if (showTotals) {
      const debugNDC = ndcBreakdown.find(row => row.ndc === "2821501");
      return (
        <div className="p-8 max-w-5xl mx-auto">
          <h1 className="text-2xl font-bold mb-4">Scenario Totals & Impact</h1>
          {/* Debug output for NDC 2821501 */}
          {debugNDC && (
            <div className="mb-6 p-4 bg-red-50 rounded border border-red-300">
              <h2 className="text-lg font-bold mb-2">Debug: Parsed Values for NDC 2821501</h2>
              <ul className="list-disc ml-6">
                <li>340B Packages: {isNaN(debugNDC.b_packages) ? "N/A" : debugNDC.b_packages}</li>
                <li>340B Avg Price: {isNaN(debugNDC.b_avg_price) ? "N/A" : debugNDC.b_avg_price}</li>
                <li>340B Total: {isNaN(debugNDC.b_total) ? "N/A" : `$${debugNDC.b_total.toLocaleString(undefined, {minimumFractionDigits: 2})}`}</li>
                <li>GPO Packages: {isNaN(debugNDC.gpo_packages) ? "N/A" : debugNDC.gpo_packages}</li>
                <li>GPO Avg Price: {isNaN(debugNDC.gpo_avg_price) ? "N/A" : debugNDC.gpo_avg_price}</li>
                <li>GPO Total: {isNaN(debugNDC.gpo_total) ? "N/A" : `$${debugNDC.gpo_total.toLocaleString(undefined, {minimumFractionDigits: 2})}`}</li>
                <li>WAC Packages: {isNaN(debugNDC.wac_packages) ? "N/A" : debugNDC.wac_packages}</li>
                <li>WAC Avg Price: {isNaN(debugNDC.wac_avg_price) ? "N/A" : debugNDC.wac_avg_price}</li>
                <li>WAC Total: {isNaN(debugNDC.wac_total) ? "N/A" : `$${debugNDC.wac_total.toLocaleString(undefined, {minimumFractionDigits: 2})}`}</li>
                <li>Orphan: {debugNDC.orphan ? "Yes" : "No"}</li>
              </ul>
            </div>
          )}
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
              <h2 className="text-lg font-bold mb-2">Top Impact NDCs</h2>
              <TopNdcPieChart ndcs={topNDCs} />
              <table className="min-w-full text-sm border mb-6">
                <thead>
                  <tr className="bg-gray-100">
                    <th className="px-2 py-1 border">NDC</th>
                    <th className="px-2 py-1 border">Orphan</th>
                    <th className="px-2 py-1 border">Total Impact</th>
                    <th className="px-2 py-1 border">DSH Spend</th>
                    <th className="px-2 py-1 border">GPO Spend</th>
                    <th className="px-2 py-1 border">WAC Spend</th>
                  </tr>
                </thead>
                <tbody>
                  {topNDCs.map((row, idx) => (
                    <tr key={row.ndc + idx} className={row.orphan ? "bg-yellow-100" : ""}>
                      <td className="px-2 py-1 border">{row.ndc}</td>
                      <td className="px-2 py-1 border text-center">{row.orphan ? "🟡 Orphan" : ""}</td>
                      <td className="px-2 py-1 border">${(row.b_total + row.gpo_total + row.wac_total).toLocaleString(undefined, {minimumFractionDigits: 2})}</td>
                      <td className="px-2 py-1 border">${row.b_total.toLocaleString(undefined, {minimumFractionDigits: 2})}</td>
                      <td className="px-2 py-1 border">${row.gpo_total.toLocaleString(undefined, {minimumFractionDigits: 2})}</td>
                      <td className="px-2 py-1 border">${row.wac_total.toLocaleString(undefined, {minimumFractionDigits: 2})}</td>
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
        <button className="bg-blue-600 text-white px-4 py-2 rounded mb-6" style={{marginBottom: '2rem'}} onClick={() => setShowTotals(true)}>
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
                  <th className="px-2 py-1 border">340B Sum of Pkgs</th>
                  <th className="px-2 py-1 border">340B Average of Price</th>
                  <th className="px-2 py-1 border">340B Sum of Amount</th>
                  <th className="px-2 py-1 border">GPO Sum of Pkgs</th>
                  <th className="px-2 py-1 border">GPO Average of Price</th>
                  <th className="px-2 py-1 border">GPO Sum of Amount</th>
                  <th className="px-2 py-1 border">WAC Sum of Pkgs</th>
                  <th className="px-2 py-1 border">WAC Average of Price</th>
                  <th className="px-2 py-1 border">WAC Sum of Amount</th>
                </tr>
              </thead>
              <tbody>
                {ndcBreakdown.map((row, idx) => (
                  <tr key={row.ndc + idx} className={row.orphan ? "bg-yellow-100" : ""}>
                    <td className="px-2 py-1 border">{row.ndc}</td>
                    <td className="px-2 py-1 border text-center">{row.orphan ? "🟡 Orphan" : "No"}</td>
                    <td className="px-2 py-1 border">{row.b_packages}</td>
                    <td className="px-2 py-1 border">${row.b_avg_price.toLocaleString(undefined, {minimumFractionDigits: 2})}</td>
                    <td className="px-2 py-1 border">${row.b_total.toLocaleString(undefined, {minimumFractionDigits: 2})}</td>
                    <td className="px-2 py-1 border">{row.gpo_packages}</td>
                    <td className="px-2 py-1 border">${row.gpo_avg_price.toLocaleString(undefined, {minimumFractionDigits: 2})}</td>
                    <td className="px-2 py-1 border">${row.gpo_total.toLocaleString(undefined, {minimumFractionDigits: 2})}</td>
                    <td className="px-2 py-1 border">{row.wac_packages}</td>
                    <td className="px-2 py-1 border">${row.wac_avg_price.toLocaleString(undefined, {minimumFractionDigits: 2})}</td>
                    <td className="px-2 py-1 border">${row.wac_total.toLocaleString(undefined, {minimumFractionDigits: 2})}</td>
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
    <div className="p-8 max-w-3xl mx-auto">
      <button className="bg-blue-600 text-white px-4 py-2 rounded mb-6" style={{marginBottom: '2rem'}} onClick={() => setShowTotals(true)}>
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
                <th className="px-2 py-1 border">340B Sum of Pkgs</th>
                <th className="px-2 py-1 border">340B Average of Price</th>
                <th className="px-2 py-1 border">340B Sum of Amount</th>
                <th className="px-2 py-1 border">GPO Sum of Pkgs</th>
                <th className="px-2 py-1 border">GPO Average of Price</th>
                <th className="px-2 py-1 border">GPO Sum of Amount</th>
                <th className="px-2 py-1 border">WAC Sum of Pkgs</th>
                <th className="px-2 py-1 border">WAC Average of Price</th>
                <th className="px-2 py-1 border">WAC Sum of Amount</th>
              </tr>
            </thead>
            <tbody>
              {ndcBreakdown.map((row, idx) => (
                <tr key={row.ndc + idx} className={row.orphan ? "bg-yellow-100" : ""}>
                  <td className="px-2 py-1 border">{row.ndc}</td>
                  <td className="px-2 py-1 border text-center">{row.orphan ? "🟡 Orphan" : "No"}</td>
                  <td className="px-2 py-1 border">{row.b_packages}</td>
                  <td className="px-2 py-1 border">${row.b_avg_price.toLocaleString(undefined, {minimumFractionDigits: 2})}</td>
                  <td className="px-2 py-1 border">${row.b_total.toLocaleString(undefined, {minimumFractionDigits: 2})}</td>
                  <td className="px-2 py-1 border">{row.gpo_packages}</td>
                  <td className="px-2 py-1 border">${row.gpo_avg_price.toLocaleString(undefined, {minimumFractionDigits: 2})}</td>
                  <td className="px-2 py-1 border">${row.gpo_total.toLocaleString(undefined, {minimumFractionDigits: 2})}</td>
                  <td className="px-2 py-1 border">{row.wac_packages}</td>
                  <td className="px-2 py-1 border">${row.wac_avg_price.toLocaleString(undefined, {minimumFractionDigits: 2})}</td>
                  <td className="px-2 py-1 border">${row.wac_total.toLocaleString(undefined, {minimumFractionDigits: 2})}</td>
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
}

export default PredictiveModeling;
