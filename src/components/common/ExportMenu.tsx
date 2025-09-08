import { Button } from "@/components/ui/button";

type Row = Record<string, unknown>;

interface ExportMenuProps {
  rows: Row[];
  filename?: string;
}

export const ExportMenu = ({ rows, filename = "export" }: ExportMenuProps) => {
  const download = (blob: Blob, name: string) => {
    const url = URL.createObjectURL(blob);
    const a = document.createElement("a");
    a.href = url;
    a.download = name;
    a.click();
    URL.revokeObjectURL(url);
  };

  const exportCSV = () => {
    if (!rows || rows.length === 0) return;
  const cols = Array.from(new Set(rows.flatMap(r => Object.keys(r || {}))));
  const esc = (v: unknown) => {
      const s = v == null ? "" : String(v);
      return /[",\n]/.test(s) ? '"' + s.replace(/"/g, '""') + '"' : s;
    };
    const csv = [cols.join(","), ...rows.map(r => cols.map(c => esc(r[c])).join(","))].join("\n");
    download(new Blob([csv], { type: "text/csv" }), `${filename}.csv`);
  };

  const exportXLSX = async () => {
    const XLSX = await import("xlsx");
    const ws = XLSX.utils.json_to_sheet(rows);
    const wb = XLSX.utils.book_new();
    XLSX.utils.book_append_sheet(wb, ws, "Sheet1");
    const buf = XLSX.write(wb, { type: "array", bookType: "xlsx" });
    download(new Blob([buf], { type: "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet" }), `${filename}.xlsx`);
  };

  const exportJSON = () => {
    const blob = new Blob([JSON.stringify(rows, null, 2)], { type: "application/json" });
    download(blob, `${filename}.json`);
  };

  const exportNDJSON = () => {
    if (!rows || rows.length === 0) return;
    const nd = rows.map((r) => JSON.stringify(r)).join("\n");
    const blob = new Blob([nd], { type: "application/x-ndjson" });
    download(blob, `${filename}.ndjson`);
  };

  const exportPDF = async () => {
    try {
      const { jsPDF } = await import("jspdf");
      const doc = new jsPDF({ orientation: "l" });
      const cols = Object.keys(rows[0] || {});
      const header = cols.join(" | ");
      const body = rows.slice(0, 30).map(r => cols.map(c => String(r[c] ?? "")).join(" | ")).join("\n");
      doc.text(header, 10, 10);
      doc.text(body, 10, 20);
      download(doc.output("blob"), `${filename}.pdf`);
    } catch (error) {
      console.error("Failed to export PDF:", error);
    }
  };

  const exportDOCX = async () => {
    const { Document, Packer, Paragraph, TextRun } = await import("docx");
    const cols = Object.keys(rows[0] || {});
    const paragraphs = [
      new Paragraph({ children: [new TextRun({ text: filename, bold: true, size: 28 })] }),
      new Paragraph("")
    ];
    rows.slice(0, 100).forEach((r) => {
      paragraphs.push(new Paragraph(cols.map(c => `${c}: ${r[c] ?? ""}`).join(" | ")));
    });
    const doc = new Document({ sections: [{ children: paragraphs }] });
    const blob = await Packer.toBlob(doc);
    download(blob, `${filename}.docx`);
  };

  return (
    <div className="flex flex-wrap gap-2">
      <Button variant="secondary" size="sm" onClick={exportCSV}>Export CSV</Button>
      <Button variant="secondary" size="sm" onClick={exportXLSX}>Export Excel</Button>
  <Button variant="secondary" size="sm" onClick={exportJSON}>Export JSON</Button>
  <Button variant="secondary" size="sm" onClick={exportNDJSON}>Export NDJSON</Button>
      <Button variant="secondary" size="sm" onClick={exportPDF}>Export PDF</Button>
      <Button variant="secondary" size="sm" onClick={exportDOCX}>Export DOCX</Button>
    </div>
  );
};
