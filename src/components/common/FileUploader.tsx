import { useRef, useState } from "react";
import { parseFileWithProgress, ParsedFile, ParseProgress } from "@/services/parsers/FileParsers";
import { Card } from "@/components/ui/card";
import { Progress as ProgressBar } from "@/components/ui/progress";
import { Button } from "@/components/ui/button";
import { useToast } from "@/hooks/use-toast";

interface FileUploaderProps {
  accept?: string;
  onParsed: (parsed: ParsedFile) => void;
  label?: string;
  parseMode?: 'auto' | 'deferred';
  onFileSelected?: (file: File) => void; // used when parseMode==='deferred'
}

export const FileUploader = ({ accept, onParsed, label = "Upload files", parseMode = 'auto', onFileSelected }: FileUploaderProps) => {
  const inputRef = useRef<HTMLInputElement | null>(null);
  const [dragOver, setDragOver] = useState(false);
  const [progress, setProgress] = useState<string>("");
  const [abortController, setAbortController] = useState<AbortController | null>(null);
  const [startedAt, setStartedAt] = useState<number | null>(null);
  const { toast } = useToast();
  const [pageInfo, setPageInfo] = useState<{ current: number; total: number; phase: 'pdf' | 'ocr' | 'csv' | null }>({ current: 0, total: 0, phase: null });
  const [percent, setPercent] = useState<number>(0);

  const handleFiles = async (files: FileList | null) => {
    if (!files || files.length === 0) return;
    try {
      const file = files[0];
      if (parseMode === 'deferred') {
        setProgress("");
        onFileSelected?.(file);
        toast({ title: "File selected", description: file.name });
        return;
      }
      setProgress("Processing…");
      setStartedAt(Date.now());
      const controller = new AbortController();
      setAbortController(controller);
      const parsed = await parseFileWithProgress(file, {
        onProgress: (p: ParseProgress) => {
            if (p.stage === "csv") {
              setPageInfo({ current: p.percent, total: 100, phase: 'csv' });
              setPercent(p.percent);
              let eta = '';
              if (startedAt && p.percent > 5) {
                const elapsed = (Date.now() - startedAt)/1000;
                const perPct = elapsed / p.percent;
                const remaining = Math.max(0, Math.round(perPct * (100 - p.percent)));
                eta = ` (~${remaining}s left)`;
              }
              setProgress(`Parsing CSV… ${p.percent}%${eta}`);
            } else if (p.stage === "pdf") {
              const pct = Math.max(1, Math.floor((p.page / Math.max(1, p.total)) * 100));
              setPageInfo({ current: p.page, total: p.total, phase: 'pdf' });
              setPercent(pct);
              let eta = "";
              if (startedAt && pct > 5) {
                const elapsed = (Date.now() - startedAt) / 1000; // s
                const perPct = elapsed / pct;
                const remaining = Math.max(0, Math.round(perPct * (100 - pct)));
                eta = ` (~${remaining}s left)`;
              }
              setProgress(`Processing PDF… ${pct}%${eta}`);
            } else if (p.stage === "ocr") {
              const pct = Math.max(1, Math.floor((p.page / Math.max(1, p.total)) * 100));
              setPageInfo({ current: p.page, total: p.total, phase: 'ocr' });
              setPercent(pct);
              let eta = "";
              if (startedAt && pct > 5) {
                const elapsed = (Date.now() - startedAt) / 1000;
                const perPct = elapsed / pct;
                const remaining = Math.max(0, Math.round(perPct * (100 - pct)));
                eta = ` (~${remaining}s left)`;
              }
              setProgress(`Running OCR… ${pct}%${eta}`);
            } else if (p.stage === "done") {
              setProgress("");
              setAbortController(null);
              setPageInfo({ current: 0, total: 0, phase: null });
              setPercent(0);
            } else if (p.stage === "start") {
              setProgress("Processing…");
            }
        },
        signal: controller.signal,
      });
      onParsed(parsed);
      toast({ title: "File processed", description: file.name });
    } catch (e) {
        console.error(e);
        toast({ title: "Failed to parse file", variant: "destructive" });
        setProgress("");
        setAbortController(null);
    }
  };

  return (
    <Card
      className={`p-6 border-dashed cursor-pointer transition ${dragOver ? "bg-accent/10" : "bg-card"}`}
      onDragOver={(e) => { e.preventDefault(); setDragOver(true); }}
      onDragLeave={() => setDragOver(false)}
      onDrop={(e) => { e.preventDefault(); setDragOver(false); handleFiles(e.dataTransfer.files); }}
      onClick={() => inputRef.current?.click()}
      aria-label="File uploader"
    >
      <div className="flex flex-col items-center gap-3">
        <div className="rounded-md px-4 py-2 text-sm bg-secondary text-secondary-foreground">{label}</div>
        <p className="text-sm text-muted-foreground">CSV, XLSX, PDF, DOCX supported</p>
        {progress && (
          <div className="w-full flex flex-col gap-1" aria-live="polite">
            <div className="text-xs text-muted-foreground flex justify-between w-full">
              <span>{progress}</span>
              {pageInfo.phase && pageInfo.total > 0 && pageInfo.phase !== 'csv' && (
                <span>
                  {pageInfo.phase === 'pdf' ? 'PDF' : pageInfo.phase === 'ocr' ? 'OCR' : 'CSV'} Page {pageInfo.current} / {pageInfo.total}
                </span>
              )}
              {pageInfo.phase === 'csv' && <span>{pageInfo.current}%</span>}
            </div>
            <ProgressBar value={percent} className="h-2" />
          </div>
        )}
        <div className="flex gap-2">
          <Button variant="outline" size="sm" type="button">Select a file</Button>
          {abortController && progress && (
            <Button variant="destructive" size="sm" type="button" onClick={() => { abortController.abort(); setAbortController(null); setProgress("Cancelled"); }}>Cancel</Button>
          )}
        </div>
      </div>
      <input
        ref={inputRef}
        type="file"
        accept={accept}
        className="hidden"
        onChange={(e) => handleFiles(e.target.files)}
        title={label}
        placeholder={label}
      />
    </Card>
  );
};
