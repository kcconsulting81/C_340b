import { useLocation, Link } from "react-router-dom";
import { useMemo, useState } from "react";
import { SEO } from "@/components/SEO";
import { DataTable } from "@/components/common/DataTable";
import { ExportMenu } from "@/components/common/ExportMenu";
import { Button } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import { Label } from "@/components/ui/label";
import { ArrowLeft } from "lucide-react";

type Row = Record<string, unknown>;
type LocState = { rows?: Row[]; keyField?: string };

function excelSerialToDateString(n: number): string | null {
  if (!isFinite(n)) return null;
  // Treat reasonable Excel serial range
  if (n < 20000 || n > 80000) return null;
  const base = Date.UTC(1899, 11, 30); // Excel's epoch
  const ms = base + Math.round(n) * 86400000;
  const d = new Date(ms);
  if (isNaN(d.getTime())) return null;
  return d.toISOString().slice(0, 10);
}

function formatMaybeDate(v: unknown): unknown {
  if (v === null || v === undefined) return "";
  if (typeof v === "number") {
    const s = excelSerialToDateString(v);
    return s ?? v;
  }
  const str = String(v).trim();
  if (!str) return "";
  // Pure 5+ digit number strings might be excel serials too
  if (/^\d{5,6}$/.test(str)) {
    const n = Number(str);
    const s = excelSerialToDateString(n);
    if (s) return s;
  }
  // ISO or common date-like strings
  if (
    /^\d{4}-\d{1,2}-\d{1,2}$/.test(str) ||
    /^\d{1,2}\/\d{1,2}\/\d{2,4}$/.test(str) ||
    /^\d{1,2}-\d{1,2}-\d{2,4}$/.test(str)
  ) {
    const d = new Date(str);
    if (!isNaN(d.getTime())) return d.toISOString().slice(0, 10);
  }
  return v;
}

const ReconcilerPreview = () => {
  const loc = useLocation();
  const state = (loc.state || {}) as LocState;
  const [applyDateFormat, setApplyDateFormat] = useState(true);
  const [rowLimit, setRowLimit] = useState(1000);

  const formattedRows = useMemo(() => {
  const rows = state.rows || [];
    if (!applyDateFormat) return rows;
    return rows.map((r) => {
  const out: Row = {};
      Object.entries(r).forEach(([k, v]) => {
        out[k] = formatMaybeDate(v);
      });
      return out;
    });
  }, [state.rows, applyDateFormat]);

  return (
    <main className="container py-8 space-y-6">
      <SEO title="Reconciler Preview | Mount Carmel 340B Platform" description="Review resolved rows and export results." />

      <div className="flex items-center gap-4">
        <Link to="/modules/reconciler">
          <Button variant="outline" size="sm">
            <ArrowLeft className="w-4 h-4 mr-2" />
            Back to Reconciler
          </Button>
        </Link>
      </div>

      <h1 className="text-3xl font-heading">Reconciler Preview</h1>

      <Card className="p-4 space-y-3">
        <div className="flex items-center justify-between flex-wrap gap-3">
          <div className="text-sm text-muted-foreground">Key field: <span className="font-medium">{state.keyField || "(unknown)"}</span></div>
          <div className="flex items-center gap-2 text-sm">
            <input id="fmtdate" type="checkbox" className="h-4 w-4" checked={applyDateFormat} onChange={(e) => setApplyDateFormat(e.target.checked)} aria-label="Format date-like values" />
            <Label htmlFor="fmtdate">Format date-like values</Label>
            <span className="ml-3">Rows:</span>
            <select
              value={rowLimit}
              onChange={(e) => setRowLimit(Number(e.target.value))}
              className="border rounded h-8 px-2 bg-background"
              aria-label="Row limit"
            >
              {[200, 500, 1000, 2000, 5000].map(n => (
                <option key={n} value={n}>{n.toLocaleString()}</option>
              ))}
            </select>
            <ExportMenu rows={formattedRows} filename={`reconciled-${Date.now()}`} />
          </div>
        </div>

        <DataTable rows={formattedRows.slice(0, rowLimit)} />
      </Card>
    </main>
  );
};

export default ReconcilerPreview;
