import { SEO } from "@/components/SEO";
import { FileUploader } from "@/components/common/FileUploader";
import { DataTable } from "@/components/common/DataTable";
import { ChartDisplay } from "@/components/common/ChartDisplay";
import { ExportMenu } from "@/components/common/ExportMenu";
import { Button } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { ArrowLeft } from "lucide-react";
import { Link } from "react-router-dom";
import { useEffect, useMemo, useState } from "react";
import { ParsedFile } from "@/services/parsers/FileParsers";
import { LocalStore } from "@/services/storage/LocalStore";
import { useToast } from "@/hooks/use-toast";

type Row = Record<string, unknown>;
type LibraryDoc = { name?: string; kind?: string; rows?: Row[]; validFrom?: number; validTo?: number; officialType?: string };

export default function CrystalBall() {
  const { toast } = useToast();

  // Inputs
  const [rows, setRows] = useState<Row[]>([]);
  const [asOf, setAsOf] = useState<string>("");
  const [scenario, setScenario] = useState<string>("");

  // Library / reference docs
  const [docs, setDocs] = useState<LibraryDoc[]>([]);
  const [libDocs, setLibDocs] = useState<string[]>([]);
  const [selectedDoc, setSelectedDoc] = useState<string>("");
  const [refs, setRefs] = useState<{ providers?: string; sites?: string; opais?: string; ndc_list?: string }>({});

  // Output
  const [warnings, setWarnings] = useState<string[]>([]);
  const [resultRows, setResultRows] = useState<Row[]>([]);
  const [saveName, setSaveName] = useState<string>("");

  // Parse upload
  const onParsed = (p: ParsedFile) => {
    if (p.kind === "table") setRows(p.rows);
  };

  // Load library lists on mount
  useEffect(() => {
    (async () => {
      const list = await LocalStore.list<LibraryDoc>("documents");
      const withNames: LibraryDoc[] = list.map((l) => ({ name: l.key, ...(l.value || {}) }));
      setDocs(withNames);
      setLibDocs(withNames.filter((d) => Array.isArray(d.rows)).map((d) => String(d.name)));
    })();
  }, []);

  // Group docs by officialType for pickers
  const byType = useMemo(() => {
    const map: Record<string, LibraryDoc[]> = {};
    docs.forEach((d) => {
      const t = d.officialType ? String(d.officialType) : "";
      if (!t) return;
      if (!map[t]) map[t] = [];
      map[t].push(d);
    });
    return map;
  }, [docs]);

  // Helpers
  const unionColumns = (rws: Row[]) => Array.from(new Set(rws.flatMap((r) => Object.keys(r || {}))));
  const findCol = (cols: string[], names: string[]) => {
    const lower = cols.map((c) => c.toLowerCase());
    for (const n of names) {
      const i = lower.indexOf(n.toLowerCase());
      if (i >= 0) return cols[i];
    }
    return undefined;
  };

  async function runScenario() {
    if (!scenario) {
      toast({ title: "Choose a scenario", variant: "destructive" });
      return;
    }
    if (!rows.length) {
      toast({ title: "Upload or load a table first", variant: "destructive" });
      return;
    }

    const asOfMs = asOf ? new Date(asOf + "T00:00:00").getTime() : undefined;

    // get a doc by name from library
    const getDoc = async (name?: string) =>
      name ? (await LocalStore.get<LibraryDoc>("documents", name)) ?? undefined : undefined;

    // select references
    const selected = {
      providers: await getDoc(refs.providers),
      sites: await getDoc(refs.sites),
      opais: await getDoc(refs.opais),
      ndc_list: await getDoc(refs.ndc_list),
    };

    // filter by validFrom/validTo if asOf set
    const w: string[] = [];
    const activeDoc = (d?: LibraryDoc) => {
      if (!d) return undefined;
      if (!asOfMs) return d;
      const vf = typeof d.validFrom === "number" ? d.validFrom : undefined;
      const vt = typeof d.validTo === "number" ? d.validTo : undefined;
      const inRange = (vf ? asOfMs >= vf : true) && (vt ? asOfMs <= vt : true);
      if (!inRange) w.push(`${d.name || d.kind || "document"} not active for selected date`);
      return inRange ? d : undefined;
    };

    const active = {
      providers: activeDoc(selected.providers),
      sites: activeDoc(selected.sites),
      opais: activeDoc(selected.opais),
      ndc_list: activeDoc(selected.ndc_list),
    };

    // detect columns in input
    const allCols = unionColumns(rows);
    const detect = {
      ndc: findCol(allCols, ["ndc", "ndc11", "ndc_11"]),
      site: findCol(allCols, ["site", "location", "department_id", "dept_id"]),
      qty: findCol(allCols, ["quantity", "qty", "units"]),
      cost: findCol(allCols, ["cost", "amount", "price"]),
    };

    let out: Row[] = [];

    if (scenario === "change_ndc") {
      // baseline what-if: 5% savings for top-cost NDCs
      const map = new Map<string, { ndc: string; volume: number; estCost: number }>();
      for (const r of rows) {
        const ndc = detect.ndc ? String(r[detect.ndc] ?? "").trim() : "unknown";
        const qty = detect.qty ? Number(r[detect.qty] ?? 0) : 1;
        const cost = detect.cost ? Number(r[detect.cost] ?? 0) : 0;
        const cur = map.get(ndc) || { ndc, volume: 0, estCost: 0 };
        cur.volume += isFinite(qty) ? qty : 0;
        cur.estCost += isFinite(cost) ? cost : 0;
        map.set(ndc, cur);
      }
      out = Array.from(map.values())
        .map((x) => ({ ...x, estSavings: Number((x.estCost * 0.05).toFixed(2)) }))
        .sort((a, b) => (b.estSavings as number) - (a.estSavings as number))
        .slice(0, 50);
    } else if (scenario === "change_340b_designation") {
      // estimate 3% impact among eligible site rows
      const siteCol = detect.site;
      const eligSet = new Set<string>();
      const siteRows = active.sites?.rows ?? [];
      if (siteRows.length && siteCol) {
        const sCols = unionColumns(siteRows);
        const sKey = findCol(sCols, ["site", "location", "department_id", "dept_id"]);
        if (sKey) siteRows.forEach((r) => eligSet.add(String(r[sKey as keyof typeof r]).toLowerCase().trim()));
      }
      let eligible = 0;
      for (const r of rows) {
        const s = siteCol ? String(r[siteCol] ?? "").toLowerCase().trim() : "";
        if (!siteCol || eligSet.size === 0 || eligSet.has(s)) eligible++;
      }
      const estChange = Math.round(eligible * 0.03);
      out = [
        { metric: "eligible_rows", value: eligible },
        { metric: "est_change_count", value: estChange },
      ];
    } else if (scenario === "add_contract_pharmacy") {
      // simple 2% volume uplift
      const total = rows.length;
      const uplift = Math.round(total * 0.02);
      out = [
        { metric: "total_rows", value: total },
        { metric: "est_uplift_rows", value: uplift },
      ];
    } else if (scenario === "site_status_change") {
      // show top site by count and a 90% impact if inactive
      const siteCol = detect.site;
      const counts = new Map<string, number>();
      for (const r of rows) {
        const s = siteCol ? String(r[siteCol] ?? "").trim() : "unknown";
        counts.set(s, (counts.get(s) || 0) + 1);
      }
      const top = Array.from(counts.entries()).sort((a, b) => b[1] - a[1])[0];
      out = top ? [{ site: top[0], rowsAtSite: top[1], est_impact_if_inactive: Math.round(top[1] * 0.9) }] : [{ note: "No site column detected" }];
    }

    setWarnings(w);
    setResultRows(out);
    toast({ title: "Scenario computed", description: `${out.length} row(s)` });
  }

  async function loadFromLibrary() {
    if (!selectedDoc) return;
    const doc = await LocalStore.get<{ rows?: Row[] }>("documents", selectedDoc);
    setRows(doc?.rows || []);
    toast({ title: "Loaded from library", description: selectedDoc });
  }

  async function saveResults() {
    if (!resultRows.length || !saveName.trim()) return;
    await LocalStore.set("documents", saveName.trim(), { kind: "table", rows: resultRows });
    setSaveName("");
    toast({ title: "Saved to library", description: "Scenario results saved." });
  }

  return (
    <main className="container py-8 space-y-6">
      <SEO
        title="Crystal Ball | Mount Carmel 340B Platform"
        description="Predictive audit on claims and 340B extracts. Identify missed opportunities and forecasts."
      />

      <div className="flex items-center gap-4">
        <Link to="/">
          <Button variant="outline" size="sm">
            <ArrowLeft className="w-4 h-4 mr-2" />
            Return to Main Page
          </Button>
        </Link>
      </div>

      <h1 className="text-3xl font-heading">Crystal Ball (Predictive Audit)</h1>

      <Card className="p-4 space-y-3">
        <div className="grid md:grid-cols-3 gap-3 items-end">
          <div className="space-y-1">
            <Label>As of date</Label>
            <input
              type="date"
              className="border rounded h-9 px-2 bg-background w-full"
              aria-label="Crystal Ball as of date"
              value={asOf}
              onChange={(e) => setAsOf(e.target.value)}
            />
          </div>

          <div className="space-y-1">
            <Label>Scenario</Label>
            <Select value={scenario} onValueChange={setScenario}>
              <SelectTrigger>
                <SelectValue placeholder="Select scenario" />
              </SelectTrigger>
              <SelectContent>
                <SelectItem value="change_340b_designation">Change in 340B designation</SelectItem>
                <SelectItem value="change_ndc">Change an NDC</SelectItem>
                <SelectItem value="add_contract_pharmacy">Add contract pharmacy</SelectItem>
                <SelectItem value="site_status_change">Site status change</SelectItem>
              </SelectContent>
            </Select>
          </div>

          <div className="space-y-2">
            <Label>Upload claims or 340B extracts</Label>
            <FileUploader onParsed={onParsed} label="Select a file" />
            <div className="mt-3 p-3 border rounded">
              <div className="space-y-2">
                <Label>Or Load from Library</Label>
                <div className="flex items-center gap-2">
                  <Select value={selectedDoc} onValueChange={setSelectedDoc}>
                    <SelectTrigger>
                      <SelectValue placeholder="Select saved table" />
                    </SelectTrigger>
                    <SelectContent>
                      {libDocs.map((n) => (
                        <SelectItem key={n} value={n}>{n}</SelectItem>
                      ))}
                    </SelectContent>
                  </Select>
                  <Button variant="secondary" onClick={loadFromLibrary}>
                    Load
                  </Button>
                </div>
              </div>
            </div>
          </div>
        </div>

        {/* Reference pickers */}
        <div className="grid md:grid-cols-2 gap-3">
          <div className="space-y-1">
            <Label>Provider list</Label>
            <Select value={refs.providers} onValueChange={(v) => setRefs((p) => ({ ...p, providers: v }))}>
              <SelectTrigger>
                <SelectValue placeholder="Select provider list" />
              </SelectTrigger>
              <SelectContent>
                {(byType["providers"] || []).map((d) => (
                  <SelectItem key={String(d.name)} value={String(d.name)}>{String(d.name)}</SelectItem>
                ))}
              </SelectContent>
            </Select>
          </div>
          <div className="space-y-1">
            <Label>Site list</Label>
            <Select value={refs.sites} onValueChange={(v) => setRefs((p) => ({ ...p, sites: v }))}>
              <SelectTrigger>
                <SelectValue placeholder="Select site list" />
              </SelectTrigger>
              <SelectContent>
                {(byType["sites"] || []).map((d) => (
                  <SelectItem key={String(d.name)} value={String(d.name)}>{String(d.name)}</SelectItem>
                ))}
              </SelectContent>
            </Select>
          </div>
          <div className="space-y-1">
            <Label>OPAIS data</Label>
            <Select value={refs.opais} onValueChange={(v) => setRefs((p) => ({ ...p, opais: v }))}>
              <SelectTrigger>
                <SelectValue placeholder="Select OPAIS data" />
              </SelectTrigger>
              <SelectContent>
                {(byType["opais"] || []).map((d) => (
                  <SelectItem key={String(d.name)} value={String(d.name)}>{String(d.name)}</SelectItem>
                ))}
              </SelectContent>
            </Select>
          </div>
          <div className="space-y-1">
            <Label>NDC list</Label>
            <Select value={refs.ndc_list} onValueChange={(v) => setRefs((p) => ({ ...p, ndc_list: v }))}>
              <SelectTrigger>
                <SelectValue placeholder="Select NDC list" />
              </SelectTrigger>
              <SelectContent>
                {(byType["ndc_list"] || []).map((d) => (
                  <SelectItem key={String(d.name)} value={String(d.name)}>{String(d.name)}</SelectItem>
                ))}
              </SelectContent>
            </Select>
          </div>
        </div>

        <div className="flex flex-col md:flex-row gap-3 md:items-end">
          <Button onClick={runScenario} disabled={!asOf || !scenario}>
            Run Scenario
          </Button>

          {/* Save scenario results to library */}
          {resultRows.length > 0 && (
            <div className="flex gap-2 items-center md:ml-auto">
              <Input
                value={saveName}
                onChange={(e) => setSaveName(e.target.value)}
                placeholder="Save results as..."
                className="w-64"
              />
              <Button onClick={saveResults} disabled={!saveName.trim()}>
                Save Results
              </Button>
            </div>
          )}
        </div>
      </Card>

      {warnings.length > 0 && (
        <Card className="p-3 border-destructive/30">
          <div className="text-xs text-destructive">{warnings.join(" • ")}</div>
        </Card>
      )}

      {resultRows.length > 0 && (
        <Card className="p-4 space-y-3">
          <div className="flex items-center justify-between">
            <h3 className="font-medium">Scenario Results</h3>
            <ExportMenu rows={resultRows} filename={`crystal-results-${Date.now()}`} />
          </div>
          <DataTable rows={resultRows} />
          <ChartDisplay
            data={resultRows.slice(0, 12).map((r, i) => ({
              name: String(Object.values(r)[0] ?? i + 1),
              value: Number(Object.values(r)[1]) || 0,
            }))}
          />
        </Card>
      )}

      {rows.length > 0 && (
        <Card className="p-4 space-y-3">
          <div className="flex items-center justify-between">
            <h3 className="font-medium">Input Preview</h3>
            <ExportMenu rows={rows} filename={`crystal-input-${Date.now()}`} />
          </div>
          <DataTable rows={rows} />
          <ChartDisplay
            data={rows.slice(0, 12).map((r, i) => ({
              name: String(i + 1),
              value: Number(Object.values(r)[0]) || 0,
            }))}
          />
        </Card>
      )}
    </main>
  );
}
