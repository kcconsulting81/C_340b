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
  // Compute orphan-only impact switching DSH -> RRC
  const orphanRows = (ndcBreakdown || []).filter((r: any) => r.orphan);
  const toCurrency = (n: number) => `$${Number(n || 0).toLocaleString(undefined, { minimumFractionDigits: 2, maximumFractionDigits: 2 })}`;
  const rowsWithImpact = orphanRows.map((row: any) => {
    const dshSpend = Number(row.b_total || 0) + Number(row.gpo_total || 0) + Number(row.wac_total || 0);
    let rrcSpend = 0;
    if ((row.rrc_b_dollars || 0) > 0 || (row.rrc_gpo_dollars || 0) > 0) {
      rrcSpend = Number(row.rrc_b_dollars || 0) + Number(row.rrc_gpo_dollars || 0);
    } else if (row.hasVoluntary) {
      rrcSpend = (row.b_packages * row.b_avg_price) + (row.gpo_packages + row.wac_packages) * row.gpo_avg_price;
    } else {
      rrcSpend = (row.b_packages + row.gpo_packages + row.wac_packages) * row.gpo_avg_price;
    }
    const delta = rrcSpend - dshSpend;
    return { ...row, dshSpend, rrcSpend, delta };
  });
  const totalOrphanImpact = rowsWithImpact.reduce((s, r) => s + r.delta, 0);
  const top3 = rowsWithImpact
    .filter(r => r.delta > 0)
    .sort((a, b) => b.delta - a.delta)
    .slice(0, 3);

  return (
    <div className="mb-6 p-4 bg-green-50 rounded">
      <h2 className="text-lg font-bold mb-2">AI Recommendations</h2>
      <ul className="list-disc ml-6 space-y-1 text-sm">
        <li>Estimated orphan impact moving to RRC: {toCurrency(totalOrphanImpact)}</li>
        <li>
          Top orphan NDCs increasing spend: {top3.length === 0 ? 'None' : top3.map((t: any) => `${t.ndc} ${toCurrency(t.delta)}`).join('; ')}
        </li>
        <li>Verify voluntary 340B pricing flags for orphans; confirm contract pricing accuracy.</li>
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
  const [validationFindings, setValidationFindings] = useState<{ type: 'warning' | 'error'; message: string; ndc?: string }[]>([]);
  const [sitesFound, setSitesFound] = useState<string[]>([]);
  const [vizType, setVizType] = useState<'site-stacked' | 'site-orphan-impact' | 'scenario-totals' | 'top-ndc'>('site-stacked');
  // Site filter state
  const [siteFilterEnabled, setSiteFilterEnabled] = useState<boolean>(false);
  const [siteFilterText, setSiteFilterText] = useState<string>("East, Grove City, Owned Retail");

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

  // Parse multiple CSV files and combine rows
  async function parseCsvFiles(files: File[], setter: (rows: any[]) => void) {
    const readFileAsText = (file: File) => new Promise<string>((resolve, reject) => {
      const reader = new FileReader();
      reader.onload = (e) => resolve(String(e.target?.result || ""));
      reader.onerror = reject;
      reader.readAsText(file);
    });
    const allRows: any[] = [];
    for (const f of files) {
      const text = await readFileAsText(f);
      const parsed = Papa.parse(text, { header: true, skipEmptyLines: true });
      const data = Array.isArray(parsed.data) ? (parsed.data as any[]) : [];
      const cleaned = data.slice(2).filter(r => !isGrandTotalRow(r));
      allRows.push(...cleaned);
    }
    setter(allRows);
  }

  function onPurchaseFiles(files: File[]) {
    if (!files || files.length === 0) return;
    parseCsvFiles(files, setPurchaseData);
  }
  function onCatalogFiles(files: File[]) {
    if (!files || files.length === 0) return;
    parseCsvFiles(files, setCatalogData);
  }
  function onOrphanFiles(files: File[]) {
    if (!files || files.length === 0) return;
    parseCsvFiles(files, setOrphanData);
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

  // Helpers: column normalization and parsing across header variants
  const normalizeKey = (s: string) => (s || "").toString().toLowerCase().replace(/[^a-z0-9]/g, "");
  const lookupKey = (row: any, targets: string[]): string | undefined => {
    const keys = Object.keys(row || {});
    const normalizedTargets = targets.map(normalizeKey);
    return keys.find(k => normalizedTargets.includes(normalizeKey(k)));
  };
  const numFrom = (row: any, targets: string[]): number => {
    const key = lookupKey(row, targets);
    if (!key) return 0;
    const raw = (row[key] ?? "").toString();
    const cleaned = raw.replace(/[^\d.\-]/g, "");
    const n = parseFloat(cleaned);
    return Number.isFinite(n) ? n : 0;
  };
  const strFrom = (row: any, targets: string[], fallback = ""): string => {
    const key = lookupKey(row, targets);
    if (!key) return fallback;
    return (row[key] ?? fallback).toString().trim();
  };
  const boolFrom = (row: any, targets: string[]): boolean => {
    const val = strFrom(row, targets, "").toLowerCase();
    return val === "yes" || val === "y" || val === "true" || val === "1";
  };

  // Helper: Parse and breakdown for 340B, GPO, WAC using spreadsheet columns (case-insensitive)
  const ndcBreakdown = useMemo(() => {
    if (purchaseData.length === 0) return [];
    const findings: { type: 'warning' | 'error'; message: string; ndc?: string }[] = [];
    const siteSet = new Set<string>();
    const rows = purchaseData.map(row => {
      const ndc = strFrom(row, ["NDC"] , "Unknown");
      const site = strFrom(row, ["Site", "Location", "Facility"], "");
      if (site) siteSet.add(site);

      // 340B
      const b_packages = numFrom(row, ["340B Sum of Pkgs", "340b Sum of Pkgs", "340B Pkgs"]);
      const b_avg_price = numFrom(row, ["340B Average of Price", "340b Average of Price", "340B Avg Price"]);
      const b_amount_raw = numFrom(row, ["340B Sum of Amount", "340b Sum of Amount", "340B Total"]);
      const b_total = b_amount_raw !== 0 ? b_amount_raw : (b_packages * b_avg_price);

      // GPO
      const gpo_packages = numFrom(row, ["GPO Sum of Pkgs", "GPO Pkgs"]);
      const gpo_avg_price = numFrom(row, ["GPO Average of Price", "GPO Avg Price"]);
      const gpo_amount_raw = numFrom(row, ["GPO Sum of Amount", "GPO Total"]);
      const gpo_total = gpo_amount_raw !== 0 ? gpo_amount_raw : (gpo_packages * gpo_avg_price);

      // WAC
      const wac_packages = numFrom(row, ["WAC Sum of Pkgs", "WAC Pkgs"]);
      const wac_avg_price = numFrom(row, ["WAC Average of Price", "WAC Avg Price"]);
      const wac_amount_raw = numFrom(row, ["WAC Sum of Amount", "WAC Total"]);
      const wac_total = wac_amount_raw !== 0 ? wac_amount_raw : (wac_packages * wac_avg_price);

      // Orphan + voluntary pricing flag
      const orphan = boolFrom(row, ["NDC is Orphan", "Orphan", "Is Orphan"]);
      const hasVoluntary = boolFrom(row, ["VERIFY IF ORPHAN HAS VOLUNTARY PRICING", "Has Voluntary 340B", "Voluntary 340B"]);
      if (orphan && !lookupKey(row, ["VERIFY IF ORPHAN HAS VOLUNTARY PRICING", "Has Voluntary 340B"])) {
        findings.push({ type: 'warning', message: 'Orphan flagged but voluntary pricing verification missing', ndc });
      }

      // Provided RRC/Exit fields (optional)
      const rrc_b_pkgs = numFrom(row, ["RRC 340 B PKGS", "RRC 340B PKGS", "RRC 340B Packages"]);
      const rrc_gpo_pkgs = numFrom(row, ["RRC GPO PKGS", "RRC GPO Packages"]);
      const rrc_b_dollars = numFrom(row, ["RRC 340B $", "RRC 340B Dollars", "RRC 340B Total"]);
      const rrc_gpo_dollars = numFrom(row, ["RRC GPO $", "RRC GPO Dollars", "RRC GPO Total"]);
      const exit_qty = numFrom(row, ["PROGRAM EXIT QTY", "Program Exit Qty", "Exit Qty"]);
      const exit_spend = numFrom(row, ["PROGRAM EXIT Spend", "Program Exit Spend", "Exit Spend"]);

      // Simple calc validation when both amount and packages*avg are present
      const approxEq = (a: number, b: number, tolPct = 0.02) => {
        const denom = Math.max(1, Math.abs(b));
        return Math.abs(a - b) / denom <= tolPct;
      };
      if (b_amount_raw && b_packages && b_avg_price && !approxEq(b_amount_raw, b_packages * b_avg_price)) {
        findings.push({ type: 'warning', message: '340B total != packages * avg price', ndc });
      }
      if (gpo_amount_raw && gpo_packages && gpo_avg_price && !approxEq(gpo_amount_raw, gpo_packages * gpo_avg_price)) {
        findings.push({ type: 'warning', message: 'GPO total != packages * avg price', ndc });
      }
      if (wac_amount_raw && wac_packages && wac_avg_price && !approxEq(wac_amount_raw, wac_packages * wac_avg_price)) {
        findings.push({ type: 'warning', message: 'WAC total != packages * avg price', ndc });
      }

      return {
        ndc,
        site,
        b_packages,
        b_avg_price,
        b_total,
        gpo_packages,
        gpo_avg_price,
        gpo_total,
        wac_packages,
        wac_avg_price,
        wac_total,
        orphan,
        hasVoluntary,
        rrc_b_pkgs,
        rrc_gpo_pkgs,
        rrc_b_dollars,
        rrc_gpo_dollars,
        exit_qty,
        exit_spend,
      };
    });
    setValidationFindings(findings);
    setSitesFound(Array.from(siteSet));
    return rows;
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
      const providedRrc = (Number(row.rrc_b_dollars || 0) + Number(row.rrc_gpo_dollars || 0)) > 0;
      if (providedRrc) {
        rrcSpend340b += Number(row.rrc_b_dollars || 0);
        rrcSpendGpo += Number(row.rrc_gpo_dollars || 0);
        totalRRC += Number(row.rrc_b_dollars || 0) + Number(row.rrc_gpo_dollars || 0);
      } else {
        if (row.orphan) {
          // Orphan: if voluntary pricing flagged, allow 340B at voluntary, else move all to GPO price
          if (row.hasVoluntary) {
            rrcSpend340b += row.b_packages * row.b_avg_price; // keep existing 340B total as approximation
            rrcSpendGpo += (row.gpo_packages + row.wac_packages) * row.gpo_avg_price;
            totalRRC += (row.b_packages * row.b_avg_price) + (row.gpo_packages + row.wac_packages) * row.gpo_avg_price;
          } else {
            rrcSpendGpo += (row.b_packages + row.gpo_packages + row.wac_packages) * row.gpo_avg_price;
            totalRRC += (row.b_packages + row.gpo_packages + row.wac_packages) * row.gpo_avg_price;
          }
        } else {
          // Non-orphan: keep 340B spend, convert GPO+WAC to GPO avg price
          rrcSpend340b += row.b_total;
          rrcSpendGpo += (row.gpo_packages + row.wac_packages) * row.gpo_avg_price;
          totalRRC += row.b_total + (row.gpo_packages + row.wac_packages) * row.gpo_avg_price;
        }
      }
      // Program Exit: all packages × GPO avg price
      if (Number(row.exit_spend || 0) > 0) {
        exitSpendGpo += Number(row.exit_spend || 0);
        totalExit += Number(row.exit_spend || 0);
      } else {
        exitSpendGpo += (row.b_packages + row.gpo_packages + row.wac_packages) * row.gpo_avg_price;
        totalExit += (row.b_packages + row.gpo_packages + row.wac_packages) * row.gpo_avg_price;
      }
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

  // Export per-site orphan/non-orphan impact CSV
  function exportPerSiteImpactCSV() {
  if (!displayPerSiteImpact || displayPerSiteImpact.length === 0) return;
  const headers = ["Site","Orphan Impact (RRC - DSH)","Non-Orphan Impact (RRC - DSH)","Total Impact (RRC - DSH)"];
  const rows = displayPerSiteImpact.map(s => [
      s.site,
      s.orphanImpact,
      s.nonOrphanImpact,
      (Number(s.orphanImpact || 0) + Number(s.nonOrphanImpact || 0))
    ]);
  // Append All Sites summary row
  const totalOrphan = displayPerSiteImpact.reduce((sum, s) => sum + Number(s.orphanImpact || 0), 0);
  const totalNonOrphan = displayPerSiteImpact.reduce((sum, s) => sum + Number(s.nonOrphanImpact || 0), 0);
  const totalAll = totalOrphan + totalNonOrphan;
  rows.push(["All Sites", totalOrphan, totalNonOrphan, totalAll]);
    const csv = [headers.join(","), ...rows.map(r => r.join(","))].join("\n");
    const blob = new Blob([csv], { type: 'text/csv;charset=utf-8;' });
    const url = URL.createObjectURL(blob);
    const link = document.createElement('a');
    link.href = url;
    link.setAttribute('download', 'site_orphan_impact.csv');
    document.body.appendChild(link);
    link.click();
    document.body.removeChild(link);
    URL.revokeObjectURL(url);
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
        if ((row.rrc_b_dollars || 0) > 0 || (row.rrc_gpo_dollars || 0) > 0) {
          rrcSpend = Number(row.rrc_b_dollars || 0) + Number(row.rrc_gpo_dollars || 0);
        } else if (row.orphan) {
          if (row.hasVoluntary) {
            rrcSpend = (row.b_packages * row.b_avg_price) + (row.gpo_packages + row.wac_packages) * row.gpo_avg_price;
          } else {
            rrcSpend = (row.b_packages + row.gpo_packages + row.wac_packages) * row.gpo_avg_price;
          }
        } else {
          rrcSpend = row.b_total + (row.gpo_packages + row.wac_packages) * row.gpo_avg_price;
        }
        // Program Exit Spend: all packages * GPO avg price
        const exitSpend = Number(row.exit_spend || 0) > 0
          ? Number(row.exit_spend)
          : (row.b_packages + row.gpo_packages + row.wac_packages) * row.gpo_avg_price;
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

  // Per-site aggregation for stacked visualization
  const perSite = useMemo(() => {
    const siteMap = new Map<string, { site: string; dsh340b: number; dshGpo: number; dshWac: number; rrc340b: number; rrcGpo: number; exitGpo: number }>();
    const getSite = (name: string) => {
      if (!siteMap.has(name)) {
        siteMap.set(name, { site: name, dsh340b: 0, dshGpo: 0, dshWac: 0, rrc340b: 0, rrcGpo: 0, exitGpo: 0 });
      }
      return siteMap.get(name)!;
    };
    ndcBreakdown.forEach((row: any) => {
      const s = getSite(row.site || 'Unknown');
      // DSH
      s.dsh340b += Number(row.b_total || 0);
      s.dshGpo += Number(row.gpo_total || 0);
      s.dshWac += Number(row.wac_total || 0);
      // RRC
      if ((row.rrc_b_dollars || 0) > 0 || (row.rrc_gpo_dollars || 0) > 0) {
        s.rrc340b += Number(row.rrc_b_dollars || 0);
        s.rrcGpo += Number(row.rrc_gpo_dollars || 0);
      } else if (row.orphan) {
        if (row.hasVoluntary) {
          s.rrc340b += (row.b_packages * row.b_avg_price);
          s.rrcGpo += (row.gpo_packages + row.wac_packages) * row.gpo_avg_price;
        } else {
          s.rrcGpo += (row.b_packages + row.gpo_packages + row.wac_packages) * row.gpo_avg_price;
        }
      } else {
        s.rrc340b += Number(row.b_total || 0);
        s.rrcGpo += (row.gpo_packages + row.wac_packages) * row.gpo_avg_price;
      }
      // Exit
      if (Number(row.exit_spend || 0) > 0) {
        s.exitGpo += Number(row.exit_spend || 0);
      } else {
        s.exitGpo += (row.b_packages + row.gpo_packages + row.wac_packages) * row.gpo_avg_price;
      }
    });
    return Array.from(siteMap.values());
  }, [ndcBreakdown]);

  // Filtered per-site for display
  const displayPerSite = useMemo(() => {
    if (!siteFilterEnabled) return perSite;
    const targets = new Set(
      (siteFilterText || "")
        .split(",")
        .map(s => s.trim().toLowerCase())
        .filter(Boolean)
    );
    if (targets.size === 0) return perSite;
    return perSite.filter(s => targets.has((s.site || "Unknown").toLowerCase()));
  }, [perSite, siteFilterEnabled, siteFilterText]);

  // Site orphan vs non-orphan impact (RRC - DSH) stacked
  const perSiteImpact = useMemo(() => {
    const siteMap = new Map<string, { site: string; orphanImpact: number; nonOrphanImpact: number }>();
    const getSite = (name: string) => {
      if (!siteMap.has(name)) siteMap.set(name, { site: name, orphanImpact: 0, nonOrphanImpact: 0 });
      return siteMap.get(name)!;
    };
    ndcBreakdown.forEach((row: any) => {
      const s = getSite(row.site || 'Unknown');
      const dshSpend = Number(row.b_total || 0) + Number(row.gpo_total || 0) + Number(row.wac_total || 0);
      let rrcSpend = 0;
      if ((row.rrc_b_dollars || 0) > 0 || (row.rrc_gpo_dollars || 0) > 0) {
        rrcSpend = Number(row.rrc_b_dollars || 0) + Number(row.rrc_gpo_dollars || 0);
      } else if (row.orphan) {
        if (row.hasVoluntary) {
          rrcSpend = (row.b_packages * row.b_avg_price) + (row.gpo_packages + row.wac_packages) * row.gpo_avg_price;
        } else {
          rrcSpend = (row.b_packages + row.gpo_packages + row.wac_packages) * row.gpo_avg_price;
        }
      } else {
        rrcSpend = Number(row.b_total || 0) + (row.gpo_packages + row.wac_packages) * row.gpo_avg_price;
      }
      const delta = rrcSpend - dshSpend;
      if (row.orphan) s.orphanImpact += delta; else s.nonOrphanImpact += delta;
    });
    return Array.from(siteMap.values());
  }, [ndcBreakdown]);

  // Filtered per-site impact for display and export
  const displayPerSiteImpact = useMemo(() => {
    if (!siteFilterEnabled) return perSiteImpact;
    const targets = new Set(
      (siteFilterText || "")
        .split(",")
        .map(s => s.trim().toLowerCase())
        .filter(Boolean)
    );
    if (targets.size === 0) return perSiteImpact;
    return perSiteImpact.filter(s => targets.has((s.site || "Unknown").toLowerCase()));
  }, [perSiteImpact, siteFilterEnabled, siteFilterText]);

  function SiteOrphanImpactStacked() {
  const labels = displayPerSiteImpact.map(s => s.site);
    const data = {
      labels,
      datasets: [
    { label: 'Orphan Impact (RRC − DSH)', data: displayPerSiteImpact.map(s => s.orphanImpact), backgroundColor: '#f97316', stack: 'impact' },
    { label: 'Non-Orphan Impact (RRC − DSH)', data: displayPerSiteImpact.map(s => s.nonOrphanImpact), backgroundColor: '#94a3b8', stack: 'impact' },
      ]
    };
    const options: any = {
      responsive: true,
      plugins: {
        legend: { position: 'right' },
        tooltip: {
          callbacks: { label: (ctx: any) => `${ctx.dataset.label}: $${Number(ctx.parsed.y || 0).toLocaleString()}` }
        }
      },
      scales: { x: { stacked: true }, y: { stacked: true } }
    };
    return <Bar data={data} options={options} />;
  }

  function SiteStackedBarChart() {
  const labels = displayPerSite.map(s => s.site);
    const currency = (vals: number[]) => vals.map(v => Number(v || 0));
    const data = {
      labels,
      datasets: [
    { label: 'DSH 340B', data: currency(displayPerSite.map(s => s.dsh340b)), backgroundColor: '#6366f1', stack: 'DSH' },
    { label: 'DSH GPO', data: currency(displayPerSite.map(s => s.dshGpo)), backgroundColor: '#10b981', stack: 'DSH' },
    { label: 'DSH WAC', data: currency(displayPerSite.map(s => s.dshWac)), backgroundColor: '#f59e42', stack: 'DSH' },
    { label: 'RRC 340B', data: currency(displayPerSite.map(s => s.rrc340b)), backgroundColor: '#2563eb', stack: 'RRC' },
    { label: 'RRC GPO', data: currency(displayPerSite.map(s => s.rrcGpo)), backgroundColor: '#a78bfa', stack: 'RRC' },
    { label: 'Exit GPO', data: currency(displayPerSite.map(s => s.exitGpo)), backgroundColor: '#fbbf24', stack: 'Exit' },
      ]
    };
    const options: any = {
      responsive: true,
      plugins: {
        legend: { position: 'right' },
        tooltip: {
          callbacks: {
            label: (ctx: any) => `${ctx.dataset.label}: $${Number(ctx.parsed.y || 0).toLocaleString()}`
          }
        }
      },
      scales: { x: { stacked: true }, y: { stacked: true } }
    };
    return <Bar data={data} options={options} />;
  }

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
      <div className="mb-4 flex items-center gap-3">
        <label htmlFor="viz-select" className="font-semibold">Visualization</label>
        <select id="viz-select" value={vizType} onChange={(e) => setVizType(e.target.value as any)} className="border rounded px-3 py-2">
          <option value="site-stacked">Site Stacked Bar (DSH/RRC/Exit)</option>
          <option value="site-orphan-impact">Site Orphan vs Non-Orphan Impact</option>
          <option value="scenario-totals">Scenario Totals Bar</option>
          <option value="top-ndc">Top NDC Pie</option>
        </select>
      </div>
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
        <FileUpload onFilesChange={onPurchaseFiles} acceptedTypes={[".csv"]} multiple title="Upload Purchase Data (CSV)" description="Upload one or more purchase CSVs to combine results." />
        <FileUpload onFilesChange={onCatalogFiles} acceptedTypes={[".csv"]} multiple title="Upload Catalog List (CSV)" description="Upload one or more catalog CSVs." />
        <FileUpload onFilesChange={onOrphanFiles} acceptedTypes={[".csv"]} multiple title="Upload Orphan Drug List (CSV)" description="Upload one or more orphan lists." />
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
      {/* Visualization options */}
      {ndcBreakdown.length > 0 && (
        <div className="bg-white rounded shadow p-4 mb-4">
          <h3 className="font-semibold mb-3">Visualization</h3>
          {/* Site filter controls */}
          <div className="flex flex-col gap-2 mb-4">
            <label className="inline-flex items-center gap-2 text-sm">
              <input type="checkbox" checked={siteFilterEnabled} onChange={(e) => setSiteFilterEnabled(e.target.checked)} />
              Filter by site
            </label>
            {siteFilterEnabled && (
              <input
                type="text"
                value={siteFilterText}
                onChange={(e) => setSiteFilterText(e.target.value)}
                placeholder="Comma-separated sites (e.g., East, Grove City, Owned Retail)"
                className="border rounded px-3 py-2 text-sm"
              />
            )}
            {sitesFound.length > 0 && (
              <div className="text-xs text-gray-500">Detected: {sitesFound.join(', ')}</div>
            )}
          </div>
          {vizType === 'site-stacked' && (
            <SiteStackedBarChart />
          )}
          {vizType === 'site-orphan-impact' && (
            <>
              <div className="flex justify-end mb-2">
                <button className="bg-gray-700 text-white px-3 py-1.5 rounded text-sm" onClick={exportPerSiteImpactCSV}>
                  Export Site Orphan Impact (CSV)
                </button>
              </div>
              <SiteOrphanImpactStacked />
            </>
          )}
          {vizType === 'scenario-totals' && (
            <ScenarioBarChart summary={scenarioSummary} />
          )}
          {vizType === 'top-ndc' && (
            <TopNdcPieChart ndcs={topNDCs} />
          )}
        </div>
      )}
      {/* Pricing Type Breakdown Table with Orphan Indicator */}
      {ndcBreakdown.length > 0 && (
        <div className="mt-4">
          <h3 className="font-semibold mb-2">Breakdown by NDC and Pricing Type</h3>
          {sitesFound.length > 0 && (
            <div className="text-xs text-gray-600 mb-2">Sites detected: {sitesFound.join(', ')}</div>
          )}
          <table className="min-w-full text-sm border">
            <thead>
              <tr className="bg-gray-100">
                <th className="px-2 py-1 border">NDC</th>
                <th className="px-2 py-1 border">Site</th>
                <th className="px-2 py-1 border">Orphan</th>
                <th className="px-2 py-1 border">Voluntary 340B</th>
                <th className="px-2 py-1 border">340B Packages</th>
                <th className="px-2 py-1 border">340B Avg Price</th>
                <th className="px-2 py-1 border">340B Total</th>
                <th className="px-2 py-1 border">GPO Packages</th>
                <th className="px-2 py-1 border">GPO Avg Price</th>
                <th className="px-2 py-1 border">GPO Total</th>
                <th className="px-2 py-1 border">WAC Packages</th>
                <th className="px-2 py-1 border">WAC Avg Price</th>
                <th className="px-2 py-1 border">WAC Total</th>
                <th className="px-2 py-1 border">RRC 340B $</th>
                <th className="px-2 py-1 border">RRC GPO $</th>
                <th className="px-2 py-1 border">Exit Spend</th>
              </tr>
            </thead>
            <tbody>
              {ndcBreakdown.map((row, idx) => (
                <tr key={row.ndc + idx} className={row.orphan ? "bg-yellow-100" : ""}>
                  <td className="px-2 py-1 border">{row.ndc}</td>
                  <td className="px-2 py-1 border">{row.site || '-'}</td>
                  <td className="px-2 py-1 border text-center">{row.orphan ? "🟡 Orphan" : ""}</td>
                  <td className="px-2 py-1 border text-center">{row.hasVoluntary ? "✅" : ""}</td>
                  <td className="px-2 py-1 border">{row.b_packages}</td>
                  <td className="px-2 py-1 border">${row.b_avg_price.toLocaleString()}</td>
                  <td className="px-2 py-1 border">${row.b_total.toLocaleString()}</td>
                  <td className="px-2 py-1 border">{row.gpo_packages}</td>
                  <td className="px-2 py-1 border">${row.gpo_avg_price.toLocaleString()}</td>
                  <td className="px-2 py-1 border">${row.gpo_total.toLocaleString()}</td>
                  <td className="px-2 py-1 border">{row.wac_packages}</td>
                  <td className="px-2 py-1 border">${row.wac_avg_price.toLocaleString()}</td>
                  <td className="px-2 py-1 border">${row.wac_total.toLocaleString()}</td>
                  <td className="px-2 py-1 border">${Number(row.rrc_b_dollars || 0).toLocaleString()}</td>
                  <td className="px-2 py-1 border">${Number(row.rrc_gpo_dollars || 0).toLocaleString()}</td>
                  <td className="px-2 py-1 border">${Number(row.exit_spend || 0).toLocaleString()}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
      {/* Validation results */}
      {validationFindings.length > 0 && (
        <div className="mt-4 p-3 bg-yellow-50 border border-yellow-200 rounded">
          <div className="font-semibold mb-2">Validation checks</div>
          <ul className="list-disc ml-6 text-sm">
            {validationFindings.slice(0, 50).map((f, i) => (
              <li key={i}>
                {f.ndc ? (`NDC ${f.ndc}: ${f.message}`) : f.message}
              </li>
            ))}
            {validationFindings.length > 50 && (
              <li>...and {validationFindings.length - 50} more</li>
            )}
          </ul>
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
