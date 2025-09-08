import { useState, useMemo } from "react";
import { FileUploader } from "@/components/common/FileUploader";
import { SEO } from "@/components/SEO";
import { Card } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Button } from "@/components/ui/button";

export default function DshToRrcImpact() {
  // Example state for key financial metrics
  const [dshPayments, setDshPayments] = useState("");
  const [rrcPayments, setRrcPayments] = useState("");
  const [medicaidDays, setMedicaidDays] = useState("");
  const [medicareDays, setMedicareDays] = useState("");
  const [otherRevenue, setOtherRevenue] = useState("");
  const [result, setResult] = useState<string | null>(null);
  // Orphan drugs and purchases
  const [orphanDrugs, setOrphanDrugs] = useState<string[]>([]);
  const [purchaseRows, setPurchaseRows] = useState<any[]>([]);
  const [parsedCols, setParsedCols] = useState<string[]>([]);

  function onOrphanParsed(p: any) {
    if (p.kind === "table") {
      // Accept any column, flatten to string list
      const drugs = Array.from(new Set(p.rows.flatMap((r: any) => Object.values(r).map((v: any) => typeof v === 'string' ? v.trim().toLowerCase() : '').filter(Boolean))));
      setOrphanDrugs(drugs as string[]);
    }
  }
  function onPurchasesParsed(p: any) {
    if (p.kind === "table") {
      setPurchaseRows(p.rows);
      setParsedCols(Object.keys(p.rows[0] || {}));
    }
  }

  // Compute orphan/ineligible purchases
  const purchaseSummary = useMemo(() => {
    if (!purchaseRows.length || !orphanDrugs.length) return null;
    // Try to find a drug name column
    const drugCol = parsedCols.find(c => c.toLowerCase().includes("drug")) || parsedCols.find(c => c.toLowerCase().includes("name")) || parsedCols[0];
    const costCol = parsedCols.find(c => c.toLowerCase().includes("cost")) || parsedCols.find(c => c.toLowerCase().includes("amount")) || parsedCols.find(c => c.toLowerCase().includes("price"));
    let eligibleTotal = 0, orphanTotal = 0, orphanCount = 0, eligibleCount = 0;
    const flaggedRows = purchaseRows.map(r => {
      const drug = String(r[drugCol] || "").trim().toLowerCase();
      const cost = costCol ? Number(r[costCol]) || 0 : 0;
      const isOrphan = orphanDrugs.includes(drug);
      if (isOrphan) { orphanTotal += cost; orphanCount++; }
      else { eligibleTotal += cost; eligibleCount++; }
      return { ...r, orphan: isOrphan ? "Y" : "" };
    });
    return { flaggedRows, eligibleTotal, orphanTotal, orphanCount, eligibleCount, drugCol, costCol };
  }, [purchaseRows, orphanDrugs, parsedCols]);

  function calculateImpact() {
    // Placeholder logic: difference in payments
    const dsh = Number(dshPayments) || 0;
    const rrc = Number(rrcPayments) || 0;
    const impact = rrc - dsh;
    setResult(`Estimated impact: $${impact.toLocaleString()}`);
  }

  return (
    <main className="container py-8 space-y-6">
      <SEO title="DSH→RRC Financial Impact" description="Analyze the financial impact of converting a DSH hospital to RRC status." />
      <h1 className="text-3xl font-heading">DSH→RRC Financial Impact Analysis</h1>
      <Card className="p-4 space-y-4">
        <h2 className="text-xl font-medium">Input Metrics</h2>
        <div className="grid md:grid-cols-2 gap-4">
          <div className="space-y-1">
            <Label>Current DSH Payments ($)</Label>
            <Input type="number" value={dshPayments} onChange={e => setDshPayments(e.target.value)} />
          </div>
          <div className="space-y-1">
            <Label>Projected RRC Payments ($)</Label>
            <Input type="number" value={rrcPayments} onChange={e => setRrcPayments(e.target.value)} />
          </div>
          <div className="space-y-1">
            <Label>Medicaid Days</Label>
            <Input type="number" value={medicaidDays} onChange={e => setMedicaidDays(e.target.value)} />
          </div>
          <div className="space-y-1">
            <Label>Medicare Days</Label>
            <Input type="number" value={medicareDays} onChange={e => setMedicareDays(e.target.value)} />
          </div>
          <div className="space-y-1">
            <Label>Other Revenue ($)</Label>
            <Input type="number" value={otherRevenue} onChange={e => setOtherRevenue(e.target.value)} />
          </div>
        </div>
        <Button onClick={calculateImpact}>Calculate Impact</Button>
        {result && <div className="mt-4 text-lg font-bold">{result}</div>}
      </Card>

      <Card className="p-4 space-y-4">
        <h2 className="text-xl font-medium">Orphan Drug & Purchase Data</h2>
        <div className="grid md:grid-cols-2 gap-4">
          <div className="space-y-1">
            <Label>Upload Orphan Drug List</Label>
            <FileUploader onParsed={onOrphanParsed} label="Upload orphan drug list" />
            {orphanDrugs.length > 0 && <div className="text-xs mt-2">Loaded {orphanDrugs.length} orphan drugs.</div>}
          </div>
          <div className="space-y-1">
            <Label>Upload Previous Year Purchases</Label>
            <FileUploader onParsed={onPurchasesParsed} label="Upload purchase data" />
            {purchaseRows.length > 0 && <div className="text-xs mt-2">Loaded {purchaseRows.length} purchase rows.</div>}
          </div>
        </div>
        {purchaseSummary && (
          <div className="mt-4">
            <h3 className="font-medium">Purchase Summary</h3>
            <div className="text-xs grid sm:grid-cols-4 gap-2 p-2 border rounded bg-muted/40 mb-2">
              <div><span className="font-medium">Eligible Purchases:</span> {purchaseSummary.eligibleCount} (${purchaseSummary.eligibleTotal.toLocaleString()})</div>
              <div><span className="font-medium">Orphan Purchases:</span> {purchaseSummary.orphanCount} (${purchaseSummary.orphanTotal.toLocaleString()})</div>
              <div><span className="font-medium">Total Purchases:</span> {purchaseRows.length}</div>
              <div><span className="font-medium">Drug Column:</span> {purchaseSummary.drugCol}</div>
            </div>
            <table className="w-full text-xs border">
              <thead>
                <tr>
                  {parsedCols.map(c => <th key={c} className="border px-1 py-0.5">{c}</th>)}
                  <th className="border px-1 py-0.5">Orphan?</th>
                </tr>
              </thead>
              <tbody>
                {purchaseSummary.flaggedRows.slice(0,100).map((r,i) => (
                  <tr key={i} className={r.orphan === "Y" ? "bg-rose-100" : ""}>
                    {parsedCols.map(c => <td key={c} className="border px-1 py-0.5">{String(r[c])}</td>)}
                    <td className="border px-1 py-0.5">{r.orphan}</td>
                  </tr>
                ))}
              </tbody>
            </table>
            {purchaseRows.length > 100 && <div className="text-xs mt-2">Showing first 100 rows.</div>}
          </div>
        )}
      </Card>
    </main>
  );
}
