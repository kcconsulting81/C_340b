import { useRef } from "react";

export default function FilePicker({ onPick }: { onPick: (file: File) => void }) {
  const ref = useRef<HTMLInputElement>(null);

  return (
    <>
      <button className="border rounded px-3 py-2" onClick={() => ref.current?.click()}>
        Choose CSV/XLSX
      </button>
      <input
        ref={ref}
        type="file"
        accept=".csv,.xlsx,.xls"
        className="hidden"
        title="Choose a CSV or Excel file"
        onChange={(e) => {
          const f = e.target.files?.[0];
          if (f) onPick(f);
        }}
      />
    </>
  );
}
