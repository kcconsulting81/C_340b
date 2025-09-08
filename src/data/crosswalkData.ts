// Example interfaces
export interface CwSettings {
  key: string;
  value: string;
}

export interface CwIngestJob {
  id: string;
  createdAt: string;
  createdBy: string;
  epicRows: number;
  opaisEntityRows: number;
  opaisShipRows: number;
  macroRows: number;
  mcrRows: number;
  notes?: string;
}

// Example data arrays
export const cwSettings: CwSettings[] = [
  { key: 'mh_threshold', value: '0.90' },
  { key: 'mcr_threshold', value: '0.92' }
];

export const cwIngestJobs: CwIngestJob[] = [];

// Example functions
export function addCwIngestJob(job: CwIngestJob) {
  cwIngestJobs.push(job);
}

export function getSetting(key: string): string | undefined {
  return cwSettings.find(s => s.key === key)?.value;
}
  // Epic table model
  export interface CwEpic {
    jobId: string;
    departmentId: string;
    departmentName: string;
    revenueLocationId: string;
    revenueLocationName: string;
    status: string;
    hrsaIdentifier: string;
    addr1: string;
    city: string;
    state: string;
    zip: string;
    hbCostcenterName: string;
    hbCcCode: string;
    pbCcCode: string;
    billingType: string;
    adtType: string;
    addrNorm: string;
  }

  export const cwEpics: CwEpic[] = [];

  export function addCwEpic(epic: CwEpic) {
    cwEpics.push(epic);
  }