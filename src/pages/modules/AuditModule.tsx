import React, { useState } from "react";
import Papa from "papaparse";
import * as XLSX from "xlsx";
import { Card } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import DataTable from "@/components/common/DataTable";

const AUDIT_AREAS = [
  "Mount Carmel Health System",
  "Mount Carmel St. Ann's",
  "Mount Carmel Owned Retail",
  "Mount Carmel Owned Contract Pharmacy",
  "External Contract Pharmacy"
];

const SAMPLE_AUDITS = {
  "Mount Carmel Health System": [
    { id: 1, claim: "RX12345", status: "Pass", notes: "Valid 340B claim" },
    { id: 2, claim: "RX12346", status: "Fail", notes: "Missing provider NPI" },
  ],
  "Mount Carmel St. Ann's": [
    { id: 1, claim: "RX22345", status: "Pass", notes: "Valid 340B claim" },
  ],
  // ...other areas
};

interface AuditModuleProps {
  selectedArea: string;
  searchTerm: string;
  initialSitesData?: any[]; // Master Reference sites
  initialProvidersData?: any[]; // Master Reference providers
}

const AuditButtons: React.FC<{
  audits: any[];
  showAll: boolean;
  setSelectedAudit: (id: number) => void;
}> = ({ audits, showAll, setSelectedAudit }) => (
  <div className="mt-2 flex flex-wrap gap-2">
    {(showAll ? audits : audits.slice(0, 10)).map((audit, idx) => (
      <Button key={audit.id || idx} size="sm" variant="outline" onClick={() => setSelectedAudit(audit.id || idx)}>
        View {audit.claim || audit.Claim || audit.NDC || audit.id || idx}
      </Button>
    ))}
  </div>
);

