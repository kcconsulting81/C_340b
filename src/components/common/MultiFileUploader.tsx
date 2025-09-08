import { useRef, useState } from "react";
import { parseFile, ParsedFile } from "@/services/parsers/FileParsers";
import { Card } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { useToast } from "@/hooks/use-toast";

interface MultiFileUploaderProps {
  accept?: string;
  maxFiles?: number;
  onParsedMany: (files: { file: File; parsed: ParsedFile }[]) => void;
  label?: string;
}

export const MultiFileUploader = ({
  accept,
  maxFiles = 5,
  onParsedMany,
  label = "Upload up to 5 files",
}: MultiFileUploaderProps) => {
  const inputRef = useRef<HTMLInputElement | null>(null);
  const [dragOver, setDragOver] = useState(false);
  const { toast } = useToast();

  const handleFiles = async (fileList: FileList | null) => {
    if (!fileList || fileList.length === 0) return;
    const files = Array.from(fileList).slice(0, maxFiles);
    try {
      const parsed = await Promise.all(
        files.map(async (file) => ({ file, parsed: await parseFile(file) }))
      );
      onParsedMany(parsed);
      toast({
        title: "Files processed",
        description: `${parsed.length} file${parsed.length === 1 ? "" : "s"} ready` ,
      });
    } catch (e) {
      console.error(e);
      toast({ title: "Failed to parse one or more files", variant: "destructive" });
    }
  };

  return (
    <Card
      className={`p-6 border-dashed cursor-pointer transition ${dragOver ? "bg-accent/10" : "bg-card"}`}
      onDragOver={(e) => {
        e.preventDefault();
        setDragOver(true);
      }}
      onDragLeave={() => setDragOver(false)}
      onDrop={(e) => {
        e.preventDefault();
        setDragOver(false);
        handleFiles(e.dataTransfer.files);
      }}
      onClick={() => inputRef.current?.click()}
      aria-label="Multi file uploader"
    >
      <div className="flex flex-col items-center gap-3">
        <div className="rounded-md px-4 py-2 text-sm bg-secondary text-secondary-foreground">{label}</div>
        <p className="text-sm text-muted-foreground">CSV, XLSX, PDF, DOC, DOCX, TXT supported • Up to {maxFiles}</p>
        <Button variant="outline" size="sm" type="button">Select files</Button>
      </div>
      <input
        ref={inputRef}
        type="file"
        accept={accept}
        multiple
        className="hidden"
        onChange={(e) => handleFiles(e.target.files)}
        title={label}
      />
    </Card>
  );
};
