import { SEO } from "@/components/SEO";
import { DataTable } from "@/components/common/DataTable";
import { MultiFileUploader } from "@/components/common/MultiFileUploader";
import { ExportMenu } from "@/components/common/ExportMenu";
import { Button } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import { Label } from "@/components/ui/label";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { Checkbox } from "@/components/ui/checkbox";
import { ArrowLeft } from "lucide-react";
import { Link } from "react-router-dom";
import { useCallback, useEffect, useMemo, useState } from "react";
import { ParsedFile } from "@/services/parsers/FileParsers";
import {
  SourceDoc,
  normalizeHeader,
  buildHeaderMapForSource,
  applyHeaderMap,
  coerceTextToTable,
  buildComparison,
  buildFinalResolved,
} from "@/services/reconcile/Reconciler";

const CostReportMapper = () => {
  type UploadedItem = { id: string; name: string; parsed: ParsedFile; uploadedAt: number };

  const [costFiles, setCostFiles] = useState<UploadedItem[]>([]);
  const [opaisFiles, setOpaisFiles] = useState<UploadedItem[]>([]);
  const [costMainId, setCostMainId] = useState<string | null>(null);
  // Multi-key selection and per-source mappings
  const [costKeyParts, setCostKeyParts] = useState<string[]>([]);
  const [opaisKeyParts, setOpaisKeyParts] = useState<string[]>([]);
  const [costKeyMap, setCostKeyMap] = useState<Record<string, Record<string, string>>>({});
  const [opaisKeyMap, setOpaisKeyMap] = useState<Record<string, Record<string, string>>>({});

  // no-op

  const acceptTypes = ".csv,.xlsx,.xls,.pdf,.doc,.docx,.txt";

  const onParsedCost = (files: { file: File; parsed: ParsedFile }[]) => {
    const items: UploadedItem[] = files.map(({ file, parsed }) => ({ id: crypto.randomUUID(), name: file.name, parsed, uploadedAt: Date.now() }));
    const next = [...costFiles, ...items];
    setCostFiles(next);
    if (!costMainId && next[0]) setCostMainId(next[0].id);
  };
  const onParsedOpais = (files: { file: File; parsed: ParsedFile }[]) => {
    const items: UploadedItem[] = files.map(({ file, parsed }) => ({ id: crypto.randomUUID(), name: file.name, parsed, uploadedAt: Date.now() }));
    setOpaisFiles((prev: UploadedItem[]) => [...prev, ...items]);
  };

  // Convert uploads to SourceDoc arrays with normalized headers and rows
  const toSources = useCallback((uploaded: UploadedItem[]): SourceDoc[] => {
    const out: SourceDoc[] = [];
    uploaded.forEach((u) => {
      if (u.parsed.kind === "table") {
        const headers = Object.keys(u.parsed.rows[0] ?? {}).map((h) => normalizeHeader(h));
        const rows = u.parsed.rows.map((r) => {
          const o: Record<string, unknown> = {};
          Object.entries(r).forEach(([k, v]) => (o[normalizeHeader(k)] = String(v ?? "").trim()));
          return o;
        });
        out.push({ id: u.id, name: u.name, uploadedAt: u.uploadedAt, headers, rows });
      } else {
        const tbl = coerceTextToTable(u.name, u.parsed.text);
        const headers = tbl.headers.map((h) => normalizeHeader(h));
        const rows = tbl.rows.map((r) => {
          const o: Record<string, unknown> = {};
          Object.entries(r).forEach(([k, v]) => (o[normalizeHeader(k)] = String(v ?? "").trim()));
          return o;
        });
        out.push({ id: u.id, name: u.name, uploadedAt: u.uploadedAt, headers, rows });
      }
    });
    return out;
  }, []);

  const costSources = useMemo(() => toSources(costFiles), [costFiles, toSources]);
  const opaisSources = useMemo(() => toSources(opaisFiles as UploadedItem[]), [opaisFiles, toSources]);

  const costMainIndex = useMemo(() => costSources.findIndex((s) => s.id === costMainId), [costSources, costMainId]);

  const alignedCostSources: SourceDoc[] = useMemo(() => {
    if (costSources.length === 0) return [];
    const preferred = costMainIndex >= 0 ? costSources[costMainIndex].headers : costSources[0].headers;
    return costSources.map((s) => {
      const headerMap = buildHeaderMapForSource(s.headers, preferred);
      const rows = applyHeaderMap(s.rows, headerMap);
      const headers = Array.from(new Set(rows.flatMap((r) => Object.keys(r))));
      return { ...s, rows, headers };
    });
  }, [costSources, costMainIndex]);

  const alignedOpaisSources: SourceDoc[] = useMemo(() => {
    if (opaisSources.length === 0) return [];
    const preferred = opaisSources[0].headers;
    return opaisSources.map((s) => {
      const headerMap = buildHeaderMapForSource(s.headers, preferred);
      const rows = applyHeaderMap(s.rows, headerMap);
      const headers = Array.from(new Set(rows.flatMap((r) => Object.keys(r))));
      return { ...s, rows, headers };
    });
  }, [opaisSources]);

  // Auto-select sensible default keys
  const costHeadersUnion = useMemo(() => Array.from(new Set(alignedCostSources.flatMap((s) => s.headers))), [alignedCostSources]);
  const opaisHeadersUnion = useMemo(() => Array.from(new Set(alignedOpaisSources.flatMap((s) => s.headers))), [alignedOpaisSources]);

  useEffect(() => {
    if (costKeyParts.length === 0 && costHeadersUnion.length > 0) {
      const preferred = ["department_id", "site", "cost_center"];
      const picks = preferred.filter((p) => costHeadersUnion.includes(p));
      setCostKeyParts(picks.length ? picks.slice(0, 1) : [costHeadersUnion[0]]);
    }
    if (opaisKeyParts.length === 0 && opaisHeadersUnion.length > 0) {
      const preferredO = ["department_id", "site", "npi"];
      const picksO = preferredO.filter((p) => opaisHeadersUnion.includes(p));
      setOpaisKeyParts(picksO.length ? picksO.slice(0, 1) : [opaisHeadersUnion[0]]);
    }
  }, [costHeadersUnion, opaisHeadersUnion, costKeyParts.length, opaisKeyParts.length]);

  // derive join_key for each source using mappings or defaults
  const deriveJoinKey = (row: Record<string, unknown>, parts: string[], mapping: Record<string, string>) => {
    const norm = (v: unknown) => String(v ?? "").trim().toLowerCase();
    return parts.map((p) => norm(row[mapping[p] ?? p])).join("::");
  };

  // Resolve across cost sources
  const costSourcesWithJoin = useMemo(() => {
    if (alignedCostSources.length === 0 || costKeyParts.length === 0) return [] as SourceDoc[];
    return alignedCostSources.map((s) => {
      const map = costKeyMap[s.id] || {};
      const rows = s.rows.map((r) => ({ ...r, join_key: deriveJoinKey(r, costKeyParts, map) }));
      const headers = Array.from(new Set([...(s.headers || []), "join_key"]));
      return { ...s, rows, headers };
    });
  }, [alignedCostSources, costKeyParts, costKeyMap]);

  const costComparison = useMemo(() => {
    if (costSourcesWithJoin.length === 0) return null;
    return buildComparison(costSourcesWithJoin, "join_key");
  }, [costSourcesWithJoin]);

  const costResolved = useMemo(() => {
    if (!costComparison || costMainIndex < 0) return [];
    return buildFinalResolved(costComparison, costSourcesWithJoin, "join_key", costMainIndex, "prefer-non-empty");
  }, [costComparison, costSourcesWithJoin, costMainIndex]);

  // If multiple OPAIS uploads, resolve them similarly on opaisKey (use first as main)
  const opaisSourcesWithJoin = useMemo(() => {
    if (alignedOpaisSources.length === 0 || opaisKeyParts.length === 0) return [] as SourceDoc[];
    return alignedOpaisSources.map((s) => {
      const map = opaisKeyMap[s.id] || {};
      const rows = s.rows.map((r) => ({ ...r, join_key: deriveJoinKey(r, opaisKeyParts, map) }));
      const headers = Array.from(new Set([...(s.headers || []), "join_key"]));
      return { ...s, rows, headers };
    });
  }, [alignedOpaisSources, opaisKeyParts, opaisKeyMap]);

  const opaisComparison = useMemo(() => {
    if (opaisSourcesWithJoin.length === 0) return null;
    return buildComparison(opaisSourcesWithJoin, "join_key");
  }, [opaisSourcesWithJoin]);

  const opaisResolved = useMemo(() => {
    if (!opaisComparison) return [];
    const mainIdx = 0;
    return buildFinalResolved(opaisComparison, opaisSourcesWithJoin, "join_key", mainIdx, "prefer-non-empty");
  }, [opaisComparison, opaisSourcesWithJoin]);

  // Join OPAIS into cost-resolved rows using costKey/opaisKey
  const joinedRows = useMemo(() => {
    const idx = new Map<string, Record<string, unknown>>();
    const norm = (v: unknown) => String(v ?? "").trim().toLowerCase();
    const joinable = opaisResolved.length > 0;
    if (joinable) opaisResolved.forEach((r) => idx.set(norm(r["join_key"]), r));
    return costResolved.map((r) => {
      const base = { ...r } as Record<string, unknown>;
      if (joinable) {
        const match = idx.get(norm(r["join_key"]));
        if (match) {
          Object.entries(match).forEach(([k, v]) => {
            if (k === "join_key") return;
            const target = base[k] !== undefined ? `opais_${k}` : k;
            base[target] = v;
          });
          base["opais_match"] = true;
        } else {
          base["opais_match"] = false;
        }
      }
      return base;
    });
  }, [costResolved, opaisResolved]);

  return (
    <main className="container py-8 space-y-6">
      <SEO title="Medicare Cost Report Mapper | Mount Carmel 340B Platform" description="Extract and map MCR lines and departments." />
      
      <div className="flex items-center gap-4">
        <Link to="/">
          <Button variant="outline" size="sm">
            <ArrowLeft className="w-4 h-4 mr-2" />
            Return to Main Page
          </Button>
        </Link>
      </div>

      <h1 className="text-3xl font-heading">Medicare Cost Report Mapper</h1>

      <section className="grid lg:grid-cols-2 gap-4">
        <Card className="p-4 space-y-3">
          <h3 className="font-medium">Cost Report Documents</h3>
          <MultiFileUploader
            accept={acceptTypes}
            maxFiles={10}
            onParsedMany={onParsedCost}
            label="Upload multiple cost report files (CSV/XLSX/PDF/DOCX/TXT)"
          />
          {costFiles.length > 0 && (
            <div className="space-y-2">
              <div className="flex flex-wrap gap-2">
                {costFiles.map((f) => (
                  <button
                    key={f.id}
                    className={`px-2 py-1 rounded-md border text-xs ${f.id === costMainId ? "bg-accent/20 border-accent" : "bg-background"}`}
                    onClick={() => setCostMainId(f.id)}
                    title="Select as main cost file"
                  >
                    {f.name}
                  </button>
                ))}
              </div>
              <div className="space-y-2">
                <Label>Cost key columns (select one or more)</Label>
                <div className="flex flex-wrap gap-3">
                  {Array.from(new Set(costHeadersUnion)).map((h) => (
                    <label key={h} className="flex items-center gap-2 text-sm">
                      <Checkbox
                        checked={costKeyParts.includes(h)}
                        onCheckedChange={(ck) => {
                          setCostKeyParts((prev) => (ck ? [...new Set([...prev, h])] : prev.filter((x) => x !== h)));
                        }}
                      />
                      <span>{h}</span>
                    </label>
                  ))}
                </div>
                {costFiles.length > 0 && costKeyParts.length > 0 && (
                  <div className="mt-2 space-y-2">
                    <Label>Per-document key mapping</Label>
                    {costFiles.map((f) => {
                      const source = alignedCostSources.find((s) => s.id === f.id);
                      const headers = source?.headers ?? costHeadersUnion;
                      return (
                        <div key={f.id} className="border rounded p-2 text-xs">
                          <div className="font-medium mb-1">{f.name}</div>
                          <div className="grid sm:grid-cols-2 lg:grid-cols-3 gap-2">
                            {costKeyParts.map((part) => (
                              <div key={part} className="space-y-1">
                                <div className="text-muted-foreground">{part}</div>
                                <Select
                                  value={costKeyMap[f.id]?.[part] ?? part}
                                  onValueChange={(v) =>
                                    setCostKeyMap((prev) => ({
                                      ...prev,
                                      [f.id]: { ...(prev[f.id] || {}), [part]: v },
                                    }))
                                  }
                                >
                                  <SelectTrigger className="h-8">
                                    <SelectValue />
                                  </SelectTrigger>
                                  <SelectContent>
                                    {headers.filter(h => h).map((h) => (
                                      <SelectItem key={h} value={h}>{h}</SelectItem>
                                    ))}
                                  </SelectContent>
                                </Select>
                              </div>
                            ))}
                          </div>
                        </div>
                      );
                    })}
                  </div>
                )}
              </div>
            </div>
          )}
        </Card>

        <Card className="p-4 space-y-3">
          <h3 className="font-medium">OPAIS Data (optional)</h3>
          <MultiFileUploader
            accept={acceptTypes}
            maxFiles={5}
            onParsedMany={onParsedOpais}
            label="Upload OPAIS dataset(s) to enrich the cost mapping"
          />
          {opaisFiles && (opaisFiles as UploadedItem[]).length > 0 && (
            <div className="space-y-2">
              <Label>OPAIS key columns (select one or more)</Label>
              <div className="flex flex-wrap gap-3">
                {Array.from(new Set(opaisHeadersUnion)).map((h) => (
                  <label key={h} className="flex items-center gap-2 text-sm">
                    <Checkbox
                      checked={opaisKeyParts.includes(h)}
                      onCheckedChange={(ck) => {
                        setOpaisKeyParts((prev) => (ck ? [...new Set([...prev, h])] : prev.filter((x) => x !== h)));
                      }}
                    />
                    <span>{h}</span>
                  </label>
                ))}
              </div>
              {(opaisFiles as UploadedItem[]).length > 0 && opaisKeyParts.length > 0 && (
                <div className="mt-2 space-y-2">
                  <Label>Per-document key mapping</Label>
                  {(opaisFiles as UploadedItem[]).map((f) => {
                    const source = alignedOpaisSources.find((s) => s.id === f.id);
                    const headers = source?.headers ?? opaisHeadersUnion;
                    return (
                      <div key={f.id} className="border rounded p-2 text-xs">
                        <div className="font-medium mb-1">{f.name}</div>
                        <div className="grid sm:grid-cols-2 lg:grid-cols-3 gap-2">
                          {opaisKeyParts.map((part) => (
                            <div key={part} className="space-y-1">
                              <div className="text-muted-foreground">{part}</div>
                              <Select
                                value={opaisKeyMap[f.id]?.[part] ?? part}
                                onValueChange={(v) =>
                                  setOpaisKeyMap((prev) => ({
                                    ...prev,
                                    [f.id]: { ...(prev[f.id] || {}), [part]: v },
                                  }))
                                }
                              >
                                <SelectTrigger className="h-8">
                                  <SelectValue />
                                </SelectTrigger>
                                <SelectContent>
                                  {headers.map((h) => (
                                    <SelectItem key={h} value={h}>{h}</SelectItem>
                                  ))}
                                </SelectContent>
                              </Select>
                            </div>
                          ))}
                        </div>
                      </div>
                    );
                  })}
                </div>
              )}
            </div>
          )}
        </Card>
      </section>

      <section className="space-y-3">
        <div className="flex items-center justify-between">
          <h3 className="font-medium">Mapped Preview</h3>
          <div className="flex gap-2">
            <ExportMenu rows={joinedRows} filename={`cost-report-mapped-${Date.now()}`} />
          </div>
        </div>
        <DataTable rows={joinedRows} />
      </section>
    </main>
  );
};

export default CostReportMapper;
