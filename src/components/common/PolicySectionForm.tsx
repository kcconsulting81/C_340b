import React from 'react';
import { Input } from '@/components/ui/input';
import { Textarea } from '@/components/ui/textarea';
import { Switch } from '@/components/ui/switch';
import { Button } from '@/components/ui/button';
import { Checkbox } from '@/components/ui/checkbox';

// Shape is loose; upstream page passes and consumes
export interface PolicySectionFormProps {
  sectionKey: string;
  data: any;
  onChange: (data: any) => void;
  disabled?: boolean;
}

// Utility helper to update nested path (dot notation)
function updatePath(obj: any, path: string, value: any) {
  const segs = path.split('.');
  let cur = obj;
  for (let i=0;i<segs.length-1;i++) { const k = segs[i]; if (typeof cur[k] !== 'object' || cur[k] === null) cur[k] = {}; cur = cur[k]; }
  cur[segs[segs.length-1]] = value;
  return { ...obj };
}

const boolCriteria = [
  { key: 'criteria.relationshipExists', label: 'Provider / patient relationship documented' },
  { key: 'criteria.serviceWithinScope', label: 'Service within CE scope' },
  { key: 'criteria.outpatientEncounter', label: 'Outpatient encounter confirmed' },
  { key: 'criteria.recordOfCareExists', label: 'Record of care maintained' },
];

