
import { SEO } from "@/components/SEO";
import { FileUploader } from "@/components/common/FileUploader";
import { Button } from "@/components/ui/button";
import { ArrowLeft } from "lucide-react";
import { Link } from "react-router-dom";
import { useState } from "react";
import { ParsedFile } from "@/services/parsers/FileParsers";
// OCR temporarily removed

const PolicyAssistant = () => {
  const [text, setText] = useState<string>("");
  const onParsed = (p: ParsedFile) => { if (p.kind === 'text') setText(p.text); };

  return (
    <main className="container py-8 space-y-6">
      <SEO title="Policy & Procedure Assistant | Mount Carmel 340B Platform" description="Compare P&Ps, identify missing HRSA elements, generate draft updates." />
      
      <div className="flex items-center gap-4">
        <Link to="/">
          <Button variant="outline" size="sm">
            <ArrowLeft className="w-4 h-4 mr-2" />
            Return to Main Page
          </Button>
        </Link>
      </div>

      <h1 className="text-3xl font-heading">Policy & Procedure Assistant</h1>
  <FileUploader onParsed={onParsed} label="Upload P&P documents (PDF/DOCX)" />
      {text && (
        <section className="prose prose-sm max-w-none">
          <h2>Extracted Text (preview)</h2>
          <pre className="whitespace-pre-wrap text-sm p-4 bg-muted rounded-md border">{text.slice(0, 4000)}</pre>
        </section>
      )}
    </main>
  );
};

export default PolicyAssistant;
