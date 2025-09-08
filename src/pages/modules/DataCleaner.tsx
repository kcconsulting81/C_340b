import { useState } from "react";
import { SEO } from "@/components/SEO";
import { Card } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Label } from "@/components/ui/label";
import { ExportMenu } from "@/components/common/ExportMenu";
import { DataTable } from "@/components/common/DataTable";
import { FileUploader } from "@/components/common/FileUploader";
import OcrReader from "@/components/common/OcrReader";
import { MultiImageOcrUploader } from "@/components/common/MultiImageOcrUploader";
import { ColumnMapperDialog } from "@/components/common/ColumnMapperDialog";
import { TemplateHeaderMapper } from "@/components/common/TemplateHeaderMapper";
import { parseOCRText, type OCRParseOptions } from "@/services/parsers/OcrTextParser";
import { LocalStore } from "@/services/storage/LocalStore";
import { useToast } from "@/hooks/use-toast";
import { ParsedFile, parseFileWithProgress } from "@/services/parsers/FileParsers";
import { ArrowLeft } from "lucide-react";
import { Link } from "react-router-dom";

type Row = Record<string, unknown>;

const NO_TABLE_LINES_DETECTED_MARKER = 'NO_TABLE_LINES_DETECTED';

const DataCleaner = () => {
  const [rows, setRows] = useState<Row[]>([]);
  const [lastSource, setLastSource] = useState<string>("");
  const [uploadedText, setUploadedText] = useState<string>("");
  const [selectedFile, setSelectedFile] = useState<File | null>(null);
  const [parsing, setParsing] = useState(false);
  const [pdfStrategy, setPdfStrategy] = useState<'positional' | 'whitespace'>('positional');
  const [headerOverride, setHeaderOverride] = useState<number | undefined>();
  const [rawLines, setRawLines] = useState<string[]>([]); // from text fallback marker
  const [parseOpts, setParseOpts] = useState<OCRParseOptions>({ delimiter: "auto", headerRow: "auto", trim: true, minWhitespaceGroup: 2, ruleLineAsRowBreak: true });
  const toDelimiter = (v: string): OCRParseOptions['delimiter'] => {
    if (v === ',' || v === '\t' || v === '|' || v === 'space' || v === 'auto') return v;
    return 'auto';
  };
  const { toast } = useToast();

  const onParsedUpload = (p: ParsedFile) => {
    if (p.kind === "table") {
      setRows(p.rows as Row[]);
      setLastSource(p.name);
      return;
    }
    if (p.kind === "text") {
      setUploadedText(p.text || "");
      if (p.text.startsWith(NO_TABLE_LINES_DETECTED_MARKER)) {
        // Auto-switch to whitespace strategy
        setPdfStrategy('whitespace');
        const stripped = p.text.replace(new RegExp(`^${NO_TABLE_LINES_DETECTED_MARKER}\\n?`), '');
        const lines = stripped.split(/\n+/).map(l=>l.trim()).filter(Boolean);
        setRawLines(lines);
      }
      // Try auto-parse once; if empty, user can adjust options below
      const parsed = parseOCRText(p.text, parseOpts);
      if (parsed.kind === 'table') {
        setRows(parsed.rows as Row[]);
        if (parsed.rows.length === 0) {
          toast({ title: 'No rows parsed', description: 'Try adjusting delimiter or header row.' });
        }
      } else {
        setRows([]);
        toast({ title: 'No rows parsed', description: 'Try adjusting delimiter or header row.' });
      }
      setLastSource(p.name);
    }
  };

  const onParsedOCR = (p: ParsedFile) => {
    if (p.kind === "table") setRows(p.rows as Row[]);
  };

  return (
    <main className="container py-8 space-y-6">
      <SEO title="Data Cleaner | Mount Carmel 340B Platform" description="Extract structured data from images or PDFs and export to CSV/Excel." />

      <div className="flex items-center gap-4">
        <Link to="/">
          <Button variant="outline" size="sm">
            <ArrowLeft className="w-4 h-4 mr-2" />
            Return to Main Page
          </Button>
        </Link>
      </div>

      <h1 className="text-3xl font-heading">Data Cleaner</h1>
      <p className="text-muted-foreground">Upload an image or PDF, parse headers and rows, review, and export.</p>

  <section className="grid lg:grid-cols-3 gap-4">
        <Card className="p-4 space-y-3">
          <h3 className="font-medium">Upload PDF/Image/Text</h3>
          <FileUploader
            parseMode="deferred"
            onFileSelected={(f) => { setSelectedFile(f); setRows([]); setUploadedText(''); setLastSource(f.name); }}
            onParsed={onParsedUpload}
            label="Select a file"
          />
          <div className="text-xs text-muted-foreground">Select a PDF or text file, then choose a parse strategy and click Parse.</div>
          {selectedFile && (
            <div className="space-y-2 mt-2">
              <div className="flex flex-wrap gap-2 items-center">
                <Label>Strategy</Label>
                <select
                  className="border rounded h-8 px-2 bg-background"
                  value={pdfStrategy}
                  aria-label="Parse strategy"
                  title="Parse strategy"
                  onChange={(e) => setPdfStrategy(e.target.value as any)}
                >
                  <option value="positional">Positional (layout aware)</option>
                  <option value="whitespace">Whitespace groups</option>
                </select>
                {pdfStrategy === 'positional' && (
                  <div className="flex items-center gap-1">
                    <Label className="text-xs">Header line#</Label>
                    <input
                      type="number"
                      className="border rounded h-8 px-2 w-20 bg-background"
                      value={headerOverride ?? ''}
                      placeholder="auto"
                      min={0}
                      onChange={(e)=> setHeaderOverride(e.target.value === '' ? undefined : Number(e.target.value))}
                      aria-label="Header override line number"
                      title="Header override line number"
                    />
                  </div>
                )}
                <Button
                  size="sm"
                  disabled={parsing}
                  onClick={async () => {
                    if (!selectedFile) return;
                    setParsing(true);
                    try {
                      if (pdfStrategy === 'positional') {
                        const parsed = await parseFileWithProgress(selectedFile, { onProgress: () => {}, pdfHeaderOverride: headerOverride });
                        onParsedUpload(parsed);
                      } else {
                        // Whitespace fallback: convert PDF to text via existing parser then run OCR text parse with whitespace mode
                        const parsed = await parseFileWithProgress(selectedFile, { onProgress: () => {}, pdfHeaderOverride: headerOverride });
                        if (parsed.kind === 'text') {
                          const wsParsed = parseOCRText(parsed.text, { ...parseOpts, delimiter: 'space' });
                          if (wsParsed.kind === 'table') setRows(wsParsed.rows as Row[]);
                        } else if (parsed.kind === 'table') {
                          setRows(parsed.rows as Row[]);
                        }
                      }
                    } catch (err) {
                      toast({ title: 'Parse failed', description: (err as Error).message, variant: 'destructive' });
                    } finally {
                      setParsing(false);
                    }
                  }}
                >
                  {parsing ? 'Parsing…' : 'Parse'}
                </Button>
                {rows.length > 0 && <span className="text-xs text-muted-foreground">Parsed {rows.length} rows</span>}
              </div>
              {pdfStrategy === 'whitespace' && (
                <div className="text-xs text-muted-foreground">Whitespace strategy uses groups of spaces. Adjust options below if needed.</div>
              )}
            </div>
          )}
        </Card>

        <Card className="p-4 space-y-3">
          <h3 className="font-medium">Or Use OCR</h3>
          <OcrReader title="OCR Reader" onParsed={onParsedOCR} />
          <div className="text-xs text-muted-foreground">Paste screenshots or upload images; then Parse to Table.</div>
        </Card>

        <Card className="p-4 space-y-3">
          <h3 className="font-medium">Batch Images (Multi)</h3>
          <MultiImageOcrUploader onParsed={onParsedOCR} />
          <div className="text-xs text-muted-foreground">Add multiple images (paste or drop). Process them all into one table.</div>
        </Card>
      </section>

      {/* Parse options for text uploads */}
      {uploadedText && rows.length === 0 && (
        <Card className="p-4 space-y-3">
          <h3 className="font-medium">Parse Options</h3>
          <div className="grid sm:grid-cols-2 lg:grid-cols-4 gap-3">
            <div className="space-y-1">
              <Label>Delimiter</Label>
              <select
                className="border rounded h-9 px-2 bg-background w-full"
                value={parseOpts.delimiter || "auto"}
                onChange={(e) => setParseOpts((p) => ({ ...p, delimiter: toDelimiter(e.target.value) }))}
                aria-label="Delimiter"
                title="Delimiter"
              >
                <option value="auto">Auto</option>
                <option value=",">Comma</option>
                <option value="\t">Tab</option>
                <option value="|">Pipe</option>
                <option value="space">Whitespace groups</option>
              </select>
            </div>
            <div className="space-y-1">
              <Label>Header row</Label>
              <div className="flex items-center gap-2">
                <select
                  className="border rounded h-9 px-2 bg-background"
                  value={typeof parseOpts.headerRow === 'number' ? 'custom' : 'auto'}
                  onChange={(e) => setParseOpts((p) => ({ ...p, headerRow: e.target.value === 'auto' ? 'auto' : 0 }))}
                  aria-label="Header row mode"
                  title="Header row mode"
                >
                  <option value="auto">Auto</option>
                  <option value="custom">Custom index</option>
                </select>
                {parseOpts.headerRow !== 'auto' && (
                  <input
                    type="number"
                    className="border rounded h-9 px-2 bg-background w-24"
                    min={0}
                    aria-label="Header index"
                    title="Header index"
                    value={typeof parseOpts.headerRow === 'number' ? parseOpts.headerRow : 0}
                    onChange={(e) => setParseOpts((p) => ({ ...p, headerRow: Number(e.target.value || 0) }))}
                  />
                )}
              </div>
            </div>
            <div className="space-y-1">
              <Label>Trim cells</Label>
              <input
                type="checkbox"
                className="h-4 w-4 align-middle ml-2"
                checked={!!parseOpts.trim}
                onChange={(e) => setParseOpts((p) => ({ ...p, trim: e.target.checked }))}
                aria-label="Trim cells"
                title="Trim cells"
              />
            </div>
            <div className="space-y-1">
              <Label>Whitespace group min</Label>
              <input
                type="number"
                className="border rounded h-9 px-2 bg-background w-24"
                min={2}
                value={parseOpts.minWhitespaceGroup ?? 2}
                onChange={(e) => setParseOpts((p) => ({ ...p, minWhitespaceGroup: Number(e.target.value || 2) }))}
                aria-label="Whitespace group minimum"
                title="Whitespace group minimum"
              />
            </div>
            <div className="space-y-1">
              <Label>Rule lines as breaks</Label>
              <input
                type="checkbox"
                className="h-4 w-4 align-middle ml-2"
                checked={parseOpts.ruleLineAsRowBreak !== false}
                onChange={(e)=> setParseOpts(p=> ({ ...p, ruleLineAsRowBreak: e.target.checked }))}
                aria-label="Treat lines of dashes as row delimiters"
                title="Treat lines of dashes as row delimiters"
              />
            </div>
          </div>
          <div className="flex gap-2">
            <Button
              onClick={() => {
                const parsed = parseOCRText(uploadedText, parseOpts);
                if (parsed.kind === 'table') {
                  setRows(parsed.rows as Row[]);
                  if (parsed.rows.length === 0) {
                    toast({ title: 'No rows parsed', description: 'Try adjusting delimiter or header row.' });
                  }
                } else {
                  setRows([]);
                  toast({ title: 'No rows parsed', description: 'Try adjusting delimiter or header row.' });
                }
              }}
            >
              Parse to Table
            </Button>
            <div className="text-sm text-muted-foreground self-center">No rows? Adjust options and re-parse.</div>
          </div>
        </Card>
      )}

      {rows.length > 0 && (
        <Card className="p-4 space-y-3">
          <div className="flex items-center justify-between">
            <div className="text-sm text-muted-foreground">Rows: <span className="font-medium">{rows.length}</span> {lastSource && (<span className="ml-2">from {lastSource}</span>)}
            </div>
            <div className="flex gap-2">
              <ExportMenu rows={rows} filename={`cleaned-${Date.now()}`} />
              <ColumnMapperDialog rows={rows} autoOpenOnGeneric onApply={(nr)=>{ setRows(nr); toast({ title: 'Column mapping applied', description: `${nr.length} rows updated` }); }} />
              <Button
                variant="default"
                onClick={async () => {
                  const key = prompt("Save as (name for Documents library):", lastSource || `cleaned-${Date.now()}.xlsx`) || undefined;
                  if (!key) return;
                  await LocalStore.set("documents", key, { kind: "table", rows, officialType: undefined });
                  toast({ title: "Saved to library", description: `Saved as ${key}. Use it from Document Manager or any module that lists documents.` });
                }}
              >
                Save to Library
              </Button>
            </div>
          </div>
          <DataTable rows={rows} />
          {/* Template-driven mapper for explicit header/sample assignment */}
          <TemplateHeaderMapper
            rows={rows}
            onApply={(mapped)=>{ setRows(mapped); toast({ title: 'Template applied', description: `${mapped.length} rows remapped` }); }}
          />
        </Card>
      )}
    </main>
  );
};

export default DataCleaner;