export const PolicySectionForm: React.FC<PolicySectionFormProps> = ({ sectionKey, data, onChange, disabled }) => {
  // Render minimal controls for required compliance fields per section.
  switch (sectionKey) {
    case 'entity-eligibility':
      return (
        <div className="grid md:grid-cols-3 gap-4 text-xs">
          <div className="space-y-1">
            <label className="font-medium">Ownership Structure</label>
            <select aria-label="Ownership Structure" className="h-8 bg-background border rounded px-2" disabled={disabled} value={data.ownershipStructure || ''} onChange={e=> onChange({ ...data, ownershipStructure: e.target.value || undefined })}>
              <option value="">(select)</option>
              <option value="government-owned">Government-owned</option>
              <option value="nonprofit-contract">Nonprofit / Contract</option>
              <option value="public-corp">Public Corporation</option>
              <option value="other">Other</option>
            </select>
          </div>
          <div className="space-y-1">
            <label className="font-medium flex items-center gap-1">DSH %</label>
            <Input type="number" disabled={disabled} value={data.dshPercentage ?? ''} onChange={e=> onChange({ ...data, dshPercentage: e.target.value === '' ? undefined : Number(e.target.value) })} className="h-8" placeholder="e.g. 13.24" />
          </div>
          <div className="space-y-1">
            <label className="font-medium">Cost Report Year</label>
            <Input type="number" disabled={disabled} value={data.costReportYear ?? ''} onChange={e=> onChange({ ...data, costReportYear: e.target.value === '' ? undefined : Number(e.target.value) })} className="h-8" placeholder="YYYY" />
          </div>
        </div>
      );
    case 'site-provider-eligibility':
      return (
        <div className="space-y-2 text-xs">
          <label className="font-medium">Sites (JSON quick edit)</label>
          <Textarea disabled={disabled} className="font-mono text-[10px]" rows={4} value={JSON.stringify(data.sites || [], null, 2)} onChange={e=> {
            try { const v = JSON.parse(e.target.value); onChange({ ...data, sites: Array.isArray(v) ? v : [] }); } catch { /* ignore */ }
          }} />
          <div className="text-[10px] opacity-60">Provide array of {'{'}id,mcrLine,costCenter,ehrLocationCode,category{'}'}</div>
        </div>
      );
    case 'provider-eligibility':
      return (
        <div className="space-y-2 text-xs">
          <label className="font-medium">Providers (JSON quick edit)</label>
          <Textarea disabled={disabled} className="font-mono text-[10px]" rows={4} value={JSON.stringify(data.providers || [], null, 2)} onChange={e=> { try { const v = JSON.parse(e.target.value); onChange({ ...data, providers: Array.isArray(v)? v: [] }); } catch {} }} />
        </div>
      );
    case 'patient-definition-diversion':
      return (
        <div className="grid gap-2 text-xs">
          {boolCriteria.map(c => {
            const val = c.key.split('.').reduce((acc:any,k)=>acc?.[k], data) || false;
            return (
              <label key={c.key} className="flex items-center gap-2">
                <Checkbox checked={!!val} disabled={disabled} onCheckedChange={v=> {
                  const updated = updatePath({ ...(data||{}) }, c.key, !!v);
                  onChange(updated);
                }} />
                <span>{c.label}</span>
              </label>
            );
          })}
        </div>
      );
    case 'covered-outpatient-drug':
      return (
        <div className="space-y-2 text-xs">
          <label className="font-medium flex items-center gap-2">Excluded NDCs (comma separated)</label>
          <Input disabled={disabled} value={(data.excludedNDCs || []).join(',')} onChange={e=> onChange({ ...data, excludedNDCs: e.target.value.split(',').map(s=>s.trim()).filter(Boolean) })} />
          <Textarea disabled={disabled} placeholder="Documentation notes" value={data.documentationNotes||''} onChange={e=> onChange({ ...data, documentationNotes: e.target.value })} className="text-[11px]" />
        </div>
      );
    case 'purchasing-inventory-gpo':
      return (
        <div className="grid md:grid-cols-2 gap-4 text-xs">
          <div className="space-y-1">
            <label className="font-medium">Inventory Model</label>
            <select aria-label="Inventory Model" className="h-8 bg-background border rounded px-2" disabled={disabled} value={data.inventoryModel || ''} onChange={e=> onChange({ ...data, inventoryModel: e.target.value || undefined })}>
              <option value="">(select)</option>
              <option value="virtual">Virtual</option>
              <option value="physical">Physical</option>
              <option value="hybrid">Hybrid</option>
            </select>
          </div>
          <div className="space-y-1">
            <label className="font-medium">Account Tagging Process</label>
            <Input disabled={disabled} value={data.accountTaggingProcess || ''} onChange={e=> onChange({ ...data, accountTaggingProcess: e.target.value })} />
          </div>
        </div>
      );
    case 'contract-pharmacy-oversight':
      return (
        <div className="space-y-2 text-xs">
          <label className="font-medium">Reconciliation Process</label>
          <Textarea disabled={disabled} value={data.reconciliationProcess||''} onChange={e=> onChange({ ...data, reconciliationProcess: e.target.value })} />
          <label className="font-medium">Audit Logs (JSON quick edit)</label>
          <Textarea disabled={disabled} className="font-mono text-[10px]" rows={4} value={JSON.stringify(data.auditLogs || [], null, 2)} onChange={e=> { try { const v = JSON.parse(e.target.value); onChange({ ...data, auditLogs: Array.isArray(v)? v: [] }); } catch {} }} />
        </div>
      );
    case 'pricing-verification':
      return (
        <div className="grid md:grid-cols-2 gap-4 text-xs">
          <div className="space-y-1">
            <label className="font-medium">Apexus Integration</label>
            <select aria-label="Apexus Integration" className="h-8 bg-background border rounded px-2" disabled={disabled} value={data.apexusIntegration || ''} onChange={e=> onChange({ ...data, apexusIntegration: e.target.value || undefined })}>
              <option value="">(select)</option>
              <option value="none">None</option>
              <option value="manual">Manual</option>
              <option value="api">API</option>
            </select>
          </div>
          <div className="space-y-1">
            <label className="font-medium">OPAIS Check Process</label>
            <Input disabled={disabled} value={data.opaisCheckProcess || ''} onChange={e=> onChange({ ...data, opaisCheckProcess: e.target.value })} />
          </div>
        </div>
      );
    case 'medicaid-duplicate-discount':
      return (
        <div className="space-y-2 text-xs">
          <label className="font-medium">Billing Methods</label>
          <Textarea disabled={disabled} value={data.billingMethods||''} onChange={e=> onChange({ ...data, billingMethods: e.target.value })} />
          <label className="font-medium">Carve Decisions (JSON quick edit)</label>
          <Textarea disabled={disabled} className="font-mono text-[10px]" rows={4} value={JSON.stringify(data.carveDecisions || [], null, 2)} onChange={e=> { try { const v = JSON.parse(e.target.value); onChange({ ...data, carveDecisions: Array.isArray(v)? v: [] }); } catch {} }} />
        </div>
      );
    case 'audits-internal-external':
      return (
        <div className="space-y-2 text-xs">
          <label className="font-medium">Internal Audits (JSON quick edit)</label>
          <Textarea disabled={disabled} className="font-mono text-[10px]" rows={4} value={JSON.stringify(data.internalAudits || [], null, 2)} onChange={e=> { try { const v = JSON.parse(e.target.value); onChange({ ...data, internalAudits: Array.isArray(v)? v: [] }); } catch {} }} />
        </div>
      );
    case 'annual-recertification-breach':
      return (
        <div className="grid md:grid-cols-2 gap-4 text-xs">
          <div className="space-y-1">
            <label className="font-medium">Recertification Deadline</label>
            <Input type="date" disabled={disabled} value={data.recertDeadline || ''} onChange={e=> onChange({ ...data, recertDeadline: e.target.value || undefined })} />
          </div>
          <div className="space-y-1">
            <label className="font-medium">Threshold Definition</label>
            <Input disabled={disabled} value={data.thresholdsDefinition || ''} onChange={e=> onChange({ ...data, thresholdsDefinition: e.target.value })} />
          </div>
        </div>
      );
    case 'emergency-preparedness':
      return (
        <div className="grid md:grid-cols-2 gap-4 text-xs">
          <div className="space-y-1">
            <label className="font-medium">Status</label>
            <select aria-label="Emergency Preparedness Status" className="h-8 bg-background border rounded px-2" disabled={disabled} value={data.status || ''} onChange={e=> onChange({ ...data, status: e.target.value || undefined })}>
              <option value="">(select)</option>
              <option value="active">Active</option>
              <option value="suspended">Suspended</option>
            </select>
          </div>
          <div className="space-y-1">
            <label className="font-medium">Temp Sites (JSON quick edit)</label>
            <Textarea disabled={disabled} className="font-mono text-[10px]" rows={4} value={JSON.stringify(data.tempSites || [], null, 2)} onChange={e=> { try { const v = JSON.parse(e.target.value); onChange({ ...data, tempSites: Array.isArray(v)? v: [] }); } catch {} }} />
          </div>
        </div>
      );
    default:
      return <div className="text-[10px] opacity-60">No structured form defined.</div>;
  }
};

export default PolicySectionForm;
