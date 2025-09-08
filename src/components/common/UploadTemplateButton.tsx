// src/components/common/UploadTemplateButton.tsx
import React from 'react';

interface UploadTemplateButtonProps {
  label: string;
  columns: string[];
  sampleRow?: Record<string, string>;
}

export const UploadTemplateButton: React.FC<UploadTemplateButtonProps> = ({ label, columns, sampleRow }) => {
  const handleDownload = () => {
    const header = columns.join(',');
    const sample = sampleRow ? columns.map(col => sampleRow[col] ?? '').join(',') : columns.map(() => '').join(',');
    const csv = `${header}\n${sample}`;
    const blob = new Blob([csv], { type: 'text/csv' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `${label.replace(/\s+/g, '_').toLowerCase()}_template.csv`;
    document.body.appendChild(a);
    a.click();
    document.body.removeChild(a);
    URL.revokeObjectURL(url);
  };

  return (
    <button
      className="px-3 py-1 rounded bg-blue-600 text-white text-xs font-semibold shadow hover:bg-blue-700"
      onClick={handleDownload}
      aria-label={`Download ${label} template CSV`}
    >
      Download {label} Template
    </button>
  );
};
