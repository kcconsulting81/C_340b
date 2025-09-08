// Crosswalk related shared TypeScript types
export type StatusTag =
  | 'eligible_registered_candidate'
  | 'eligible_needs_registration_candidate'
  | 'registered_not_active_epic'
  | 'review';

export interface EpicRow {
  REVENUE_LOCATION_ID: string; REVENUE_LOCATION_NAME: string;
  DEPARTMENT_ID: string; DEPARMENT_NAME: string; DEPARTMENT_STATUS: string;
  DEPARTMENT_340BHRSA_IDENTIFIERS: string; DEPARTMENT_ADDRESS: string; DEPARTMENT_CITY: string; DEPARTMENT_STATE_ABBR: string; DEPARTMENTZIPCODE: string;
  HB_COSTCENTER_NAMES: string; HB_PEOPLESOFT_COSTCENTERCODES: string; PB_PEOPLESOFT_COSTCENTERCODES: string;
  DEPARTMENT_BILLING_TYPE: string; DEPARTMENT_ADTUNITTYPE: string;
}

export interface OpaisEntityRow {
  '340B ID': string; 'Organization Status': string; Participating: string; 'Entity Name': string; 'Address 1': string; City: string; State: string; Zip: string;
}
export interface OpaisShipRow {
  '340B ID': string; 'Shipping Organization': string; 'Address 1': string; City: string; State: string; Zip: string;
}
export interface MacroRow { Written_Location: string; Pharm_Name: string; Pharmacy_Active: string; Eligible_Locations_Active: string; }
export interface McrRow { Line: string; 'Line Description': string; Dept: string; 'Dept Desc': string; }

export interface CrosswalkRow {
  job_id: string;
  department_id: string;
  department_name: string;
  revenue_location_id: string;
  revenue_location_name: string;
  status: string;
  hrsa_identifier: string;
  addr1: string; city: string; state: string; zip: string;
  opais_id?: string; opais_org_name?: string;
  macro_written_location?: string; macro_pharm_name?: string; mh_match_score?: number;
  mcr_match_name?: string; mcr_match_score?: number;
  hb_costcenter_name?: string; hb_cc_code?: string; pb_cc_code?: string;
  billing_type?: string; adt_type?: string;
  status_tag: StatusTag;
  last_updated: string;
}
