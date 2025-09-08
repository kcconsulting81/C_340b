import { SEO } from "@/components/SEO";
import { FileUploader } from "@/components/common/FileUploader";
import DataTable from "@/components/common/DataTable";
import { ExportMenu } from "@/components/common/ExportMenu";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { ArrowLeft } from "lucide-react";
import { Link } from "react-router-dom";
import { useState } from "react";
import { ParsedFile } from "@/services/parsers/FileParsers";
import { LocalStore } from "@/services/storage/LocalStore";

type Row = Record<string, unknown>;

const FinanceContracts = () => {
  const [rows, setRows] = useState<Row[]>([]);
  const [saveName, setSaveName] = useState("");

  const onParsed = (p: ParsedFile) => {
    if (p.kind === "table") setRows(p.rows);
    // PDFs or text can be handled later; for MVP we show tables only
  };

  async function saveToLibrary() {
    if (!rows.length || !saveName.trim()) return;
    await LocalStore.set("documents", saveName.trim(), { kind: "table", rows });
    setSaveName("");
  }

  return (
    <main className="container py-8 space-y-6">
      <SEO
        title="Finance & Contracts | Mount Carmel 340B Platform"
        description="Upload vendor catalogs or contracts, preview data, export, and save to library."
      />

      <div className="flex items-center gap-4">
        <Link to="/">
          <Button variant="outline" size="sm">
            <ArrowLeft className="w-4 h-4 mr-2" />
            Return to Main Page
          </Button>
        </Link>
      </div>

      <h1 className="text-3xl font-heading">Finance &amp; Contracts</h1>

      <section className="space-y-4">
        <FileUploader
          onParsed={onParsed}
          label="Upload vendor contracts, catalogs, or invoice extracts (CSV/XLSX best for now)"
        />

        {rows.length > 0 && (
          <div className="space-y-3">
            <div className="flex flex-col md:flex-row gap-2 items-start md:items-center">
              <div className="flex gap-2">
                <ExportMenu rows={rows} filename={`finance-${Date.now()}`} />
                <Button variant="secondary" onClick={() => setRows([])} title="Clear loaded data">
                  Clear
                </Button>
              </div>

              <div className="md:ml-auto flex gap-2 items-center">
                <Input
                  value={saveName}
                  onChange={(e) => setSaveName(e.target.value)}
                  placeholder="Save name (e.g., WAC_Catalog_2025_Q3)"
                  className="w-72"
                />
                <Button onClick={saveToLibrary} disabled={!rows.length || !saveName.trim()}>
                  Save to Library
                </Button>
              </div>
            </div>

            <DataTable rows={rows} caption="Preview (first 50 rows by default)" />
          </div>
        )}
      </section>
    </main>
  );
}

export default FinanceContracts;

