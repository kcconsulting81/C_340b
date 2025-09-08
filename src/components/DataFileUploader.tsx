import React, { useState } from 'react';
import { importReceivablesFromCSV } from '../importers/receivables';
import { importAdjustmentsFromCSV } from '../importers/adjustments';
import { importCatalogFromCSV } from '../importers/catalogs';
import { importEncountersFromCSV, importEncountersFromXLSX } from '../importers/encounters';
import * as XLSX from 'xlsx';

const DATA_TYPES = [
  { label: 'Claims/Receivables', value: 'receivables' },
  { label: 'Adjustments', value: 'adjustments' },
  { label: 'Catalogs/Pricing', value: 'catalogs' },
  { label: 'EPIC Encounter', value: 'encounters' },
  // Add more types as needed
];

const DataFileUploader: React.FC = () => {
  const [dataType, setDataType] = useState(DATA_TYPES[0].value);
  const [status, setStatus] = useState('');
  const [error, setError] = useState('');

  const handleFileUpload = async (e: React.ChangeEvent<HTMLInputElement>) => {
    setStatus('');
    setError('');
    const file = e.target.files?.[0];
    if (!file) return;
    const ext = file.name.split('.').pop()?.toLowerCase();
    if (ext === 'pdf') {
      setStatus('PDF uploaded. (Reference only, not parsed)');
      // TODO: Store PDF for reference or further processing
      return;
    }
    if (ext === 'xlsx') {
      const reader = new FileReader();
      reader.onload = (event) => {
        const arrayBuffer = event.target?.result as ArrayBuffer;
        let result;
        try {
          switch (dataType) {
            case 'encounters':
              result = importEncountersFromXLSX(arrayBuffer);
              // TODO: Insert result into DB
              setStatus(`Imported ${result.length} EPIC encounters from XLSX.`);
              break;
            default:
              setStatus('XLSX uploaded. (Parsing not implemented for this data type)');
          }
        } catch (err: any) {
          setError(err.message || 'Import failed');
        }
      };
      reader.readAsArrayBuffer(file);
      return;
    }
    // Default: treat as CSV
    const reader = new FileReader();
    reader.onload = (event) => {
      const csvData = event.target?.result as string;
      try {
        let result;
        switch (dataType) {
          case 'receivables':
            result = importReceivablesFromCSV(csvData);
            // TODO: Insert result into DB
            break;
          case 'adjustments':
            result = importAdjustmentsFromCSV(csvData);
            // TODO: Insert result into DB
            break;
          case 'catalogs':
            result = importCatalogFromCSV(csvData);
            // TODO: Insert result into DB
            break;
          case 'encounters':
            result = importEncountersFromCSV(csvData);
            // TODO: Insert result into DB
            setStatus(`Imported ${result.length} EPIC encounters from CSV.`);
            break;
          default:
            throw new Error('Unsupported data type');
        }
        if (dataType !== 'encounters') {
          setStatus(`Imported ${result.length} records for ${dataType}.`);
        }
      } catch (err: any) {
        setError(err.message || 'Import failed');
      }
    };
    reader.readAsText(file);
  };

  return (
    <div className="p-4 bg-gray-50 rounded shadow mb-6">
      <h3 className="text-lg font-semibold mb-2">Upload Data File</h3>
      <div className="mb-2">
        <label htmlFor="dataType" className="mr-2">Data Type:</label>
        <select
          id="dataType"
          value={dataType}
          onChange={e => setDataType(e.target.value)}
          className="border px-2 py-1 rounded"
        >
          {DATA_TYPES.map(dt => (
            <option key={dt.value} value={dt.value}>{dt.label}</option>
          ))}
        </select>
      </div>
      <input
        type="file"
        accept=".csv,.xlsx,application/vnd.openxmlformats-officedocument.spreadsheetml.sheet,application/pdf"
        onChange={handleFileUpload}
        className="mb-2"
        title="Select a CSV, XLSX, or PDF file to upload"
        placeholder="Choose file"
      />
      {status && <div className="text-green-600 mb-1">{status}</div>}
      {error && <div className="text-red-600 mb-1">{error}</div>}
    </div>
  );
};

export default DataFileUploader;
