import { useState, useMemo, useRef, useCallback, useEffect } from "react";
import { Bar, Pie, Line } from "react-chartjs-2";
import { SEO } from "@/components/SEO";
import DataTable from "@/components/common/DataTable";
import { FileUploader } from "@/components/common/FileUploader";
import { ExportMenu } from "@/components/common/ExportMenu";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { Card } from "@/components/ui/card";
import { ArrowLeft } from "lucide-react";
import { Link } from "react-router-dom";
import { useToast } from "@/hooks/use-toast";
import { CrosswalkDashboard } from "@/modules/eagleEye/components/CrosswalkDashboard";
import { CrosswalkKPIs } from "@/modules/eagleEye/components/CrosswalkKPIs";
import { CrosswalkCharts } from "@/modules/eagleEye/components/CrosswalkCharts";
import { SiteProviderCrosswalk } from "@/modules/eagleEye/components/SiteProviderCrosswalk";
import Papa from "papaparse";
import html2canvas from "html2canvas";
import { StickyHeader } from "@/components/ui/StickyHeader";
import { TooltipIcon } from "@/components/common/TooltipIcon";
import { ErrorBoundary } from "@/components/common/ErrorBoundary";
import { UploadTemplateButton } from "@/components/common/UploadTemplateButton";
import { Provider, Site, Purchase, CatalogItem, Restriction } from "@/modules/eagleEye/types/domain";
import { ProviderUploadSchema, SiteUploadSchema, PurchaseUploadSchema, CatalogUploadSchema, RestrictionUploadSchema } from "@/modules/eagleEye/types/io";
import { ColumnMapperDialog } from "@/components/common/ColumnMapperDialog";
import { setMasterLists } from "@/modules/eagleEye/store/masterLists";
import { runAudit, exportFindingsToCSV, exportFindingsToJSON } from "@/modules/eagleEye/audit/auditEngine";

type Row = Record<string, unknown>;

const norm = (v: unknown) => String(v ?? "").trim();
const normLower = (v: unknown) => norm(v).toLowerCase();
const unionColumns = (rows: Row[]) => Array.from(new Set(rows.flatMap((r) => Object.keys(r || {})))).filter((c) => String(c ?? "").trim().length > 0);

function getPurchasesOverTime(purchases, sites) {
	// Group purchases by month and site
	const siteMap = Object.fromEntries(sites.map(s => [s.id, s.name]));
	const dataByMonthSite = {};
	purchases.forEach(p => {
		const siteName = siteMap[p.siteId] || p.siteId;
		const month = p.date ? p.date.slice(0, 7) : "Unknown";
		if (!dataByMonthSite[month]) dataByMonthSite[month] = {};
		if (!dataByMonthSite[month][siteName]) dataByMonthSite[month][siteName] = 0;
		dataByMonthSite[month][siteName] += p.qty || 0;
	});
	const months = Object.keys(dataByMonthSite).sort();
	const siteNames = Array.from(new Set(sites.map(s => s.name)));
		const datasets = siteNames.map(siteName => ({
			label: String(siteName),
			data: months.map(month => dataByMonthSite[month]?.[siteName] || 0),
			fill: false,
			borderColor: `#${Math.floor(Math.random()*16777215).toString(16)}`,
		}));
	return { labels: months, datasets };
}

// Advanced analytics helpers
function getTopNDCs(purchases, topN = 5) {
  const ndcCounts = {};
  purchases.forEach(p => {
    if (p.ndc9) ndcCounts[p.ndc9] = (ndcCounts[p.ndc9] || 0) + p.qty;
  });
	return Object.entries(ndcCounts)
		.sort((a, b) => Number(b[1]) - Number(a[1]))
		.slice(0, topN)
		.map(([ndc9, qty]) => ({ ndc9, qty: Number(qty) }));
}