const AuditModule: React.FC<AuditModuleProps> = ({ selectedArea, searchTerm, initialSitesData, initialProvidersData }) => {
  // State for review workflow
  const [reviewPairs, setReviewPairs] = useState<any[]>([]);
  const [approvedRemovals, setApprovedRemovals] = useState<Set<number>>(new Set());
  const audits = SAMPLE_AUDITS[selectedArea] || [];
  const [selectedAudit, setSelectedAudit] = useState<number|null>(null);
  const [claimsData, setClaimsData] = useState<any[]>([]);
  const handleRemoveClaims = () => {
    setClaimsData([]);
    setCleanedClaims([]);
    setAuditResults([]);
  };
  const [epicData, setEpicData] = useState<any[]>([]);
  const handleRemoveEpic = () => {
    setEpicData([]);
    setCleanedEpic([]);
  };
  const [cleanedClaims, setCleanedClaims] = useState<any[]>([]);
  const [cleanedEpic, setCleanedEpic] = useState<any[]>([]);
  const [showAllClaims, setShowAllClaims] = useState(false);
  const [showAllEpic, setShowAllEpic] = useState(false);
  const [auditResults, setAuditResults] = useState<any[]>([]);
  const [cleanSummary, setCleanSummary] = useState<string>("");
  const [sitesData, setSitesData] = useState<any[]>(initialSitesData || []);
  const handleRemoveSites = () => {
    setSitesData([]);
    localStorage.removeItem('sitesData');
  };
  const [providersData, setProvidersData] = useState<any[]>(initialProvidersData || []);
  const handleRemoveProviders = () => {
    setProvidersData([]);
    localStorage.removeItem('providersData');
  };

  React.useEffect(() => {
    const storedSites = localStorage.getItem('sitesData');
    const storedProviders = localStorage.getItem('providersData');
    if (storedSites) setSitesData(JSON.parse(storedSites));
    if (storedProviders) setProvidersData(JSON.parse(storedProviders));
  }, []);

  // Move handleFileUpload inside the AuditModule component so it can access state setters
  const handleFileUpload = (e: React.ChangeEvent<HTMLInputElement>, type: string) => {
    const file = e.target.files?.[0];
    if (!file) return;
    const ext = file.name.split('.').pop()?.toLowerCase();

    // Helper for master reference upload
  function handleMasterReferenceUpload(json: any[], refType: string) {
    if (refType === "sites") {
      setSitesData(json);
      localStorage.setItem('sitesData', JSON.stringify(json));
    } else {
      setProvidersData(json);
      localStorage.setItem('providersData', JSON.stringify(json));
    }
  }

    if (type === "claims" || type === "epic") {
      if (ext === "csv") {
        Papa.parse(file, {
          header: true,
          complete: (results) => {
            if (Array.isArray(results.data)) {
              if (type === "claims") setClaimsData(results.data.filter(row => Object.keys(row).length > 0));
              else setEpicData(results.data.filter(row => Object.keys(row).length > 0));
            }
          }
        });
      } else if (ext === "xls" || ext === "xlsx") {
        const reader = new FileReader();
        reader.onload = (evt) => {
          const data = new Uint8Array(evt.target?.result as ArrayBuffer);
          const workbook = XLSX.read(data, { type: "array" });
          const sheetName = workbook.SheetNames[0];
          const worksheet = workbook.Sheets[sheetName];
          const json = XLSX.utils.sheet_to_json(worksheet);
          if (type === "claims") setClaimsData(json);
          else setEpicData(json);
        };
        reader.readAsArrayBuffer(file);
      } else {
        alert("Unsupported file type. Please upload a CSV or Excel file.");
      }
    } else if (type === "sites" || type === "providers") {
      if (ext === "csv") {
        Papa.parse(file, {
          header: true,
          complete: (results) => {
            if (Array.isArray(results.data)) {
              handleMasterReferenceUpload(results.data.filter(row => Object.keys(row).length > 0), type);
            }
          }
        });
      } else if (ext === "xls" || ext === "xlsx") {
        const reader = new FileReader();
        reader.onload = (evt) => {
          const data = new Uint8Array(evt.target?.result as ArrayBuffer);
          const workbook = XLSX.read(data, { type: "array" });
          const sheetName = workbook.SheetNames[0];
          const worksheet = workbook.Sheets[sheetName];
          const json = XLSX.utils.sheet_to_json(worksheet);
          handleMasterReferenceUpload(json, type);
        };
        reader.readAsArrayBuffer(file);
      } else {
        alert("Unsupported file type. Please upload a CSV or Excel file.");
      }
    }
    e.target.value = "";
  };

  function cleanData() {
    // Remove only true credit/debit reversals for the exact same claim
    let removedForMatch = 0;
    let removedForZeroCost = 0;
    let removedForDuplicate = 0;
    let removedForReversal = 0;
    const claimMap = new Map();
    const isZeroCost = (row: any) => {
      const cost = Number(row.Cost || row.cost || row.Amount || row.amount || 0);
      return cost === 0;
    };
    const isReversal = (row: any) => {
      const type = (row.Type || row.type || "").toLowerCase();
      const debitCredit = (row.DebitCredit || row.debitCredit || "").toLowerCase();
      return type.includes("reversal") || debitCredit.includes("reversal") || debitCredit.includes("credit") || debitCredit.includes("debit");
    };
    // Build a unique key for each claim based on matching criteria (excluding quantity)
    const buildKey = (row: any) => {
      return [
        (row.Location || row.location || "").toLowerCase(),
        (row.DispenseTime || row.dispenseTime || row.Dispense_Date || row.dispense_date || ""),
        (row.NDC || row.ndc || row.Ndc || "").toLowerCase(),
        (row.Patient || row.patient || row.PatientID || row.patientId || "").toLowerCase(),
        (row.PrimaryInsurance || row.primaryInsurance || row.Primary_Insurance || row.primary_insurance || "").toLowerCase()
      ].join("|");
    };
    // First pass: collect all non-reversal claims
    claimsData.forEach(row => {
      if (!isZeroCost(row) && !isReversal(row)) {
        const key = buildKey(row);
        if (!claimMap.has(key)) claimMap.set(key, []);
        claimMap.get(key).push(row);
      }
    });
    // Second pass: filter out reversals/credits/debits that match a non-reversal claim
    const cleanedClaimsData = claimsData.filter(row => {
      if (isZeroCost(row)) {
        removedForZeroCost++;
        return false;
      }
      if (isReversal(row)) {
        const key = buildKey(row);
        if (claimMap.has(key)) {
          removedForReversal++;
          return false; // Remove reversal/credit/debit for exact same claim
        }
      }
      // If claim does not match all criteria, remove
      const hasAllFields = [
        row.Location || row.location,
        row.DispenseTime || row.dispenseTime || row.Dispense_Date || row.dispense_date,
        row.NDC || row.ndc || row.Ndc,
        row.Patient || row.patient || row.PatientID || row.patientId,
        row.Quantity || row.quantity || row.Qty || row.qty,
        row.PrimaryInsurance || row.primaryInsurance || row.Primary_Insurance || row.primary_insurance
      ].every(Boolean);
      if (!hasAllFields) {
        removedForMatch++;
        return false;
      }
      return true;
    });
    setCleanedClaims(cleanedClaimsData);
    setCleanSummary(`${removedForDuplicate} removed for duplicate, ${removedForReversal} removed for reversal/credit/debit, ${removedForZeroCost} removed for $0 cost, ${removedForMatch} removed for incomplete match. ${cleanedClaimsData.length} claims remain.`);
    const cleanedEpicData = epicData.filter(row => !isZeroCost(row) && !isReversal(row));
    setCleanedEpic(cleanedEpicData);
  }

  function runAudit() {
    // Audit: match LOCATION to site DEPARTMENT ABBREV, DOCTOR NPI to provider NPI, check TERMINATION DATE
    const claims = cleanedClaims.length ? cleanedClaims : claimsData;
    const results: any[] = [];
    claims.forEach((claim, idx) => {
      const location = claim.LOCATION || claim.Location || "";
      const doctorNpi = claim["DOCTOR NPI"] || claim.DoctorNPI || "";
      const claimDateStr = claim["CLAIM DATE"] || claim.ClaimDate || claim.Date || "";
      const claimDate = claimDateStr ? new Date(claimDateStr) : null;
      // Location match: first try DEPARTMENT ABBREV, then fallback to DEPARTMENT NAME
      const normalize = (val: any) => (val ? String(val).trim().toLowerCase() : "");
      const locationMatch = sitesData.some(site => {
        const deptAbbrev = site["DEPARTMENT ABBREV"] || site.DepartmentAbbrev || site.departmentAbbrev || "";
        const deptName = site["DEPARTMENT NAME"] || site.DepartmentName || site.departmentName || "";
        return (
          normalize(deptAbbrev) === normalize(location) ||
          normalize(deptName) === normalize(location)
        );
      });
      // Provider match
      const providerMatch = providersData.some(provider => {
        const npi = provider["NPI"] || provider.NPI || "";
        const termDateStr = provider["TERMINATION DATE"] || provider.TerminationDate || "";
        const termDate = termDateStr ? new Date(termDateStr) : null;
        // Match NPI and check termination date
        if (npi === doctorNpi) {
          if (!termDate || (claimDate && termDate > claimDate)) {
            return true;
          }
        }
        return false;
      });
      results.push({
        claimId: claim.id || idx,
        claim: claim.claim || claim.Claim || claim["CLAIM ID"] || claim.ClaimID || claim.ClaimId,
        location,
        locationMatch,
        doctorNpi,
        providerMatch,
      });
    });
    setAuditResults(results);
  }

  return (
    <div className="p-8 max-w-4xl mx-auto">
      <h1 className="text-3xl font-bold mb-6 text-yellow-700">Audit</h1>
      <div className="mb-4">Area: <span className="font-semibold">{selectedArea}</span></div>
      <div className="mb-4">Search: <span className="font-semibold">{searchTerm}</span></div>
      <Card className="mb-6 p-6 bg-yellow-50 border-yellow-200">
        <h2 className="text-xl font-semibold mb-2">Claims Audits</h2>
        <div className="mb-4 flex items-center gap-4">
          <label className="font-semibold">Upload Claims File:</label>
          <input type="file" accept=".csv,.xls,.xlsx" onChange={e => handleFileUpload(e, "claims")} title="Upload claims file" />
          <Button variant="destructive" onClick={handleRemoveClaims} className="ml-2">Remove Claims</Button>
          <Button variant="outline" onClick={cleanData} className="ml-4">Clean Data</Button>
          <Button variant="default" onClick={runAudit} className="ml-2">Run Audit</Button>
        </div>
        {cleanSummary && (
          <div className="mb-4 p-2 bg-white border rounded text-sm text-gray-700">{cleanSummary}</div>
        )}
        <DataTable
          rows={
            showAllClaims
              ? (cleanedClaims.length ? cleanedClaims : (claimsData.length ? claimsData : audits))
              : (cleanedClaims.length ? cleanedClaims.slice(0, 10) : (claimsData.length ? claimsData.slice(0, 10) : audits.slice(0, 10)))
          }
          columns={
            cleanedClaims.length
              ? Object.keys(cleanedClaims[0] || {})
              : claimsData.length
                ? Object.keys(claimsData[0] || {})
                : ["claim", "status", "notes"]
          }
        />
        {auditResults.length > 0 && (
          <div className="mt-6">
            <h3 className="font-bold mb-2">Audit Results</h3>
            <DataTable
              rows={auditResults.slice(0, 20)}
              columns={["claimId", "claim", "location", "locationMatch", "doctorNpi", "providerMatch"]}
            />
          </div>
        )}
        {(cleanedClaims.length > 10 || claimsData.length > 10 || audits.length > 10) && (
          <Button variant="outline" size="sm" className="mt-2" onClick={()=>setShowAllClaims(v=>!v)}>
            {showAllClaims ? "Show Less" : "Show All"}
          </Button>
        )}
        {reviewPairs.length > 0 && (
          <Card className="mb-6 p-6 bg-red-50 border-red-200">
            <h2 className="text-xl font-semibold mb-2 text-red-700">Review Suspected Positive/Negative Claim Pairs</h2>
            <DataTable
              rows={reviewPairs.map((pair, idx) => ({
                key: pair.key,
                positiveId: pair.positive._idx,
                negativeId: pair.negative._idx,
                positive: JSON.stringify(pair.positive),
                negative: JSON.stringify(pair.negative),
                action: (
                  <>
                    <Button
                      variant={approvedRemovals.has(pair.negative._idx) ? "default" : "outline"}
                      size="sm"
                      onClick={() => {
                        const newSet = new Set(approvedRemovals);
                        if (newSet.has(pair.negative._idx)) newSet.delete(pair.negative._idx);
                        else newSet.add(pair.negative._idx);
                        setApprovedRemovals(newSet);
                      }}
                    >{approvedRemovals.has(pair.negative._idx) ? "Keep" : "Approve Remove"}</Button>
                  </>
                )
              }))}
              columns={["key", "positive", "negative", "action"]}
            />
            <div className="mt-2 text-sm text-gray-700">Approve removal of flagged negative (reversal/credit/debit) claims. You can keep or remove each individually.</div>
          </Card>
        )}
        <AuditButtons
          audits={cleanedClaims.length ? cleanedClaims : (claimsData.length ? claimsData : audits)}
          showAll={showAllClaims}
          setSelectedAudit={setSelectedAudit}
        />
        {selectedAudit !== null && (
          <div className="mt-6 p-4 bg-white border rounded shadow">
            <h3 className="font-bold mb-2">Audit Details</h3>
            <div>Claim: {(cleanedClaims.length ? cleanedClaims : (claimsData.length ? claimsData : audits))[selectedAudit]?.claim || (cleanedClaims.length ? cleanedClaims : (claimsData.length ? claimsData : audits))[selectedAudit]?.Claim}</div>
            <div>Status: {(cleanedClaims.length ? cleanedClaims : (claimsData.length ? claimsData : audits))[selectedAudit]?.status || "N/A"}</div>
            <div>Notes: {(cleanedClaims.length ? cleanedClaims : (claimsData.length ? claimsData : audits))[selectedAudit]?.notes || "N/A"}</div>
            <Button className="mt-2" size="sm" variant="outline" onClick={()=>setSelectedAudit(null)}>Back</Button>
          </div>
        )}
      </Card>
      <Card className="mb-6 p-6 bg-yellow-50 border-yellow-200">
        <h2 className="text-xl font-semibold mb-2">Epic Drug Admin Report</h2>
        <div className="mb-4 flex items-center gap-4">
          <label className="font-semibold">Upload Epic Report:</label>
          <input type="file" accept=".csv,.xls,.xlsx" onChange={e => handleFileUpload(e, "epic")} title="Upload Epic drug admin report" />
          <Button variant="destructive" onClick={handleRemoveEpic} className="ml-2">Remove Epic</Button>
          <Button variant="outline" onClick={cleanData} className="ml-4">Clean Data</Button>
      <div style={{ position: 'absolute', top: 16, right: 24, zIndex: 10 }}>
        <div className="flex gap-2 items-center bg-gray-100 border border-gray-300 rounded px-2 py-1 shadow-sm text-xs">
          <span className="font-semibold">Master Reference:</span>
          <Button variant="destructive" size="sm" onClick={handleRemoveSites}>Remove Sites</Button>
          <Button variant="destructive" size="sm" onClick={handleRemoveProviders}>Remove Providers</Button>
        </div>
      </div>
        </div>
        <DataTable
          rows={
            showAllEpic
              ? (cleanedEpic.length ? cleanedEpic : epicData)
              : (cleanedEpic.length ? cleanedEpic.slice(0, 10) : epicData.slice(0, 10))
          }
          columns={cleanedEpic.length ? Object.keys(cleanedEpic[0]||{}) : Object.keys(epicData[0]||{})}
        />
        {(cleanedEpic.length > 10 || epicData.length > 10) && (
          <Button variant="outline" size="sm" className="mt-2" onClick={()=>setShowAllEpic(v=>!v)}>
            {showAllEpic ? "Show Less" : "Show All"}
          </Button>
        )}
      </Card>
      <Card className="mb-6 p-6 bg-yellow-50 border-yellow-200">
        <h2 className="text-xl font-semibold mb-2">Audit Insights & Recommendations</h2>
        <ul className="list-disc ml-6">
        </ul>
      </Card>
    </div>
  );
}

export default AuditModule