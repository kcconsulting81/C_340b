
import { SEO } from "@/components/SEO";
import { FileUploader } from "@/components/common/FileUploader";
import { DataTable } from "@/components/common/DataTable";
import { Button } from "@/components/ui/button";
import { ArrowLeft } from "lucide-react";
import { Link } from "react-router-dom";
import { useState } from "react";
import { ParsedFile } from "@/services/parsers/FileParsers";

const BillingRulesEngine = () => {
  const [rows, setRows] = useState<Record<string, unknown>[]>([]);
  const onParsed = (p: ParsedFile) => { if (p.kind === 'table') setRows(p.rows); };

  return (
    <main className="container py-8 space-y-6">
      <SEO title="Billing Rules Engine | Mount Carmel 340B Platform" description="Validate billing eligibility logic against claims and encounters." />
      
      <div className="flex items-center gap-4">
        <Link to="/">
          <Button variant="outline" size="sm">
            <ArrowLeft className="w-4 h-4 mr-2" />
            Return to Main Page
          </Button>
        </Link>
      </div>

      <h1 className="text-3xl font-heading">Billing Rules Engine</h1>
      <FileUploader onParsed={onParsed} label="Upload billing rules or claims" />
      {rows.length > 0 && <DataTable rows={rows} />}
    </main>
  );
};

export default BillingRulesEngine;
