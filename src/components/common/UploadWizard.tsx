// src/components/common/UploadWizard.tsx
import React, { useRef, useState } from 'react';
import Papa from 'papaparse';
import "@/components/common/UploadWizard.css";
import { Spinner } from "@/components/ui/Spinner";

interface UploadWizardProps {
  label: string;
  onUpload: (rows: any[]) => void;
  schema?: any;
}

export const UploadWizard: React.FC<UploadWizardProps> = ({ label, onUpload, schema }) => {
  const inputRef = useRef<HTMLInputElement>(null);
  const [progress, setProgress] = useState<number>(0);
  const [error, setError] = useState<string | null>(null);
  const [rows, setRows] = useState<any[]>([]);
  const [loading, setLoading] = useState<boolean>(false);

  const handleDrop = (e: React.DragEvent) => {
    e.preventDefault();
    setError(null);
    const file = e.dataTransfer.files[0];
    if (file) parseFile(file);
  };

  const handleFileChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    setError(null);
    const file = e.target.files?.[0];
    if (file) parseFile(file);
  };

  const parseFile = (file: File) => {
    setLoading(true);
    Papa.parse(file, {
      header: true,
      skipEmptyLines: true,
      complete: (result) => {
        setRows(result.data);
        setProgress(100);
        setLoading(false);
        if (schema) {
          // Validate rows
          const invalid = result.data.filter((row: any) => !schema.safeParse(row).success);
          if (invalid.length > 0) {
            setError(`${invalid.length} rows failed validation.`);
          }
        }
        onUpload(result.data);
      },
      error: (err) => { setError(err.message); setLoading(false); },
      chunk: () => setProgress(p => Math.min(100, p + 10)),
    });
  };

  return (
    <div
      className="border-2 border-dashed rounded p-4 text-center bg-gray-50 dark:bg-gray-800 cursor-pointer upload-wizard-dropzone"
      onDrop={handleDrop}
      onDragOver={e => e.preventDefault()}
      onClick={() => inputRef.current?.click()}
      tabIndex={0}
      aria-label={`Upload ${label}`}
    >
      <input
        type="file"
        accept=".csv"
        ref={inputRef}
        className="upload-wizard-input"
        title={`Select a CSV file for ${label}`}
        placeholder={`Choose a CSV file for ${label}`}
        onChange={handleFileChange}
      />
      <div className="mb-2 font-semibold">{label}</div>
      <div className="text-xs text-gray-500 mb-2">Drag and drop or click to select a CSV file.</div>
      {loading && <div className="flex justify-center items-center mb-2"><Spinner size={24} /> <span className="ml-2 text-blue-600">Loading...</span></div>}
      {progress > 0 && !loading && <div className="mb-2">Progress: {progress}%</div>}
      {error && <div className="text-red-600 mb-2">{error}</div>}
      {rows.length > 0 && !loading && <div className="text-green-600 mb-2">{rows.length} rows loaded.</div>}
    </div>
  );
};
