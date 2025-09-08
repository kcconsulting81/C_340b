import { SEO } from "@/components/SEO";
import { FileUploader } from "@/components/common/FileUploader";
import { DataTable } from "@/components/common/DataTable";
import { ExportMenu } from "@/components/common/ExportMenu";
import { Button } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import { Label } from "@/components/ui/label";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { ArrowLeft, Eye, Trash2 } from "lucide-react";
import { Link, useNavigate } from "react-router-dom";
import { useEffect, useMemo, useState } from "react";
// OCR temporarily removed
import { LocalStore } from "@/services/storage/LocalStore";
import { ParsedFile } from "@/services/parsers/FileParsers";

type ManagedDoc = {
  name: string;
  kind: string;
  text?: string;
  rows?: Record<string, unknown>[];
  officialType?: string;
  validFrom?: number;
  validTo?: number;
};

const OFFICIAL_TYPES = [
  { value: "providers", label: "Provider List" },
  { value: "sites", label: "Site/Location List" },
  { value: "opais", label: "OPAIS Data" },
  { value: "medicaid", label: "Medicaid Carve In/Out" },
  { value: "ndc_list", label: "Authorized NDC List" },
  { value: "contract_pharmacies", label: "Contract Pharmacies" },
];

export default function DocumentManager() {
  const navigate = useNavigate();

  const [docs, setDocs] = useState<ManagedDoc[]>([]);
  const [uploadOfficialType, setUploadOfficialType] = useState<string | undefined>(undefined);
  const [selectedForAudit, setSelectedForAudit] = useState<{
    providers?: string;
    sites?: string;
    opais?: string;
    medicaid?: string;
    asOf?: string;
  }>({});

  // NEW: preview state (doc name to show)
  const [previewDoc, setPreviewDoc] = useState<string | null>(null);

  const refresh = async () => {
    const list = await LocalStore.list<ManagedDoc>("documents");
    setDocs(list.map((l) => ({ ...(l.value as ManagedDoc), name: l.key })));
  };

  useEffect(() => {
    void refresh();
  }, []);

  const onParsed = async (p: ParsedFile) => {
    const toSave: ParsedFile & { officialType?: string } = { ...p };
    if (uploadOfficialType) toSave.officialType = uploadOfficialType;
    await LocalStore.set("documents", p.name, toSave);
    await refresh();
  };

  const updateDocType = async (name: string, type?: string) => {
    const existing = await LocalStore.get<
      ManagedDoc | (ParsedFile & { officialType?: string; validFrom?: number; validTo?: number })
    >("documents", name);
    if (!existing) return;
    const next = { ...existing, officialType: type };
    await LocalStore.set("documents", name, next);
    await refresh();
  };

  const updateDocValidity = async (name: string, from?: string, to?: string) => {
    const existing = await LocalStore.get<
      ManagedDoc | (ParsedFile & { officialType?: string; validFrom?: number; validTo?: number })
    >("documents", name);
    if (!existing) return;
    const toEpoch = (s?: string) => (s && s.length ? new Date(s + "T00:00:00").getTime() : undefined);
    const next = { ...existing, validFrom: toEpoch(from), validTo: toEpoch(to) };
    await LocalStore.set("documents", name, next);
    await refresh();
  };

  // delete a document (merged)
  const deleteDoc = async (name: string) => {
    if (!confirm(`Delete "${name}" from library?`)) return;
    await LocalStore.remove("documents", name);
    if (previewDoc === name) setPreviewDoc(null);
    await refresh();
  };

  const byType = useMemo(() => {
    const map: Record<string, ManagedDoc[]> = {};
    OFFICIAL_TYPES.forEach((t) => (map[t.value] = []));
    docs.forEach((d) => {
      if (d.officialType && OFFICIAL_TYPES.find((t) => t.value === d.officialType)) {
        map[d.officialType] = map[d.officialType] || [];
        map[d.officialType].push(d);
      }
    });
    return map;
  }, [docs]);

  const createAudit = () => {
    navigate("/modules/audit", { state: { official: selectedForAudit } });
  };

  // helper: get a doc by name
  const getDoc = (name: string | null) => (name ? docs.find((d) => d.name === name) : undefined);

  const activePreview = getDoc(previewDoc || null);

  return (
    <main className="container py-8 space-y-6">
      <SEO
        title="Document Manager | Mount Carmel 340B Platform"
        description="Central repository for PDFs, P&Ps, contracts, with metadata tags and search."
      />

      <div className="flex items-center gap-4">
        <Link to="/">
          <Button variant="outline" size="sm">
            <ArrowLeft className="w-4 h-4 mr-2" />
            Return to Main Page
          </Button>
        </Link>
      </div>

      <h1 className="text-3xl font-heading">Document Manager</h1>

      <Card className="p-4 space-y-3">
        <div className="grid sm:grid-cols-3 gap-3 items-end">
          <div className="space-y-1 sm:col-span-2">
            <Label>Upload documents</Label>
            <FileUploader onParsed={onParsed} label="Select a file to upload" />
          </div>
          <div className="space-y-1">
            <Label>Mark as Official</Label>
            <Select value={uploadOfficialType} onValueChange={(v) => setUploadOfficialType(v)}>
              <SelectTrigger>
                <SelectValue placeholder="Optional type" />
              </SelectTrigger>
              <SelectContent>
                {OFFICIAL_TYPES.map((t) => (
                  <SelectItem key={t.value} value={t.value}>{t.label}</SelectItem>
                ))}
              </SelectContent>
            </Select>
          </div>
        </div>
      </Card>

      <section className="grid md:grid-cols-2 gap-4">
        {docs.map((d) => (
          <article key={d.name} className="p-4 border rounded-md bg-card">
            <h3 className="font-medium">{d.name}</h3>
            <p className="text-xs text-muted-foreground">{d.kind}</p>
            {d.text && <p className="mt-2 text-sm line-clamp-3">{d.text.slice(0, 240)}</p>}
            {d.rows && <p className="mt-2 text-sm">Rows: {d.rows.length}</p>}

            <div className="mt-3 grid sm:grid-cols-2 gap-2 items-end">
              <div className="space-y-1">
                <Label>Official type</Label>
                <Select value={d.officialType} onValueChange={(v) => updateDocType(d.name, v)}>
                  <SelectTrigger className="h-8">
                    <SelectValue placeholder="Not set" />
                  </SelectTrigger>
                  <SelectContent>
                    {OFFICIAL_TYPES.map((t) => (
                      <SelectItem key={t.value} value={t.value}>{t.label}</SelectItem>
                    ))}
                  </SelectContent>
                </Select>
              </div>
              <div className="self-end justify-self-end flex gap-2">
                <Button size="sm" variant="outline" onClick={() => updateDocType(d.name, undefined)}>Clear</Button>
                <Button
                  size="sm"
                  variant="secondary"
                  onClick={() => setPreviewDoc((p) => (p === d.name ? null : d.name))}
                >
                  <Eye className="w-4 h-4 mr-1" />
                  {previewDoc === d.name ? "Hide" : "Preview"}
                </Button>
                <Button size="sm" variant="destructive" onClick={() => void deleteDoc(d.name)}>
                  <Trash2 className="w-4 h-4 mr-1" />
                  Delete
                </Button>
              </div>
            </div>

            <div className="mt-3 grid sm:grid-cols-3 gap-2 items-end text-xs">
              <div className="space-y-1">
                <Label>Valid from</Label>
                <input
                  type="date"
                  className="border rounded h-8 px-2 bg-background"
                  aria-label="Valid from date"
                  defaultValue={d.validFrom ? new Date(d.validFrom).toISOString().slice(0, 10) : ""}
                  onChange={(e) =>
                    updateDocValidity(
                      d.name,
                      e.target.value,
                      d.validTo ? new Date(d.validTo).toISOString().slice(0, 10) : undefined
                    )
                  }
                />
              </div>
              <div className="space-y-1">
                <Label>Valid to</Label>
                <input
                  type="date"
                  className="border rounded h-8 px-2 bg-background"
                  aria-label="Valid to date"
                  defaultValue={d.validTo ? new Date(d.validTo).toISOString().slice(0, 10) : ""}
                  onChange={(e) =>
                    updateDocValidity(
                      d.name,
                      d.validFrom ? new Date(d.validFrom).toISOString().slice(0, 10) : undefined,
                      e.target.value
                    )
                  }
                />
              </div>
              <div className="text-muted-foreground">
                {d.validFrom || d.validTo ? (
                  <span>
                    Active {d.validFrom ? new Date(d.validFrom).toLocaleDateString() : "-"} →{" "}
                    {d.validTo ? new Date(d.validTo).toLocaleDateString() : "open"}
                  </span>
                ) : (
                  <span>No validity window</span>
                )}
              </div>
            </div>
            {/* Inline preview + open in reconciler if table */}
            {d.rows && d.rows.length > 0 && (
              <div className="mt-3 flex flex-wrap gap-2">
                <Button
                  size="sm"
                  onClick={() =>
                    navigate("/modules/reconciler", {
                      state: { seedRows: d.rows, seedName: d.name },
                    })
                  }
                >
                  Open in Reconciler
                </Button>
              </div>
            )}
            {previewDoc === d.name && (
              <div className="mt-3 p-3 border rounded bg-muted/30">
                {d.rows && d.rows.length > 0 ? (
                  <DataTable rows={d.rows} caption="Preview (first 50 rows)" />
                ) : d.text ? (
                  <pre className="text-xs whitespace-pre-wrap max-h-64 overflow-auto">{d.text.slice(0, 4000)}</pre>
                ) : (
                  <div className="text-xs text-muted-foreground">No preview available.</div>
                )}
              </div>
            )}
          </article>
        ))}
      </section>

      <Card className="p-4 space-y-3">
        <h3 className="font-medium">Start Audit</h3>
        <div className="grid md:grid-cols-2 gap-3">
          <div className="space-y-1 md:col-span-2">
            <Label>As of date</Label>
            <input
              type="date"
              className="border rounded h-9 px-2 bg-background"
              aria-label="Audit as of date"
              value={selectedForAudit.asOf || ""}
              onChange={(e) => setSelectedForAudit((p) => ({ ...p, asOf: e.target.value }))}
            />
          </div>
          <div className="space-y-1">
            <Label>Official Provider List</Label>
            <Select
              value={selectedForAudit.providers}
              onValueChange={(v) => setSelectedForAudit((p) => ({ ...p, providers: v }))}
            >
              <SelectTrigger>
                <SelectValue placeholder="Select provider list" />
              </SelectTrigger>
              <SelectContent>
                {(byType["providers"] || []).map((d) => (
                  <SelectItem key={d.name} value={d.name}>{d.name}</SelectItem>
                ))}
              </SelectContent>
            </Select>
          </div>
          <div className="space-y-1">
            <Label>Official Site/Location List</Label>
            <Select
              value={selectedForAudit.sites}
              onValueChange={(v) => setSelectedForAudit((p) => ({ ...p, sites: v }))}
            >
              <SelectTrigger>
                <SelectValue placeholder="Select site list" />
              </SelectTrigger>
              <SelectContent>
                {(byType["sites"] || []).map((d) => (
                  <SelectItem key={d.name} value={d.name}>{d.name}</SelectItem>
                ))}
              </SelectContent>
            </Select>
          </div>
          <div className="space-y-1">
            <Label>OPAIS Data (optional)</Label>
            <Select
              value={selectedForAudit.opais}
              onValueChange={(v) => setSelectedForAudit((p) => ({ ...p, opais: v }))}
            >
              <SelectTrigger>
                <SelectValue placeholder="Select OPAIS data" />
              </SelectTrigger>
              <SelectContent>
                {(byType["opais"] || []).map((d) => (
                  <SelectItem key={d.name} value={d.name}>{d.name}</SelectItem>
                ))}
              </SelectContent>
            </Select>
          </div>
          <div className="space-y-1">
            <Label>Medicaid List (optional)</Label>
            <Select
              value={selectedForAudit.medicaid}
              onValueChange={(v) => setSelectedForAudit((p) => ({ ...p, medicaid: v }))}
            >
              <SelectTrigger>
                <SelectValue placeholder="Select Medicaid list" />
              </SelectTrigger>
              <SelectContent>
                {(byType["medicaid"] || []).map((d) => (
                  <SelectItem key={d.name} value={d.name}>{d.name}</SelectItem>
                ))}
              </SelectContent>
            </Select>
          </div>
        </div>
        <div className="flex justify-end">
          <Button onClick={createAudit} disabled={!selectedForAudit.providers && !selectedForAudit.sites}>
            Create Audit
          </Button>
        </div>
      </Card>

      {docs.length > 0 && (
        <ExportMenu
          rows={docs.map((d) => ({
            name: d.name,
            kind: d.kind,
            officialType: d.officialType || "",
            validFrom: d.validFrom ? new Date(d.validFrom).toISOString().slice(0, 10) : "",
            validTo: d.validTo ? new Date(d.validTo).toISOString().slice(0, 10) : "",
            rows: d.rows?.length || 0,
            textPreview: d.text?.slice(0, 80) || "",
          }))}
          filename="documents"
        />
      )}
    </main>
  );
}
