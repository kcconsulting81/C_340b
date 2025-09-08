import { SEO } from "@/components/SEO";
import { FileUploader } from "@/components/common/FileUploader";
import DataTable from "@/components/common/DataTable";
import { ChartDisplay } from "@/components/common/ChartDisplay";
import { ExportMenu } from "@/components/common/ExportMenu";
import { Button } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import { Label } from "@/components/ui/label";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { ArrowLeft } from "lucide-react";
import { Link, useLocation } from "react-router-dom";
import { useEffect, useMemo, useState } from "react";
import { ParsedFile } from "@/services/parsers/FileParsers";
import { LocalStore } from "@/services/storage/LocalStore";
import { useToast } from "@/hooks/use-toast";

type Row = Record<string, unknown>;
type OfficialSelection = {
  providers?: string;
  sites?: string;
  opais?: string;
  ndc_list?: string;
  medicaid?: string;
  asOf?: string;
} | null;

type StoredDoc = {
  name?: string;
  kind?: "table" | "text";
  rows?: Row[];
  text?: string;
  officialType?: string;
  validFrom?: number;
  validTo?: number;
};

const AuditEngine = () => {
  const [rows, setRows] = useState<Row[]>([]);
  const [official, setOfficial] = useState<OfficialSelection>(null);
  const [asOf, setAsOf] = useState<string>("");
  const [mapping, setMapping] = useState<{
    npi?: string;
    site?: string;
    ndc?: string;
    date?: string;
    medicaidCol?: string;
    medicaidValue?: string;
  }>({});
  const [issues, setIssues] = useState<Row[]>([]);
  const [issueSummary, setIssueSummary] = useState<Record<string, number>>({});
  const [loaded, setLoaded] = useState<{
    providers?: StoredDoc;
    sites?: StoredDoc;
    ndc_list?: StoredDoc;
    opais?: StoredDoc;
    medicaid?: StoredDoc;
  }>({});
  const [warnings, setWarnings] = useState<string[]>([]);
  const { toast } = useToast();
  const [libDocs, setLibDocs] = useState<string[]>([]);
  const [selectedDoc, setSelectedDoc] = useState<string>("");

  const loc = useLocation() as { state?: { official?: OfficialSelection } };

  // 1) Accept incoming "official" selection (from Document Manager)
  useEffect(() => {
    if (loc.state?.official) {
      setOfficial(loc.state.official);
      if (loc.state.official.asOf) setAsOf(loc.state.official.asOf);
    }
  }, [loc.state]);

  // 2) Persist/restore mapping selections
  useEffect(() => {
    (async () => {
      const saved = await LocalStore.get<{
        npi?: string;
        site?: string;
        ndc?: string;
        date?: string;
        medicaidCol?: string;
        medicaidValue?: string;
      }>("audit", "mapping-default");
      if (saved) setMapping(saved);
    })();
  }, []);
  useEffect(() => {
    (async () => {
      await LocalStore.set("audit", "mapping-default", mapping);
    })();
  }, [mapping]);

  // 3) List library tables for "Load from Library"
  useEffect(() => {
    (async () => {
      const list = await LocalStore.list<{ rows?: Row[] }>("documents");
      setLibDocs(list.filter((l) => Array.isArray(l.value?.rows)).map((l) => l.key));
    })();
  }, []);

  // File upload handler
  const handleParsed = (parsed: ParsedFile) => {
    if (parsed.kind === "table") setRows(parsed.rows);
  };

  // Claims headers (FILTER: drop blank headers so Radix Select never crashes)
  const claimHeaders = useMemo(
    () =>
      Array.from(new Set(rows.flatMap((r) => Object.keys(r || {})))).filter(
        (h) => String(h ?? "").trim().length > 0
      ),
    [rows]
  );

  // ---------- Auto-pick latest official providers/sites from Crosswalk ----------
  // Choose the best doc of a given officialType for a given "as of" date.
  function pickOfficial(
    docs: StoredDoc[],
    type: "providers" | "sites",
    asOfMs?: number
  ): StoredDoc | undefined {
    const candidates = docs.filter(
      (d) => d.officialType === type && Array.isArray(d.rows) && d.rows!.length > 0
    );
    if (!candidates.length) return undefined;

    // If asOf provided, prefer docs whose validity window contains it
    if (asOfMs) {
      const active = candidates.filter((d) => {
        const vf = typeof d.validFrom === "number" ? d.validFrom : undefined;
        const vt = typeof d.validTo === "number" ? d.validTo : undefined;
        const inRange = (vf ? asOfMs >= vf : true) && (vt ? asOfMs <= vt : true);
        return inRange;
      });
      if (active.length) {
        // among active, prefer the one with the most recent validFrom
        active.sort((a, b) => (b.validFrom || 0) - (a.validFrom || 0));
        return active[0];
      }
    }

    // Fallback: most recent "validFrom", then just first
    candidates.sort((a, b) => (b.validFrom || 0) - (a.validFrom || 0));
    return candidates[0];
  }

  // Pull from LocalStore and auto-fill "official" if not already provided
  useEffect(() => {
    (async () => {
      const list = await LocalStore.list<StoredDoc>("documents");
      const docs: StoredDoc[] = list.map((l) => ({ name: l.key, ...(l.value || {}) }));

      const asMs = asOf ? new Date(asOf + "T00:00:00").getTime() : undefined;

      const chosenProviders = pickOfficial(docs, "providers", asMs);
      const chosenSites = pickOfficial(docs, "sites", asMs);

      setOfficial((prev) => {
        const next = { ...(prev || {}) };
        if (!next.providers && chosenProviders?.name) next.providers = chosenProviders.name;
        if (!next.sites && chosenSites?.name) next.sites = chosenSites.name;
        if (!next.asOf && asOf) next.asOf = asOf;
        return next;
      });
    })();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [asOf]); // rerun if user changes As Of

  // ---------- Load the selected official docs (respecting as-of validity) ----------
  const loadOfficialDocs = async () => {
    const getDoc = async (name?: string) =>
      name ? await LocalStore.get<StoredDoc>("documents", name) : undefined;

    const asOfMs = asOf ? new Date(asOf + "T00:00:00").getTime() : undefined;
    const w: string[] = [];
    const activeDoc = (d: StoredDoc | null | undefined) => {
      if (!d) return undefined;
      if (!asOfMs) return d; // no filtering if As Of not set
      const vf = typeof d.validFrom === "number" ? d.validFrom : undefined;
      const vt = typeof d.validTo === "number" ? d.validTo : undefined;
      const inRange = (vf ? asOfMs >= vf : true) && (vt ? asOfMs <= vt : true);
      if (!inRange) w.push(`${d.name || d?.kind || "document"} not active for selected date`);
      return inRange ? d : undefined;
    };

    const next = {
      providers: activeDoc(await getDoc(official?.providers)),
      sites: activeDoc(await getDoc(official?.sites)),
      opais: activeDoc(await getDoc(official?.opais)),
      ndc_list: activeDoc(await getDoc(official?.ndc_list)),
      medicaid: activeDoc(await getDoc(official?.medicaid)),
    };
    setLoaded(next);
    setWarnings(w);
    if (w.length) toast({ title: "Some official lists are not active for As of date", variant: "destructive" });
  };

  useEffect(() => {
    void loadOfficialDocs();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [official, asOf]);

  // ---------- Audit ----------
  const runAudit = () => {
    if (rows.length === 0) {
      toast({ title: "Upload claims or NDC lists", variant: "destructive" });
      return;
    }
    const out: Row[] = [];
    const toLowerSet = (arr: Row[] | undefined, col: string | undefined) => {
      const s = new Set<string>();
      if (!arr || !col) return s;
      arr.forEach((r) =>
        s.add(String((r as Record<string, unknown>)[col] ?? "").toLowerCase().trim())
      );
      return s;
    };
    // Find column names inside official lists
    const colIn = (rows: Row[] | undefined, labels: string[]) => {
      if (!rows || rows.length === 0) return undefined;
      const cols = Object.keys(rows[0] as Record<string, unknown>);
      const lower = cols.map((c) => c.toLowerCase());
      for (const l of labels) {
        const idx = lower.indexOf(l);
        if (idx >= 0) return cols[idx];
      }
      return undefined;
    };

    const providersNpiCol = colIn(loaded.providers?.rows, ["npi", "npi_number", "npiid"]);
    const sitesCol = colIn(loaded.sites?.rows, [
      "site",
      "location",
      "department_id",
      "dept_id",
      "facility",
      "pos",
      "site_id",
    ]);
    const ndcCol = colIn(loaded.ndc_list?.rows, ["ndc", "ndc11", "ndc_11"]);

    // Medicaid list inference
    const medicaidNpiCol = colIn(loaded.medicaid?.rows, ["npi", "npi_number", "npiid"]);
    const medicaidSiteCol = colIn(loaded.medicaid?.rows, [
      "site",
      "location",
      "department_id",
      "dept_id",
      "facility",
      "pos",
      "site_id",
    ]);
    const medicaidStatusCol = colIn(loaded.medicaid?.rows, [
      "carve_in",
      "carvein",
      "carve-in",
      "carve",
      "status",
      "carve_out",
      "carveout",
      "carve-out",
    ]);

    const providerSet = toLowerSet(loaded.providers?.rows, providersNpiCol);
    const siteSet = toLowerSet(loaded.sites?.rows, sitesCol);
    const ndcSet = toLowerSet(loaded.ndc_list?.rows, ndcCol);

    const npiCol = mapping.npi;
    const siteCol = mapping.site;
    const ndcClaimCol = mapping.ndc;
    const medicaidCol = mapping.medicaidCol;
    const medicaidMatch = (mapping.medicaidValue || "medicaid").toLowerCase().trim();

    const isMedicaidClaim = (r: Row) => {
      if (!medicaidCol) return false;
      const raw = String((r as Record<string, unknown>)[medicaidCol] ?? "").toLowerCase();
      if (!medicaidMatch) return raw.trim().length > 0; // any non-empty indicator
      return raw.includes(medicaidMatch);
    };

    const medicaidStatusFor = (npi: string, site: string) => {
      const rowsM = loaded.medicaid?.rows as Row[] | undefined;
      if (!rowsM || !medicaidStatusCol) return "unknown";
      const norm = (s: unknown) => String(s ?? "").toLowerCase().trim();
      const match = rowsM.find((mr) => {
        const row = mr as Record<string, unknown>;
        const nOk = medicaidNpiCol ? norm(row[medicaidNpiCol]) === npi : true;
        const sOk = medicaidSiteCol ? norm(row[medicaidSiteCol]) === site : true;
        return nOk && sOk;
      });
      if (!match) return "unknown";
      const val = norm((match as Record<string, unknown>)[medicaidStatusCol]);
      if (!val) return "unknown";
      if (/(out|carve[-_ ]?out|no)/.test(val)) return "out";
      if (/(in|carve[-_ ]?in|yes|y)/.test(val)) return "in";
      return "unknown";
    };

    rows.forEach((r, idx) => {
      const add = (issueType: string, field: string, value: unknown, detail?: string) =>
        out.push({ row: idx + 1, issueType, field, value, detail });

      if (npiCol) {
        const npi = String((r as Record<string, unknown>)[npiCol] ?? "")
          .toLowerCase()
          .trim();
        if (npi && providerSet.size && !providerSet.has(npi))
          add("provider_not_found", npiCol, (r as Record<string, unknown>)[npiCol], "NPI not in provider list");
      }

      if (siteCol) {
        const site = String((r as Record<string, unknown>)[siteCol] ?? "")
          .toLowerCase()
          .trim();
        if (site && siteSet.size && !siteSet.has(site))
          add("site_not_found", siteCol, (r as Record<string, unknown>)[siteCol], "Site not in site list");
      }

      if (ndcClaimCol) {
        const ndc = String((r as Record<string, unknown>)[ndcClaimCol] ?? "")
          .toLowerCase()
          .trim();
        if (ndc && ndcSet.size && !ndcSet.has(ndc))
          add("ndc_not_found", ndcClaimCol, (r as Record<string, unknown>)[ndcClaimCol], "NDC not in authorized list");
      }

      if (isMedicaidClaim(r)) {
        const npi = npiCol ? String((r as Record<string, unknown>)[npiCol] ?? "").toLowerCase().trim() : "";
        const site = siteCol ? String((r as Record<string, unknown>)[siteCol] ?? "").toLowerCase().trim() : "";
        const status = medicaidStatusFor(npi, site);
        if (status === "out")
          add("medicaid_carve_out_claim", medicaidCol || "", (r as Record<string, unknown>)[medicaidCol || ""], "Claim appears Medicaid but entity is carved OUT");
        if (status === "unknown")
          add("medicaid_not_listed", medicaidCol || "", (r as Record<string, unknown>)[medicaidCol || ""], "Medicaid status not found for provider/site");
      }
    });

    const summary: Record<string, number> = {};
    out.forEach((i) => {
      summary[String(i.issueType)] = (summary[String(i.issueType)] || 0) + 1;
    });
    setIssueSummary(summary);
    setIssues(out);
    toast({ title: "Audit complete", description: `${out.length} issues` });
  };

  return (
    <main className="container py-8 space-y-6">
      <SEO
        title="Audit Engine | Mount Carmel 340B Platform"
        description="Validate claims using provider, site, and NDC lists. Flag issues and export results."
      />

      <div className="flex items-center gap-4">
        <Link to="/">
          <Button variant="outline" size="sm">
            <ArrowLeft className="w-4 h-4 mr-2" />
            Return to Main Page
          </Button>
        </Link>
      </div>

      <header>
        <h1 className="text-3xl font-heading">Audit Engine</h1>
        <p className="text-muted-foreground mt-1">Validate claims, flag issues, and export results.</p>
      </header>

      <section className="space-y-4">
        {official && (
          <Card className="p-3 text-xs space-y-2">
            <div className="font-medium">Official lists</div>
            <div className="grid sm:grid-cols-2 lg:grid-cols-4 gap-2">
              <div>As of: {asOf || "(not set)"}</div>
              <div>Providers: {official.providers || "-"}</div>
              <div>Sites: {official.sites || "-"}</div>
              <div>OPAIS: {official.opais || "-"}</div>
              <div>NDC list: {official.ndc_list || "-"}</div>
            </div>
            {warnings.length > 0 && <div className="text-destructive">{warnings.join(" • ")}</div>}
          </Card>
        )}

        <div className="grid md:grid-cols-2 gap-3">
          <FileUploader onParsed={handleParsed} label="Upload claims or NDC lists" />
          <div className="p-4 border rounded">
            <div className="space-y-2">
              <Label>As of date (to pick active official lists)</Label>
              <input
                type="date"
                className="border rounded h-9 px-2 bg-background w-full"
                aria-label="Audit as of date"
                value={asOf}
                onChange={(e) => setAsOf(e.target.value)}
              />
            </div>

            <div className="space-y-2 mt-3">
              <Label>Load claims from Library</Label>
              <div className="flex items-center gap-2">
                <Select value={selectedDoc} onValueChange={setSelectedDoc}>
                  <SelectTrigger>
                    <SelectValue placeholder="Select saved table" />
                  </SelectTrigger>
                  <SelectContent>
                    {libDocs.map((n) => (
                      <SelectItem key={n} value={n}>
                        {n}
                      </SelectItem>
                    ))}
                  </SelectContent>
                </Select>
                <Button
                  variant="secondary"
                  onClick={async () => {
                    if (!selectedDoc) return;
                    const doc = await LocalStore.get<{ rows?: Row[] }>("documents", selectedDoc);
                    setRows(doc?.rows || []);
                    toast({ title: "Loaded from library", description: selectedDoc });
                  }}
                >
                  Load
                </Button>
              </div>
            </div>
          </div>
        </div>

        {rows.length > 0 && (
          <Card className="p-3 space-y-3">
            <div className="grid md:grid-cols-5 gap-3 items-end">
              <div className="space-y-1">
                <Label>Claims NPI column</Label>
                <Select value={mapping.npi} onValueChange={(v) => setMapping((p) => ({ ...p, npi: v }))}>
                  <SelectTrigger>
                    <SelectValue placeholder="Select NPI" />
                  </SelectTrigger>
                  <SelectContent>
                    {claimHeaders.map((h) => (
                      <SelectItem key={h} value={h}>
                        {h}
                      </SelectItem>
                    ))}
                  </SelectContent>
                </Select>
              </div>
              <div className="space-y-1">
                <Label>Claims Site column</Label>
                <Select value={mapping.site} onValueChange={(v) => setMapping((p) => ({ ...p, site: v }))}>
                  <SelectTrigger>
                    <SelectValue placeholder="Select Site" />
                  </SelectTrigger>
                  <SelectContent>
                    {claimHeaders.map((h) => (
                      <SelectItem key={h} value={h}>
                        {h}
                      </SelectItem>
                    ))}
                  </SelectContent>
                </Select>
              </div>
              <div className="space-y-1">
                <Label>Claims NDC column</Label>
                <Select value={mapping.ndc} onValueChange={(v) => setMapping((p) => ({ ...p, ndc: v }))}>
                  <SelectTrigger>
                    <SelectValue placeholder="Select NDC" />
                  </SelectTrigger>
                  <SelectContent>
                    {claimHeaders.map((h) => (
                      <SelectItem key={h} value={h}>
                        {h}
                      </SelectItem>
                    ))}
                  </SelectContent>
                </Select>
              </div>
              <div className="space-y-1">
                <Label>Medicaid indicator column</Label>
                <Select
                  value={mapping.medicaidCol}
                  onValueChange={(v) => setMapping((p) => ({ ...p, medicaidCol: v }))}
                >
                  <SelectTrigger>
                    <SelectValue placeholder="Select Medicaid/Payer column" />
                  </SelectTrigger>
                  <SelectContent>
                    {claimHeaders.map((h) => (
                      <SelectItem key={h} value={h}>
                        {h}
                      </SelectItem>
                    ))}
                  </SelectContent>
                </Select>
              </div>
              <div className="space-y-1">
                <Label>Medicaid value match</Label>
                <input
                  type="text"
                  className="border rounded h-9 px-2 bg-background w-full"
                  placeholder="e.g. medicaid, OH medicaid, Y"
                  aria-label="Medicaid value match"
                  value={mapping.medicaidValue || ""}
                  onChange={(e) => setMapping((p) => ({ ...p, medicaidValue: e.target.value }))}
                />
              </div>
              <div className="self-end justify-self-end md:col-span-5 lg:col-span-1">
                <Button onClick={runAudit}>Run Audit</Button>
              </div>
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

        {issues.length > 0 && (
          <Card className="p-4 space-y-3">
            <div className="font-medium">Issues</div>
            {Object.keys(issueSummary).length > 0 && (
              <div className="grid sm:grid-cols-2 lg:grid-cols-4 gap-2 text-xs">
                {Object.entries(issueSummary).map(([k, v]) => (
                  <div key={k} className="p-2 border rounded flex items-center justify-between">
                    <span className="truncate">{k}</span>
                    <span className="font-medium">{v}</span>
                  </div>
                ))}
              </div>
            )}
            <DataTable rows={issues} />
            <ExportMenu rows={issues} filename={`audit-issues-${Date.now()}`} />
          </Card>
        )}
      </section>
    </main>
  );
};

export default AuditEngine;