function getCostOutliers(purchases) {
  const costs = purchases.map(p => p.unitCost).filter(c => typeof c === "number");
  if (costs.length === 0) return [];
  const mean = costs.reduce((a, b) => a + b, 0) / costs.length;
  const std = Math.sqrt(costs.reduce((a, b) => a + Math.pow(b - mean, 2), 0) / costs.length);
  return purchases.filter(p => Math.abs((p.unitCost ?? 0) - mean) > 2 * std);
}

function getProviderGaps(sites, providers) {
  return sites.filter(site => !providers.some(p => p.credentialedSites?.includes(site.id)));
}

function getPurchaseTrends(purchases) {
  // Simple month-over-month trend
  const byMonth = {};
  purchases.forEach(p => {
    const month = p.date ? p.date.slice(0, 7) : "Unknown";
    byMonth[month] = (byMonth[month] || 0) + p.qty;
  });
  const months = Object.keys(byMonth).sort();
  const values = months.map(m => byMonth[m]);
  if (values.length < 2) return "Insufficient data";
  const trend = values[values.length - 1] > values[values.length - 2] ? "Increasing" : "Decreasing";
  return { months, values, trend };
}

function predictNextMonth(purchases) {
  // Simple linear prediction
  const byMonth = {};
  purchases.forEach(p => {
    const month = p.date ? p.date.slice(0, 7) : "Unknown";
    byMonth[month] = (byMonth[month] || 0) + p.qty;
  });
  const months = Object.keys(byMonth).sort();
  const values = months.map(m => byMonth[m]);
  if (values.length < 2) return "Insufficient data";
  const lastDiff = values[values.length - 1] - values[values.length - 2];
  return values[values.length - 1] + lastDiff;
}

