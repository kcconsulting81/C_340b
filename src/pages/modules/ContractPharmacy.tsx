
import { SEO } from "@/components/SEO";
import { FileUploader } from "@/components/common/FileUploader";
import { DataTable } from "@/components/common/DataTable";
import { ChartDisplay } from "@/components/common/ChartDisplay";
import { Button } from "@/components/ui/button";
import { ArrowLeft } from "lucide-react";
import { Link } from "react-router-dom";
import { useState } from "react";
import { ParsedFile } from "@/services/parsers/FileParsers";

const ContractPharmacy = () => {
  const [rows, setRows] = useState<Record<string, unknown>[]>([]);
  const onParsed = (p: ParsedFile) => { if (p.kind === 'table') setRows(p.rows); };

  return (
    <main className="container py-8 space-y-6">
      <SEO title="Contract Pharmacy Oversight | Mount Carmel 340B Platform" description="Track contract pharmacies. Analyze income, missed claims, and rebates." />
      
      <div className="flex items-center gap-4">
        <Link to="/">
          <Button variant="outline" size="sm">
            <ArrowLeft className="w-4 h-4 mr-2" />
            Return to Main Page
          </Button>
        </Link>
      </div>

      <h1 className="text-3xl font-heading">Contract Pharmacy Oversight</h1>
      <FileUploader onParsed={onParsed} label="Upload pharmacy extracts" />
      {rows.length > 0 && (
        <>
          <DataTable rows={rows} />
          <ChartDisplay data={rows.slice(0, 12).map((r, i) => ({ name: String(i + 1), value: Number(Object.values(r)[0]) || 0 }))} />
        </>
      )}
    </main>
  );
};

export default ContractPharmacy;
