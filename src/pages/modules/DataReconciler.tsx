import { useEffect, useMemo, useRef, useState } from "react";
import { useLocation, useNavigate } from "react-router-dom";
import { SEO } from "@/components/SEO";
import { Button } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import { Label } from "@/components/ui/label";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { Switch } from "@/components/ui/switch";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";
import { DropdownMenu, DropdownMenuContent, DropdownMenuItem, DropdownMenuTrigger } from "@/components/ui/dropdown-menu";
import { Badge } from "@/components/ui/badge";
import { ArrowLeft, Save, Download, Filter, X } from "lucide-react";
import { Link } from "react-router-dom";
import { useToast } from "@/hooks/use-toast";
import { Checkbox } from "@/components/ui/checkbox";
import { MultiFileUploader } from "@/components/common/MultiFileUploader";
import { ParsedFile } from "@/services/parsers/FileParsers";
import { LocalStore } from "@/services/storage/LocalStore";
import {
  SourceDoc,
  coerceTextToTable,
  buildHeaderMapForSource,
  applyHeaderMap,
  buildComparison,
  buildFinalResolved,
  normalizeHeader,
  ResolutionStrategy,
} from "@/services/reconcile/Reconciler";
import { ExportMenu } from "@/components/common/ExportMenu";
import { Progress } from "@/components/ui/progress";

interface UploadedItem {
  id: string;
  name: string;
  parsed: ParsedFile;
  uploadedAt: number;
}

type FilterMode = "all" | "conflicts" | "missing";

type Snapshot = {
  id: string;
  createdAt: number;
  uploaded: { id: string; name: string; uploadedAt: number }[];
  mainId: string | null;
  keyField: string | null;
  strategy: ResolutionStrategy;
  overrides: Record<string, Record<string, unknown>>;
  resolvedRows: Record<string, unknown>[];
};