export default function CrosswalkBuilder() {
	// 340B ID selection
	const [selectedSite, setSelectedSite] = useState<string>("360035");
	const siteOptions = [
		{ id: "360035", name: "360035 MCHS" },
		{ id: "360012", name: "360012 St Ann's" }
	];
	// Provider pipeline uploads
	const [provMacro, setProvMacro] = useState<Row[]>([]);
	const [provResidents, setProvResidents] = useState<Row[]>([]);
	const [provCred, setProvCred] = useState<Row[]>([]);

	// Site pipeline uploads
	const [siteElig, setSiteElig] = useState<Row[]>([]);
	const [siteInelig, setSiteInelig] = useState<Row[]>([]);
	const [mcrSummary, setMcrSummary] = useState<Row[]>([]);
	const [mcrDetail, setMcrDetail] = useState<Row[]>([]);
	const [opais, setOpais] = useState<Row[]>([]);
	const [epicAudit, setEpicAudit] = useState<Row[]>([]);

	// Outputs
	const [providersOut, setProvidersOut] = useState<Row[]>([]);
	const [sitesOut, setSitesOut] = useState<Row[]>([]);
	const autoBuiltRef = useRef(false);
	const autoProvBuiltRef = useRef(false);
	const provRebuildRef = useRef<number>();
	const { toast } = useToast();

	// Price/Restriction pipeline uploads
	const [priceCatalog, setPriceCatalog] = useState<Row[]>([]);
	const [purchaseHistory, setPurchaseHistory] = useState<Row[]>([]);
	const onPurchaseHistory = (rows: Row[]) => setPurchaseHistory(rows);
	const [restrictedNDCs, setRestrictedNDCs] = useState<string[]>([]);
	const onRestrictedNDCs = (rows: Row[]) => {
		const ndcs = rows.map(r => {
			const keys = Object.keys(r);
			return keys.length > 0 ? String(r[keys[0]]).replace(/[^0-9]/g, "") : "";
		}).filter(ndc => ndc.length > 0);
		setRestrictedNDCs(ndcs);
	};

	// Price/Restriction analysis
	const priceCols = useMemo(() => unionColumns(priceCatalog), [priceCatalog]);
	const purchaseCols = useMemo(() => unionColumns(purchaseHistory), [purchaseHistory]);
	const ndcCol = useMemo(() => purchaseCols.find(c => c.toLowerCase().includes("ndc")), [purchaseCols]);
	const priceCol = useMemo(() => purchaseCols.find(c => c.toLowerCase().includes("price")) || purchaseCols.find(c => c.toLowerCase().includes("cost")), [purchaseCols]);
	const catalogNdcCol = useMemo(() => priceCols.find(c => c.toLowerCase().includes("ndc")), [priceCols]);
	const catalogPriceCol = useMemo(() => priceCols.find(c => c.toLowerCase().includes("price")) || priceCols.find(c => c.toLowerCase().includes("cost")), [priceCols]);

	const purchaseAnalysis = useMemo(() => {
		if (!ndcCol || !priceCol || !catalogNdcCol || !catalogPriceCol) return null;
		const catalogMap = new Map<string, number>();
		priceCatalog.forEach(r => {
			const ndc = typeof r[catalogNdcCol] === 'string' ? r[catalogNdcCol].replace(/[^0-9]/g,"") : '';
			const price = Number(r[catalogPriceCol]) || 0;
			if (ndc) catalogMap.set(ndc, price);
		});
		let totalSpend = 0, restrictedSpend = 0, overSpend = 0, underSpend = 0, flaggedCount = 0;
		const flaggedRows = purchaseHistory.map(r => {
			const ndc = typeof r[ndcCol] === 'string' ? r[ndcCol].replace(/[^0-9]/g,"") : '';
			const price = Number(r[priceCol]) || 0;
			const catalogPrice = catalogMap.get(ndc);
			const isRestricted = restrictedNDCs.includes(ndc);
			const over = catalogPrice !== undefined && price > catalogPrice;
			const under = catalogPrice !== undefined && price < catalogPrice;
			totalSpend += price;
			if (isRestricted) { restrictedSpend += price; flaggedCount++; }
			if (over) overSpend += price - catalogPrice;
			if (under) underSpend += catalogPrice - price;
			return {
				...r,
				ndc,
				price,
				catalogPrice,
				restricted: isRestricted ? "Y" : "",
				priceFlag: over ? "Over" : under ? "Under" : "OK"
			};
		});
		return {
			flaggedRows,
			totalSpend,
			restrictedSpend,
			overSpend,
			underSpend,
			flaggedCount,
			ndcCol,
			priceCol,
			catalogNdcCol,
			catalogPriceCol
		};
	}, [purchaseHistory, priceCatalog, restrictedNDCs, ndcCol, priceCol, catalogNdcCol, catalogPriceCol]);

	const spendChartData = useMemo(() => {
		if (!purchaseAnalysis) return null;
		return {
			labels: ['Total Spend', 'Restricted Spend', 'Over Spend', 'Under Spend'],
			datasets: [{
				label: 'Spend ($)',
				data: [purchaseAnalysis.totalSpend, purchaseAnalysis.restrictedSpend, purchaseAnalysis.overSpend, purchaseAnalysis.underSpend],
				backgroundColor: ['#2563eb', '#eab308', '#ef4444', '#22c55e'],
			}],
		};
	}, [purchaseAnalysis]);

	const flaggedPieData = useMemo(() => {
		if (!purchaseAnalysis) return null;
		return {
			labels: ['Flagged', 'Normal'],
			datasets: [{
				data: [purchaseAnalysis.flaggedCount, purchaseAnalysis.flaggedRows.length - purchaseAnalysis.flaggedCount],
				backgroundColor: ['#eab308', '#2563eb'],
			}],
		};
	}, [purchaseAnalysis]);

	// Dashboard summary data
	const dashboardProviders = useMemo(() => mapProviders([...provMacro, ...provResidents, ...provCred]), [provMacro, provResidents, provCred]);
	const dashboardSites = useMemo(() => mapSites([...siteElig, ...siteInelig, ...mcrSummary, ...mcrDetail, ...opais, ...epicAudit]), [siteElig, siteInelig, mcrSummary, mcrDetail, opais, epicAudit]);
	const dashboardPurchases = useMemo(() => mapPurchases([...purchaseHistory]), [purchaseHistory]);
	const dashboardCatalog = useMemo(() => mapCatalog([...priceCatalog]), [priceCatalog]);
	const dashboardRestrictions = useMemo(() => mapRestrictions(restrictedNDCs.map(ndc => ({ ndc9: ndc, severity: "info" }))), [restrictedNDCs]);
	const purchasesOverTimeData = useMemo(() => getPurchasesOverTime(dashboardPurchases, dashboardSites), [dashboardPurchases, dashboardSites]);

	// Drilldown: Select site for detailed view
	const [drillSiteId, setDrillSiteId] = useState<string | null>(null);
	const drillSite = dashboardSites.find(s => s.id === drillSiteId);
	const drillPurchases = dashboardPurchases.filter(p => p.siteId === drillSiteId);
	const drillProviders = dashboardProviders.filter(p => Array.isArray(p.credentialedSites) && drillSiteId ? p.credentialedSites.includes(drillSiteId) : false);

	// Suggested actions: Example logic
	const suggestedActions = useMemo(() => {
		const actions: string[] = [];
		if (drillSite) {
			if (drillPurchases.length === 0) actions.push("No purchases found for this site. Review data sources.");
			if (drillProviders.length === 0) actions.push("No credentialed providers for this site. Check credentialing pipeline.");
			if (drillSite.status !== "eligible") actions.push("Site is not eligible. Review eligibility documentation.");
			// Add more rules as needed
		}
		return actions;
	}, [drillSite, drillPurchases, drillProviders]);

	// Exportable data: CSV and PNG
	const exportTableData = useCallback(() => {
		const rows = drillPurchases.map(p => ({
			site: drillSite?.name || p.siteId,
			ndc11: p.ndc11,
			ndc9: p.ndc9,
			date: p.date,
			qty: p.qty,
			unitCost: p.unitCost,
			payer: p.payer,
		}));
		const csv = Papa.unparse(rows);
		const blob = new Blob([csv], { type: "text/csv" });
		const url = URL.createObjectURL(blob);
		const a = document.createElement("a");
		a.href = url;
		a.download = `${drillSite?.name || "site"}-purchases.csv`;
		document.body.appendChild(a);
		a.click();
		document.body.removeChild(a);
		URL.revokeObjectURL(url);
	}, [drillPurchases, drillSite]);

	const exportChartAsImage = useCallback(() => {
		const chartDiv = document.querySelector(".purchases-over-time-chart");
		if (chartDiv) {
			html2canvas(chartDiv as HTMLElement).then(canvas => {
				const url = canvas.toDataURL("image/png");
				const a = document.createElement("a");
				a.href = url;
				a.download = `${drillSite?.name || "site"}-chart.png`;
				document.body.appendChild(a);
				a.click();
				document.body.removeChild(a);
			});
		}
	}, [drillSite]);

	// Example usage in UploadWizard area (for Providers)
	const providerColumns = ["id", "npi", "firstName", "lastName", "dob", "credentialedSites", "effectiveFrom", "effectiveTo", "source", "dea"];
	const providerSample = {
	  id: "123",
	  npi: "1234567890",
	  firstName: "John",
	  lastName: "Doe",
	  dob: "1970-01-01",
	  credentialedSites: "360035;360012",
	  effectiveFrom: "2023-01-01",
	  effectiveTo: "2024-01-01",
	  source: "Macro",
	  dea: "AB1234567"
	};

	function mapProviders(rows: any[]): Provider[] {
	  return rows
	    .map(row => {
	      const parsed = ProviderUploadSchema.safeParse(row);
	      if (!parsed.success) return null;
	      return {
	        id: row.id ?? `${row.npi}-${row.firstName}-${row.lastName}`,
	        npi: row.npi,
	        firstName: row.firstName,
	        lastName: row.lastName,
	        dob: row.dob,
	        credentialedSites: Array.isArray(row.credentialedSites) ? row.credentialedSites : (typeof row.credentialedSites === 'string' ? row.credentialedSites.split(';') : []),
	        effectiveFrom: row.effectiveFrom,
	        effectiveTo: row.effectiveTo,
	        source: row.source,
	        dea: row.dea,
	      };
	    })
	    .filter(Boolean) as Provider[];
	}

	function mapSites(rows: any[]): Site[] {
	  return rows
	    .map(row => {
	      const parsed = SiteUploadSchema.safeParse(row);
	      if (!parsed.success) return null;
	      return {
	        id: row.id ?? row.code,
	        code: row.code,
	        name: row.name,
	        cmsId: row.cmsId,
	        status: row.status,
	        eligibleFrom: row.eligibleFrom,
	        eligibleTo: row.eligibleTo,
	      };
	    })
	    .filter(Boolean) as Site[];
	}

	function mapPurchases(rows: any[]): Purchase[] {
	  return rows
	    .map(row => {
	      const parsed = PurchaseUploadSchema.safeParse(row);
	      if (!parsed.success) return null;
	      return {
	        id: row.id ?? `${row.siteId}-${row.ndc11}-${row.date}`,
	        siteId: row.siteId,
	        ndc11: row.ndc11,
	        ndc9: row.ndc9,
	        date: row.date,
	        qty: row.qty,
	        unitCost: row.unitCost,
	        payer: row.payer,
	        source: row.source,
	      };
	    })
	    .filter(Boolean) as Purchase[];
	}

	function mapCatalog(rows: any[]): CatalogItem[] {
	  return rows
	    .map(row => {
	      const parsed = CatalogUploadSchema.safeParse(row);
	      if (!parsed.success) return null;
	      return {
	        ndc11: row.ndc11,
	        ndc9: row.ndc9,
	        price: row.price,
	        effectiveFrom: row.effectiveFrom,
	        effectiveTo: row.effectiveTo,
	      };
	    })
	    .filter(Boolean) as CatalogItem[];
	}

	function mapRestrictions(rows: any[]): Restriction[] {
	  return rows
	    .map(row => {
	      const parsed = RestrictionUploadSchema.safeParse(row);
	      if (!parsed.success) return null;
	      return {
	        ndc9: row.ndc9,
	        type: row.type,
	        label: row.label,
	        severity: row.severity ?? "info",
	        effectiveFrom: row.effectiveFrom,
	        effectiveTo: row.effectiveTo,
	      };
	    })
	    .filter(Boolean) as Restriction[];
	}

	// Example state for mapping dialog
	const [showMapper, setShowMapper] = useState(false);
	const [mapperRows, setMapperRows] = useState<any[]>([]);
	const [mapperRequired, setMapperRequired] = useState<string[]>([]);
	const [mapperCallback, setMapperCallback] = useState<((rows: any[]) => void) | null>(null);

	function handleUploadWithMapping(rows: any[], requiredColumns: string[], callback: (rows: any[]) => void) {
	  const uploadedColumns = rows.length ? Object.keys(rows[0]) : [];
	  const missing = requiredColumns.filter(col => !uploadedColumns.includes(col));
	  if (missing.length > 0) {
	    setMapperRows(rows);
	    setMapperRequired(requiredColumns);
	    setMapperCallback(() => callback);
	    setShowMapper(true);
	  } else {
	    callback(rows);
	  }
	}

	function handleMapperApply(newRows: any[]) {
	  setShowMapper(false);
	  if (mapperCallback) mapperCallback(newRows);
	}
	function handleMapperCancel() {
	  setShowMapper(false);
	}

	// After mapping dashboard data, update master lists store
	useEffect(() => {
	  setMasterLists({
	    providers: dashboardProviders,
	    sites: dashboardSites,
	    purchases: dashboardPurchases,
	    catalog: dashboardCatalog,
	    restrictions: dashboardRestrictions,
	  });
	}, [dashboardProviders, dashboardSites, dashboardPurchases, dashboardCatalog, dashboardRestrictions]);

	// Run audit and display findings
	const auditFindings = useMemo(() => runAudit({
	  providers: dashboardProviders,
	  sites: dashboardSites,
	  purchases: dashboardPurchases,
	  catalog: dashboardCatalog,
	  restrictions: dashboardRestrictions,
	}), [dashboardProviders, dashboardSites, dashboardPurchases, dashboardCatalog, dashboardRestrictions]);

	return (
		<ErrorBoundary>
			<div className="min-h-screen bg-gray-50 dark:bg-gray-900 text-gray-900 dark:text-gray-100">
				<StickyHeader />
				<div className="space-y-6 px-4 pt-4">
					<Card className="p-4 space-y-4">
						{/* 340B Site Selection */}
						<div className="mb-6">
							<Label htmlFor="site-select">Select 340B Site</Label>
							<Select value={selectedSite} onValueChange={setSelectedSite}>
								<SelectTrigger className="w-64 mt-2">
									<SelectValue placeholder="Choose a site..." />
								</SelectTrigger>
								<SelectContent>
									{siteOptions.map(site => (
										<SelectItem key={site.id} value={site.id}>{site.name}</SelectItem>
									))}
								</SelectContent>
							</Select>
						</div>
						<h2 className="text-xl font-medium">Dashboard & Recommendations for {siteOptions.find(s => s.id === selectedSite)?.name}</h2>
						<div className="grid md:grid-cols-2 gap-6">
							<div className="space-y-4">
								<h4 className="font-medium">Spend Breakdown</h4>
								{spendChartData && <Bar data={spendChartData} />}
								<h4 className="font-medium">Flagged Purchases</h4>
								{flaggedPieData && <Pie data={flaggedPieData} />}
							</div>
							<div className="space-y-4">
								<h4 className="font-medium">Site Recommendations</h4>
								<ul className="text-sm space-y-2">
									{/* Example: site recommendations logic can be added here */}
									{sitesOut.map((site, idx) => (
										<li key={idx} className="border-b pb-2 mb-2">
											<strong>{String(site.site_name || site.site_id)}:</strong>
											<ul className="list-disc ml-4">
												{/* Add recommendation logic here */}
												<li>Site is optimized for 340B</li>
											</ul>
										</li>
									))}
								</ul>
							</div>
						</div>
						<div className="mt-6 flex gap-4">
							<ExportMenu rows={sitesOut} filename={`site-recommendations-${Date.now()}`} />
							<ExportMenu rows={providersOut} filename={`provider-summary-${Date.now()}`} />
							{purchaseAnalysis && <ExportMenu rows={purchaseAnalysis.flaggedRows} filename={`purchase-analysis-${Date.now()}`} />}
						</div>
						<div className="mt-4">
							<Button onClick={() => window.print()}>Print Report</Button>
						</div>
						{/* Price/Restriction pipeline */}
						<Card className="p-4 space-y-4 mt-8">
							<h2 className="text-xl font-medium">Price Catalog, Purchases, Restrictions</h2>
							<div className="grid md:grid-cols-3 gap-3">
								<div className="space-y-1">
									<Label>Price Catalog</Label>
									<FileUploader onParsed={parsed => {
										if (parsed.kind === "table") setPriceCatalog(parsed.rows);
									}} label="Upload price catalog" />
								</div>
								<div className="space-y-1">
									<Label>Purchase History</Label>
									<FileUploader onParsed={parsed => {
										if (parsed.kind === "table") setPurchaseHistory(parsed.rows);
									}} label="Upload purchase history" />
								</div>
								<div className="space-y-1">
									<Label>Price-Restricted NDCs</Label>
									<FileUploader onParsed={parsed => {
										if (parsed.kind === "table") onRestrictedNDCs(parsed.rows);
									}} label="Upload restricted NDCs" />
								</div>
							</div>
							{purchaseAnalysis && (
								<div className="space-y-2">
									<h4 className="font-medium">Purchase Analysis</h4>
									<DataTable rows={purchaseAnalysis.flaggedRows} />
									<div className="grid md:grid-cols-2 gap-4 mt-2">
										<Card className="p-3">
											<h5 className="font-medium">Summary</h5>
											<ul className="text-sm space-y-1">
												<li>Total Spend: ${purchaseAnalysis.totalSpend.toLocaleString()}</li>
												<li>Restricted Spend: ${purchaseAnalysis.restrictedSpend.toLocaleString()}</li>
												<li>Flagged Purchases: {purchaseAnalysis.flaggedCount}</li>
												<li>Over Spend: ${purchaseAnalysis.overSpend.toLocaleString()}</li>
												<li>Under Spend: ${purchaseAnalysis.underSpend.toLocaleString()}</li>
											</ul>
										</Card>
										<Card className="p-3">
											<h5 className="font-medium">Export</h5>
											<ExportMenu rows={purchaseAnalysis.flaggedRows} filename={`purchase-analysis-${Date.now()}`} />
										</Card>
									</div>
								</div>
							)}
						</Card>
					</Card>
					<CrosswalkKPIs
						providers={dashboardProviders}
						sites={dashboardSites}
						purchases={dashboardPurchases}
						catalog={dashboardCatalog}
						restrictions={dashboardRestrictions}
					/>
					<div className="flex items-center gap-2 mb-2">
						<h3 className="font-bold">KPIs</h3>
						<TooltipIcon message="Key performance indicators for your 340B program." />
					</div>
					<CrosswalkCharts
						providers={dashboardProviders}
						sites={dashboardSites}
						purchases={dashboardPurchases}
						catalog={dashboardCatalog}
						restrictions={dashboardRestrictions}
					/>
					<div className="flex items-center gap-2 mb-2">
						<h3 className="font-bold">Charts</h3>
						<TooltipIcon message="Visualize trends and patterns in your data." />
					</div>
					<div className="bg-white dark:bg-gray-800 rounded shadow p-4 purchases-over-time-chart">
						<div className="flex items-center gap-2 mb-2">
							<h3 className="font-bold">Purchases Over Time by Site</h3>
							<TooltipIcon message="Track monthly purchase volumes for each site." />
						</div>
						<Line data={purchasesOverTimeData} />
					</div>
					<div className="bg-blue-50 dark:bg-blue-900 rounded shadow p-4">
						<div className="flex items-center gap-2 mb-2">
							<h3 className="font-bold">Advanced Analytics</h3>
							<TooltipIcon message="Identify issues, trends, and predictions for your 340B program." />
						</div>
						<div className="mb-2">
							<strong>Top NDCs (by quantity):</strong>
							<ul className="list-disc ml-6">
								{getTopNDCs(dashboardPurchases).map(({ ndc9, qty }) => (
									<li key={ndc9}>{ndc9}: {qty}</li>
								))}
							</ul>
						</div>
						<div className="mb-2">
							<strong>Cost Outliers:</strong>
							<ul className="list-disc ml-6">
								{getCostOutliers(dashboardPurchases).map((p, idx) => (
									<li key={idx}>NDC {p.ndc9} on {p.date}: ${p.unitCost}</li>
								))}
							</ul>
						</div>
						<div className="mb-2">
							<strong>Sites with No Credentialed Providers:</strong>
							<ul className="list-disc ml-6">
								{getProviderGaps(dashboardSites, dashboardProviders).map(site => (
									<li key={site.id}>{site.name}</li>
								))}
							</ul>
						</div>
						<div className="mb-2">
							<strong>Purchase Trend:</strong>
							{(() => {
								const trend = getPurchaseTrends(dashboardPurchases);
								if (typeof trend === "string") return trend;
								return <span>{trend.trend} (last month: {trend.months[trend.months.length-1]}, qty: {trend.values[trend.values.length-1]})</span>;
							})()}
						</div>
						<div className="mb-2">
							<strong>Predicted Next Month Purchases:</strong>
							{(() => {
								const pred = predictNextMonth(dashboardPurchases);
								return typeof pred === "string" ? pred : <span>{pred}</span>;
							})()}
						</div>
					</div>
					{/* Drilldown selector */}
					<div className="bg-gray-50 rounded p-4 mb-4">
						<label className="block font-semibold mb-2" htmlFor="drilldown-site">Drill Down by Site:</label>
						<select id="drilldown-site" title="Select a site for drilldown" value={drillSiteId ?? ""} onChange={e => setDrillSiteId(e.target.value || null)} className="border rounded p-2">
							<option value="">Select a site...</option>
							{dashboardSites.map(site => (
								<option key={site.id} value={site.id}>{site.name}</option>
							))}
						</select>
						{drillSite && (
							<div className="mt-4">
								<h4 className="font-bold">Site: {drillSite.name}</h4>
								<div className="mb-2">Status: <span className="font-mono">{drillSite.status}</span></div>
								<div className="mb-2">Providers: {drillProviders.length}</div>
								<div className="mb-2">Purchases: {drillPurchases.length}</div>
								{/* Suggested actions */}
								{suggestedActions.length > 0 && (
									<div className="mb-2">
										<h5 className="font-semibold">Suggested Actions:</h5>
										<ul className="list-disc ml-6">
											{suggestedActions.map((action, idx) => <li key={idx}>{action}</li>)}
										</ul>
									</div>
								)}
								{/* Export buttons */}
								<div className="flex gap-2 mt-2">
									<Button onClick={exportTableData}>Export Table (CSV)</Button>
									<Button onClick={exportChartAsImage}>Export Chart (PNG)</Button>
								</div>
								{/* Exportable table */}
								<div className="mt-4">
									<DataTable columns={["site", "ndc11", "ndc9", "date", "qty", "unitCost", "payer"]} rows={drillPurchases.map(p => ({
										site: drillSite.name,
										ndc11: p.ndc11,
										ndc9: p.ndc9,
										date: p.date,
										qty: p.qty,
										unitCost: p.unitCost,
										payer: p.payer,
									}))} />
								</div>
							</div>
						)}
					</div>
					  {/* Sites/Eligibility section redesign: tabbed UI for Sites/Provider uploads and crosswalk */}
					  <SiteProviderCrosswalk />
				</div>
				{showMapper && (
	<ColumnMapperDialog
		rows={mapperRows}
		onApply={handleMapperApply}
	/>
)}
<Card title="Audit Findings" className="mt-4">
	{auditFindings.length === 0 ? (
		<div className="text-green-600">No issues found. All master lists are healthy.</div>
	) : (
		<>
			<div className="flex gap-2 mb-2">
			<Button size="sm" variant="default" onClick={() => {
					const csv = exportFindingsToCSV(auditFindings);
					const blob = new Blob([csv], { type: 'text/csv' });
					const url = URL.createObjectURL(blob);
					const a = document.createElement('a');
					a.href = url;
					a.download = `audit-findings-${Date.now()}.csv`;
					a.click();
					URL.revokeObjectURL(url);
				}}>Export CSV</Button>
			<Button size="sm" variant="secondary" onClick={() => {
					const json = exportFindingsToJSON(auditFindings);
					const blob = new Blob([json], { type: 'application/json' });
					const url = URL.createObjectURL(blob);
					const a = document.createElement('a');
					a.href = url;
					a.download = `audit-findings-${Date.now()}.json`;
					a.click();
					URL.revokeObjectURL(url);
				}}>Export JSON</Button>
			</div>
			<ul className="list-disc ml-6">
				{auditFindings.map((finding, idx) => (
					<li key={idx} className={
						finding.severity === 'error' ? 'text-red-600' : finding.severity === 'warn' ? 'text-yellow-600' : 'text-blue-600'
					}>
						<strong>{finding.entity}:</strong> {finding.message}
					</li>
				))}
			</ul>
		</>
	)}
</Card>
			</div>
		</ErrorBoundary>
	);
}