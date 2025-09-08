import * as XLSX from "xlsx";

export type Table = { columns: string[]; rows: any[] };

export async function readFileAsTable(file: File): Promise<Table> {
  const buf = await file.arrayBuffer();
  const wb = XLSX.read(buf, { type: "array" });
  const ws = wb.Sheets[wb.SheetNames[0]];
  const json = XLSX.utils.sheet_to_json(ws, { defval: "" });
  const columns = Object.keys(json[0] ?? {});
  return { columns, rows: json };
}

export function exportTableToXlsx(table: Table, filename = "export.xlsx") {
  const ws = XLSX.utils.json_to_sheet(table.rows);
  const wb = XLSX.utils.book_new();
  XLSX.utils.book_append_sheet(wb, ws, "Data");
  XLSX.writeFile(wb, filename);
}