const DataReconciler = () => {
  const { toast } = useToast();
  const navigate = useNavigate();
  const location = useLocation();
  const [uploaded, setUploaded] = useState<UploadedItem[]>([]);
  const [mainId, setMainId] = useState<string | null>(null);
  const [keyField, setKeyField] = useState<string | null>(null);
  const [ocrEnabled, setOcrEnabled] = useState(false); // placeholder toggle
  const [filter, setFilter] = useState<FilterMode>("all");
  const [strategy, setStrategy] = useState<ResolutionStrategy>("keep-main");
  const [overrides, setOverrides] = useState<Record<string, Record<string, unknown>>>({});
  const [includeProvenance, setIncludeProvenance] = useState(false);
  const [selectedColumns, setSelectedColumns] = useState<string[]>([]);
  const [columnsOpen, setColumnsOpen] = useState(false);
  const [isProcessing, setIsProcessing] = useState(false);
  const [hasRun, setHasRun] = useState(false);
  const [progressPct, setProgressPct] = useState(0);
  const [step, setStep] = useState<"idle" | "align" | "compare" | "resolve" | "done">("idle");
  const [stats, setStats] = useState<{ sources: number; keys: number; conflicts: number; missing: number; resolved: number }>({
    sources: 0,
    keys: 0,
    conflicts: 0,
    missing: 0,
    resolved: 0,
  });

  const sources: SourceDoc[] = useMemo(() => {
    const processed: SourceDoc[] = [];
    uploaded.forEach((u) => {
      if (u.parsed.kind === "table") {
        const headers = Object.keys(u.parsed.rows[0] ?? {}).map((h) => h);
        processed.push({
          id: u.id,
          name: u.name,
          uploadedAt: u.uploadedAt,
          headers: headers.map((h) => normalizeHeader(h)),
          rows: u.parsed.rows.map((r) => {
            const out: Record<string, unknown> = {};
            Object.entries(r).forEach(([k, v]) => (out[normalizeHeader(k)] = String(v ?? "").trim()));
            return out;
          }),
        });
      } else {
        const tbl = coerceTextToTable(u.name, u.parsed.text);
        processed.push({
          id: u.id,
          name: u.name,
          uploadedAt: u.uploadedAt,
          headers: tbl.headers.map((h) => normalizeHeader(h)),
          rows: tbl.rows.map((r) => {
            const out: Record<string, unknown> = {};
            Object.entries(r).forEach(([k, v]) => (out[normalizeHeader(k)] = String(v ?? "").trim()));
            return out;
          }),
        });
      }
    });
    return processed;
  }, [uploaded]);

  const mainIndex = useMemo(() => sources.findIndex((s) => s.id === mainId), [sources, mainId]);

  const alignedSources: SourceDoc[] = useMemo(() => {
    if (sources.length === 0) return [];
    const preferred = mainIndex >= 0 ? sources[mainIndex].headers : sources[0].headers;
    return sources.map((s) => {
      const headerMap = buildHeaderMapForSource(s.headers, preferred);
      const rows = applyHeaderMap(s.rows, headerMap);
      const headers = Array.from(new Set(rows.flatMap((r) => Object.keys(r))));
      return { ...s, rows, headers };
    });
  }, [sources, mainIndex]);

  const comparison = useMemo(() => {
    if (alignedSources.length < 1 || !keyField) return null;
    return buildComparison(alignedSources, keyField);
  }, [alignedSources, keyField]);

  const displayRows = useMemo(() => {
    if (!comparison) return [];
    const rows = comparison.rows.filter((r) => {
      if (filter === "conflicts") return r.hasConflict;
      if (filter === "missing") return r.hasMissing;
      return true;
    });
    return rows;
  }, [comparison, filter]);

  const resolvedRows = useMemo(() => {
    if (!comparison || !keyField || mainIndex < 0) return [];
    return buildFinalResolved(comparison, alignedSources, keyField, mainIndex, strategy, overrides);
  }, [comparison, keyField, mainIndex, alignedSources, strategy, overrides]);

  // Available columns and provenance-enriched rows
  const availableColumns = useMemo(() => {
    const base = Array.from(new Set(resolvedRows.flatMap((r) => Object.keys(r))));
    if (includeProvenance && comparison) {
      const prov = Array.from(new Set(comparison.rows.flatMap((r) => r.cells.map((c) => `${c.field}_source`))));
      return Array.from(new Set([...base, ...prov]));
    }
    return base;
  }, [resolvedRows, includeProvenance, comparison]);

  useEffect(() => {
    if (availableColumns.length && selectedColumns.length === 0) {
      setSelectedColumns(availableColumns);
    }
  }, [availableColumns, selectedColumns.length]);

  const provenanceEnrichedRows = useMemo(() => {
    if (!comparison || !includeProvenance) return resolvedRows;
    const enriched: Record<string, unknown>[] = [];
    const strip = (v: unknown) => (v === null || v === undefined ? "" : String(v).trim());
    for (let i = 0; i < comparison.rows.length; i++) {
      const compRow = comparison.rows[i];
      const base = { ...(resolvedRows[i] ?? {}) } as Record<string, unknown>;
      for (const cell of compRow.cells) {
        const resolvedVal = base[cell.field];
        let srcIndex = -1;
        const manualOv = overrides[compRow.key]?.[cell.field];
        if (strategy === "manual" && manualOv !== undefined) {
          srcIndex = cell.values.findIndex((v) => strip(v) === strip(manualOv));
        }
        if (srcIndex === -1) srcIndex = cell.values.findIndex((v) => strip(v) === strip(resolvedVal));
        if (srcIndex === -1) {
          if (strategy === "keep-main") srcIndex = Math.max(0, mainIndex);
          else {
            const idx = cell.values.findIndex((v) => strip(v).length > 0);
            srcIndex = idx !== -1 ? idx : Math.max(0, mainIndex);
          }
        }
        const srcName = strip(resolvedVal).length === 0 ? "missing" : (alignedSources[srcIndex]?.name ?? `Source ${srcIndex + 1}`);
        base[`${cell.field}_source`] = srcName;
      }
      enriched.push(base);
    }
    return enriched;
  }, [comparison, includeProvenance, resolvedRows, overrides, strategy, mainIndex, alignedSources]);

  const finalExportRows = useMemo(() => {
    const rows = provenanceEnrichedRows;
    if (!selectedColumns.length) return rows;
    return rows.map((r) => {
      const out: Record<string, unknown> = {};
      selectedColumns.forEach((c) => (out[c] = r[c]));
      return out;
    });
  }, [provenanceEnrichedRows, selectedColumns]);

  const onParsedMany = (files: { file: File; parsed: ParsedFile }[]) => {
    const items: UploadedItem[] = files.map(({ file, parsed }) => ({
      id: crypto.randomUUID(),
      name: file.name,
      parsed,
      uploadedAt: Date.now(),
    }));
    const next = [...uploaded, ...items].slice(0, 5);
    setUploaded(next);
    if (!mainId && next[0]) setMainId(next[0].id);
  };

  // Optional seed from navigation state (e.g., from DocumentManager)
  useEffect(() => {
    const state = (location.state || {}) as {
      seedRows?: Record<string, unknown>[];
      seedName?: string;
      seedMany?: { name: string; rows: Record<string, unknown>[] }[];
    };
    if (state.seedMany && state.seedMany.length) {
      const items: UploadedItem[] = state.seedMany.map((s) => ({
        id: crypto.randomUUID(),
        name: s.name,
        parsed: { kind: "table", rows: s.rows } as ParsedFile,
        uploadedAt: Date.now(),
      }));
      setUploaded(items);
      setMainId(items[0]?.id ?? null);
      return;
    }
    if (state.seedRows && state.seedRows.length) {
      const item: UploadedItem = {
        id: crypto.randomUUID(),
        name: state.seedName || "Seeded Table",
        parsed: { kind: "table", rows: state.seedRows } as ParsedFile,
        uploadedAt: Date.now(),
      };
      setUploaded([item]);
      setMainId(item.id);
    }
  }, [location.state]);

  const removeSource = (id: string) => {
    setUploaded((prev) => {
      const next = prev.filter((u) => u.id !== id);
      if (mainId === id) {
        setMainId(next[0]?.id ?? null);
      }
      return next;
    });
  };

  const mainHeaders = useMemo(() => {
    if (mainIndex < 0) return [];
    return alignedSources[mainIndex]?.headers ?? [];
  }, [alignedSources, mainIndex]);

  const saveSnapshot = async () => {
    if (!comparison || !keyField) {
      toast({ title: "Nothing to save", variant: "destructive" });
      return;
    }
    const payload: Snapshot = {
      id: crypto.randomUUID(),
      createdAt: Date.now(),
      uploaded: uploaded.map((u) => ({ id: u.id, name: u.name, uploadedAt: u.uploadedAt })),
      mainId,
      keyField,
      strategy,
      overrides,
      // Store only resolved for quick reload of final
      resolvedRows,
    };
    await LocalStore.set<Snapshot>("reconciler", payload.id, payload);
    toast({ title: "Snapshot saved", description: new Date(payload.createdAt).toLocaleString() });
  };

  const [saved, setSaved] = useState<{ key: string; value: Snapshot }[]>([]);
  const loadSaved = async () => {
    const items = await LocalStore.list<Snapshot>("reconciler");
    setSaved(items.sort((a, b) => b.value.createdAt - a.value.createdAt));
  };

  const applySaved = async (key: string) => {
    const data = await LocalStore.get<Snapshot>("reconciler", key);
    if (!data) return;
    setMainId(data.mainId);
    setKeyField(data.keyField);
    setStrategy(data.strategy);
    setOverrides(data.overrides || {});
    toast({ title: "Snapshot loaded" });
  };

  const acceptTypes = ".csv,.xlsx,.xls,.pdf,.doc,.docx,.txt";

  const wait = (ms: number) => new Promise((res) => setTimeout(res, ms));
  const startProcessing = async () => {
    if (uploaded.length === 0) {
      toast({ title: "Upload at least one file", variant: "destructive" });
      return;
    }
    if (!keyField) {
      toast({ title: "Choose a key column", variant: "destructive" });
      return;
    }
    setIsProcessing(true);
    setHasRun(false);
    setProgressPct(0);
    setStep("align");
    setStats({ sources: 0, keys: 0, conflicts: 0, missing: 0, resolved: 0 });
    setProgressPct(20);
    await wait(200);
    setProgressPct(40);
    setStep("compare");
    await wait(250);
    setProgressPct(70);
    setStep("resolve");
    await wait(250);
    setProgressPct(100);
    setStep("done");
    // compute stats from current memos
    const keys = comparison?.rows.length ?? 0;
    const conflicts = comparison ? comparison.rows.filter((r) => r.hasConflict).length : 0;
    const missing = comparison ? comparison.rows.filter((r) => r.hasMissing).length : 0;
    setStats({
      sources: alignedSources.length,
      keys,
      conflicts,
      missing,
      resolved: resolvedRows.length,
    });
    setHasRun(true);
    setIsProcessing(false);
    toast({ title: "Reconciliation complete", description: `${alignedSources.length} sources, ${keys} keys` });

    // Build preview rows from current toggles/selection
    const rowsForPreview = finalExportRows;
    // navigate to preview with data
    navigate('/modules/reconciler/preview', { state: { rows: rowsForPreview, keyField } });
  };

  // Overrides import/export helpers
  const fileInputRef = useRef<HTMLInputElement | null>(null);
  const exportOverrides = () => {
    const blob = new Blob([JSON.stringify(overrides, null, 2)], { type: 'application/json' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `overrides-${Date.now()}.json`;
    a.click();
    URL.revokeObjectURL(url);
  };
  const importOverrides = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    const reader = new FileReader();
    reader.onload = () => {
      try {
        const data = JSON.parse(String(reader.result || '{}')) as Record<string, Record<string, unknown>>;
        if (data && typeof data === 'object') {
          setOverrides(data);
          toast({ title: 'Overrides imported', description: Object.keys(data).length + ' keys' });
        } else {
          throw new Error('Invalid format');
        }
      } catch {
        toast({ title: 'Failed to import overrides', variant: 'destructive' });
      } finally {
        if (fileInputRef.current) {
          fileInputRef.current.value = '';
        }
      }
    };
    reader.readAsText(file);
  };

  return (
    <main className="container py-8 space-y-6">
      <SEO
        title="Data Reconciler | Mount Carmel 340B Platform"
        description="Upload up to 5 sources, compare by key, resolve conflicts, and export."
      />

      <div className="flex items-center gap-4">
        <Link to="/">
          <Button variant="outline" size="sm">
            <ArrowLeft className="w-4 h-4 mr-2" />
            Return to Main Page
          </Button>
        </Link>
      </div>

      <h1 className="text-3xl font-heading">Data Reconciler</h1>

      <section className="grid lg:grid-cols-3 gap-4">
        <Card className="p-4 lg:col-span-2">
          <MultiFileUploader accept={acceptTypes} onParsedMany={onParsedMany} />
          {uploaded.length > 0 && (
            <div className="mt-4 space-y-3">
              <div className="flex flex-wrap items-center gap-2">
                {uploaded.map((u) => (
                  <div key={u.id} className="flex items-center gap-1">
                    <button
                      className={`px-3 py-1 rounded-md border text-sm transition ${
                        u.id === mainId ? "bg-accent/20 border-accent" : "bg-background"
                      }`}
                      onClick={() => setMainId(u.id)}
                      title="Select as Main Document"
                    >
                      {u.name}
                      {u.id === mainId && <Badge className="ml-2">Main</Badge>}
                    </button>
                    <Button size="icon" variant="destructive" className="h-7 w-7" title="Remove source" onClick={() => removeSource(u.id)}>
                      <X className="h-4 w-4" />
                    </Button>
                  </div>
                ))}
              </div>

              <div className="grid sm:grid-cols-2 gap-4 items-end">
                <div className="space-y-2">
                  <Label>Select Key Column</Label>
                  <Select value={keyField ?? undefined} onValueChange={(v) => setKeyField(v)}>
                    <SelectTrigger>
                      <SelectValue placeholder="Choose key from Main Document" />
                    </SelectTrigger>
                    <SelectContent>
                      {mainHeaders.filter(h => h).map((h) => (
                        <SelectItem key={h} value={h}>
                          {h}
                        </SelectItem>
                      ))}
                    </SelectContent>
                  </Select>
                </div>
                <div className="flex flex-col gap-2">
                  <div className="flex items-center gap-3">
                    <Switch checked={ocrEnabled} onCheckedChange={setOcrEnabled} disabled />
                    <Label className="text-muted-foreground">Enable OCR for scanned PDFs (coming soon)</Label>
                  </div>
                  <div className="flex items-center gap-2">
                    <Button onClick={startProcessing} disabled={isProcessing || !keyField || !mainId}>
                      {isProcessing ? "Processing..." : hasRun ? "Re-run Reconciliation" : "Start Reconciliation"}
                    </Button>
                    {isProcessing && (
                      <div className="min-w-[200px]">
                        <Progress value={progressPct} />
                        <div className="text-xs text-muted-foreground mt-1 capitalize">{step}</div>
                      </div>
                    )}
                  </div>
                </div>
              </div>
              {hasRun && !isProcessing && (
                <div className="grid grid-cols-2 md:grid-cols-5 gap-2 text-xs">
                  <div className="p-2 border rounded">Sources: <span className="font-medium">{stats.sources}</span></div>
                  <div className="p-2 border rounded">Keys: <span className="font-medium">{stats.keys}</span></div>
                  <div className="p-2 border rounded">Conflicts: <span className="font-medium text-destructive">{stats.conflicts}</span></div>
                  <div className="p-2 border rounded">Missing: <span className="font-medium text-muted-foreground">{stats.missing}</span></div>
                  <div className="p-2 border rounded">Resolved rows: <span className="font-medium">{stats.resolved}</span></div>
                </div>
              )}
            </div>
          )}
        </Card>

        <Card className="p-4 space-y-3">
          <div className="flex items-center justify-between">
            <h3 className="font-medium">Sessions</h3>
            <Button size="sm" variant="outline" onClick={loadSaved}>
              <Filter className="w-4 h-4 mr-2" />
              Load
            </Button>
          </div>
          <div className="max-h-64 overflow-auto space-y-2">
            {saved.length === 0 && <p className="text-sm text-muted-foreground">No snapshots yet.</p>}
            {saved.map(({ key, value }) => (
              <div key={key} className="flex items-center justify-between gap-2 text-sm border rounded-md p-2">
                <div>
                  <div className="font-medium">{new Date(value.createdAt).toLocaleString()}</div>
                  <div className="text-muted-foreground">
                    Main: {value.uploaded?.find((u) => u.id === value.mainId)?.name ?? "-"}
                  </div>
                </div>
                <Button size="sm" variant="secondary" onClick={() => applySaved(key)}>
                  Open
                </Button>
              </div>
            ))}
          </div>
          <Button onClick={saveSnapshot} className="w-full">
            <Save className="w-4 h-4 mr-2" />
            Save Snapshot
          </Button>
        </Card>
      </section>

  {hasRun && comparison && keyField && (
        <section className="space-y-3">
          <div className="flex flex-wrap items-center gap-2 justify-between">
            <div className="flex items-center gap-2">
              <Button variant={filter === "all" ? "default" : "outline"} size="sm" onClick={() => setFilter("all")}>
                All
              </Button>
              <Button
                variant={filter === "conflicts" ? "default" : "outline"}
                size="sm"
                onClick={() => setFilter("conflicts")}
              >
                Conflicts
              </Button>
              <Button
                variant={filter === "missing" ? "default" : "outline"}
                size="sm"
                onClick={() => setFilter("missing")}
              >
                Missing
              </Button>
            </div>
            <div className="flex items-center gap-2">
              <Label>Resolution</Label>
              <Select value={strategy} onValueChange={(v: ResolutionStrategy) => setStrategy(v)}>
                <SelectTrigger className="w-[220px]">
                  <SelectValue />
                </SelectTrigger>
                <SelectContent>
                  <SelectItem value="keep-main">Keep main document</SelectItem>
                  <SelectItem value="prefer-non-empty">Prefer non-empty</SelectItem>
                  <SelectItem value="manual">Manual per field</SelectItem>
                </SelectContent>
              </Select>
            </div>
          </div>

          <Card className="p-0">
            <div className="flex flex-wrap items-center justify-between gap-3 p-3 border-b">
              <div className="flex items-center gap-3">
                <Checkbox id="prov" checked={includeProvenance} onCheckedChange={(v) => setIncludeProvenance(Boolean(v))} />
                <Label htmlFor="prov">Include provenance columns</Label>
                <Button size="sm" variant={columnsOpen ? 'default' : 'outline'} onClick={() => setColumnsOpen((s) => !s)}>
                  Columns
                </Button>
              </div>
              <div className="flex items-center gap-2">
                <input
                  ref={fileInputRef}
                  type="file"
                  accept="application/json"
                  onChange={importOverrides}
                  className="hidden"
                  aria-label="Import overrides file"
                />
                <Button size="sm" variant="outline" onClick={() => fileInputRef.current?.click()}>
                  Import Overrides
                </Button>
                <Button size="sm" variant="secondary" onClick={exportOverrides}>
                  Export Overrides
                </Button>
              </div>
            </div>
            {columnsOpen && (
              <div className="p-3 border-b">
                <div className="flex flex-wrap gap-2 text-xs">
                  {availableColumns.map((col) => (
                    <label key={col} className="flex items-center gap-1 border rounded px-2 py-1">
                      <Checkbox
                        checked={selectedColumns.includes(col)}
                        onCheckedChange={(v) => {
                          setSelectedColumns((prev) => (v ? Array.from(new Set([...prev, col])) : prev.filter((c) => c !== col)));
                        }}
                      />
                      <span>{col}</span>
                    </label>
                  ))}
                </div>
              </div>
            )}
            <Table>
              <TableHeader>
                <TableRow>
                  <TableHead className="w-56">Key ({keyField})</TableHead>
                  <TableHead className="w-40">Field</TableHead>
                  {alignedSources.map((s) => (
                    <TableHead key={s.id}>{s.name}</TableHead>
                  ))}
                  <TableHead>Resolved</TableHead>
                </TableRow>
              </TableHeader>
              <TableBody>
                {displayRows.slice(0, 1000).flatMap((r) =>
                  r.cells.map((c, idx) => (
                    <TableRow key={`${r.key}-${c.field}`}>
                      {idx === 0 ? (
                        <TableCell rowSpan={r.cells.length} className="align-top font-medium">
                          {r.key}
                        </TableCell>
                      ) : null}
                      <TableCell className="font-mono text-xs">{c.field}</TableCell>
                      {c.values.map((v, i) => {
                        const mainVal = c.values[mainIndex];
                        const val = v === null ? "" : String(v);
                        const isMissing = v === null || String(v).length === 0;
                        const isConflict = val && String(mainVal ?? "") && String(val) !== String(mainVal);
                        const cls = isMissing
                          ? "bg-muted"
                          : isConflict
                          ? "bg-destructive/10 text-destructive"
                          : "bg-emerald-500/10 text-emerald-700 dark:text-emerald-300";
                        return (
                          <TableCell key={i} className={`text-xs ${cls}`}>
                            {val || "-"}
                          </TableCell>
                        );
                      })}
                      <TableCell className="text-xs">
                        {strategy === "manual" && (
                          <DropdownMenu>
                            <DropdownMenuTrigger asChild>
                              <Button size="sm" variant="outline">
                                Choose
                              </Button>
                            </DropdownMenuTrigger>
                            <DropdownMenuContent align="end">
                              {c.values.map((v, i) => (
                                <DropdownMenuItem
                                  key={i}
                                  onClick={() => {
                                    setOverrides((prev) => ({
                                      ...prev,
                                      [r.key]: { ...(prev[r.key] || {}), [c.field]: v },
                                    }));
                                  }}
                                >
                                  {alignedSources[i]?.name || `Source ${i + 1}`}: {v ? String(v) : "-"}
                                </DropdownMenuItem>
                              ))}
                            </DropdownMenuContent>
                          </DropdownMenu>
                        )}
                        {strategy !== "manual" && <span className="text-muted-foreground">Auto</span>}
                      </TableCell>
                    </TableRow>
                  ))
                )}
              </TableBody>
            </Table>
          </Card>

          <div className="flex flex-wrap gap-2 justify-end">
            <ExportMenu
              rows={comparison.rows.flatMap((r) =>
                r.cells.map((c) => {
                  const row: Record<string, unknown> = { [keyField!]: r.key, field: c.field };
                  alignedSources.forEach((s, i) => {
                    row[`${s.name}:${c.field}`] = c.values[i] ?? "";
                  });
                  return row;
                })
              )}
              filename={`comparison-report-${Date.now()}`}
            />
            <ExportMenu rows={finalExportRows} filename={`final-merged-${Date.now()}`} />
            <Button variant="secondary">
              <Download className="w-4 h-4 mr-2" />
              Export Options
            </Button>
          </div>
        </section>
      )}
    </main>
  );
};

export default DataReconciler;
