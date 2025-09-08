// Importer for EPIC patient encounter data (CSV/XLSX) for contract pharmacy audit
import * as XLSX from 'xlsx';

export type Encounter = {
  id: string;
  patientId: string;
  encounterDate: string;
  location: string;
  provider: string;
  insurance: string;
  prescriptionId: string;
  pdfPath?: string;
};

// Parse CSV data into encounters
export function importEncountersFromCSV(csvData: string): Encounter[] {
  const lines = csvData.trim().split('\n');
  const header = lines[0].split(',');
  return lines.slice(1).map(line => {
    const cols = line.split(',');
    return {
      id: cols[0],
      patientId: cols[1],
      encounterDate: cols[2],
      location: cols[3],
      provider: cols[4],
      insurance: cols[5],
      prescriptionId: cols[6],
    };
  });
}

// Parse XLSX data into encounters
export function importEncountersFromXLSX(arrayBuffer: ArrayBuffer): Encounter[] {
  const workbook = XLSX.read(arrayBuffer, { type: 'array' });
  const sheetName = workbook.SheetNames[0];
  const sheet = workbook.Sheets[sheetName];
  const json: any[] = XLSX.utils.sheet_to_json(sheet, { header: 1 });
  const header = json[0];
  return json.slice(1).map(row => {
    return {
      id: row[0],
      patientId: row[1],
      encounterDate: row[2],
      location: row[3],
      provider: row[4],
      insurance: row[5],
      prescriptionId: row[6],
    };
  });
}

// Example usage:
// const encounters = importEncountersFromCSV(csvString);
// const encounters = importEncountersFromXLSX(arrayBuffer);
