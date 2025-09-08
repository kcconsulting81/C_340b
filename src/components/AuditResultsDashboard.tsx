import React, { useState } from 'react';
import { importReceivablesFromCSV, Receivable } from '../importers/receivables';
import { importEncountersFromCSV, importEncountersFromXLSX, Encounter } from '../importers/encounters';
import { auditClaims } from '../lib/auditHelper';

type AuditResult = {
  claimId: string;
  eligible: boolean;
  reasons: string[];
};

const eligibleLocations = ['Main Hospital', 'Outpatient Clinic', 'Pharmacy A'];
const eligibleProviders = ['Dr. Smith', 'Dr. Jones', 'Dr. Lee'];

const AuditResultsDashboard: React.FC = () => {
  const [claims, setClaims] = useState<Receivable[]>([]);
  const [encounters, setEncounters] = useState<Encounter[]>([]);
  const [auditResults, setAuditResults] = useState<AuditResult[]>([]);
  const [claimsFile, setClaimsFile] = useState<File | null>(null);
  const [encountersFile, setEncountersFile] = useState<File | null>(null);

  const handleClaimsUpload = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    setClaimsFile(file || null);
    if (file) {
      const reader = new FileReader();
      reader.onload = (event) => {
        const csvData = event.target?.result as string;
        setClaims(importReceivablesFromCSV(csvData));
      };
      reader.readAsText(file);
    }
  };

  const handleEncountersUpload = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    setEncountersFile(file || null);
    if (file) {
      const ext = file.name.split('.').pop()?.toLowerCase();
      const reader = new FileReader();
      reader.onload = (event) => {
        if (ext === 'csv') {
          const csvData = event.target?.result as string;
          setEncounters(importEncountersFromCSV(csvData));
        } else if (ext === 'xlsx') {
          const arrayBuffer = event.target?.result as ArrayBuffer;
          setEncounters(importEncountersFromXLSX(arrayBuffer));
        }
      };
      if (ext === 'csv') reader.readAsText(file);
      else if (ext === 'xlsx') reader.readAsArrayBuffer(file);
    }
  };

  const handleAudit = () => {
    const results = auditClaims(claims, encounters, eligibleLocations, eligibleProviders);
    setAuditResults(results);
  };

  return (
    <div className="p-6 bg-white rounded shadow-md">
      <h2 className="text-2xl font-bold mb-4">Audit Results Dashboard</h2>
      <div className="mb-4">
        <label className="mr-2">Upload Claims (CSV):</label>
        <input type="file" accept=".csv" onChange={handleClaimsUpload} title="Select claims CSV file" placeholder="Choose claims file" />
      </div>
      <div className="mb-4">
        <label className="mr-2">Upload Encounters (CSV/XLSX):</label>
        <input type="file" accept=".csv,.xlsx" onChange={handleEncountersUpload} title="Select encounters CSV or XLSX file" placeholder="Choose encounters file" />
      </div>
      <button className="px-4 py-2 bg-blue-600 text-white rounded" onClick={handleAudit} disabled={!claims.length || !encounters.length}>
        Run Audit
      </button>
      {auditResults.length > 0 && (
        <table className="min-w-full table-auto border mt-6">
          <thead>
            <tr>
              <th className="border px-2 py-1">Claim ID</th>
              <th className="border px-2 py-1">Eligible</th>
              <th className="border px-2 py-1">Reasons</th>
            </tr>
          </thead>
          <tbody>
            {auditResults.map((res: any) => (
              <tr key={res.claimId}>
                <td className="border px-2 py-1">{res.claimId}</td>
                <td className="border px-2 py-1">{res.eligible ? 'Yes' : 'No'}</td>
                <td className="border px-2 py-1">{res.reasons.join(', ')}</td>
              </tr>
            ))}
          </tbody>
        </table>
      )}
    </div>
  );
};

export default AuditResultsDashboard;
