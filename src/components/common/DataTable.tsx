import * as React from "react";
import {
  Table as UiTable,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
  TableCaption,
} from "@/components/ui/table";
import "@/components/common/DataTable.css";

type Row = Record<string, unknown>;

export type DataTableProps = {
  rows: Row[];
  columns?: string[];
  maxRows?: number;
  dense?: boolean;
  caption?: string;
  className?: string;
};

function toCellString(v: unknown): string {
  if (v == null) return "";
  if (typeof v === "object") {
    try {
      return JSON.stringify(v);
    } catch {
      return String(v);
    }
  }
  return String(v);
}

export function DataTable({
  rows,
  columns,
  maxRows = 50,
  dense = false,
  caption,
  className = "",
}: DataTableProps) {
  if (!rows || rows.length === 0) {
    return <p className="text-sm text-muted-foreground">No data</p>;
  }

  const autoColumns =
    columns && columns.length
      ? columns
      : Array.from(new Set(rows.flatMap((r) => Object.keys(r || {}))));

  const slice = rows.slice(0, maxRows);
  const thClass = `px-4 py-${dense ? "2" : "3"} text-left border-b bg-blue-50 dark:bg-blue-900 text-blue-900 dark:text-blue-100 font-semibold sticky top-0 z-10`;
  const tdClass = `px-4 py-${dense ? "2" : "3"} border-b bg-white dark:bg-gray-800 text-gray-900 dark:text-gray-100`;

  return (
    <div className={`overflow-auto w-full border rounded-xl shadow-lg data-table-container ${className}`}>
      <UiTable className="min-w-full text-sm">
        {caption ? <TableCaption className="text-xs text-gray-500 dark:text-gray-300">{caption}</TableCaption> : null}

        <TableHeader>
          <TableRow>
            {autoColumns.map((col) => (
              <TableHead key={col} className={thClass}>
                {col}
              </TableHead>
            ))}
          </TableRow>
        </TableHeader>

        <TableBody>
          {slice.map((row, idx) => (
            <TableRow key={idx}>
              {autoColumns.map((col) => (
                <TableCell key={col} className={tdClass}>
                  {toCellString((row as Row)[col])}
                </TableCell>
              ))}
            </TableRow>
          ))}
        </TableBody>
      </UiTable>
    </div>
  );
}

export default DataTable;
