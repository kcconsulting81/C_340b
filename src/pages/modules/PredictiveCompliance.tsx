import React, { useEffect, useState, useMemo } from 'react';
import { Card } from '@/components/ui/card';
import { Button } from '@/components/ui/button';
import { Badge } from '@/components/ui/badge';
import { ScrollArea } from '@/components/ui/scroll-area';
import { loadPnp, saveSection } from '@/services/policy/pnpStore';
import localforage from 'localforage';

interface Recommendation {
  id: string;
  type: string; // Patient Definition Update, Medicaid Carve, Contract Pharmacy, Registration
  target_section?: string;
  recommendation: string;
  severity: 'low'|'moderate'|'high';
  rationale: string;
  actionable: boolean;
  suggested_text?: string;
  confidence: number; // 0-100
  applied?: boolean;
  ignored?: boolean;
  createdAt: string;
  appliedAt?: string;
  ignoredAt?: string;
  engineVersion?: number; // for migration / invalidation
}

interface DeptProfile { department_name: string; rev_location_code?: string; eligibility_type?: string; registered_in_opais?: boolean; eligible_in_epic?: boolean; actions?: string[]; }

async function loadEligibilityProfiles(): Promise<DeptProfile[]> {
  try { const raw = await localforage.getItem<any>('eligibility_profiles_cache'); return raw||[]; } catch { return []; }
}

const REC_CACHE_KEY = 'predictive_recommendations_cache';
const ENGINE_VERSION = 2;
async function loadCachedRecs(): Promise<Recommendation[]> {
  try {
    const r = await localforage.getItem<any>(REC_CACHE_KEY);
    return r || [];
  } catch (error) { return []; }
}
async function saveCachedRecs(recs: Recommendation[]) { try { await localforage.setItem(REC_CACHE_KEY, recs); } catch {/* ignore */} }

function migrateCached(recs: Recommendation[]): Recommendation[] {
  let changed = false;
  const migrated = recs.map(r => {
    let target = r.target_section;
    if (target === 'patient-definition-diversion') {
      // split into new granular keys based on type
      target = r.type === 'Diversion Risk' ? 'diversion-prevention' : 'patient-definition';
      changed = true;
    }
    if (target === 'annual-recertification-breach') {
      if (/breach/i.test(r.recommendation) || /breach/i.test(r.type)) target = 'breach-reporting'; else target = 'annual-recertification';
      changed = true;
    }
    if (target === 'medicaid-duplicate-discount') {
      // differentiate carve status vs duplicate discount prevention
      if (/carve\s*out|carve\s*status/i.test(r.recommendation) || /carve/i.test(r.type)) target = 'medicaid-carve-status'; else target = 'duplicate-discount-prevention';
      changed = true;
    }
    return { ...r, target_section: target, engineVersion: r.engineVersion || 1 };
  });
  if (changed) saveCachedRecs(migrated);
  return migrated;
}

function uuid() { return 'rc_'+Math.random().toString(36).slice(2,10); }

export default function PredictiveCompliance() {
  const [profiles, setProfiles] = useState<DeptProfile[]>([]);
  const [recs, setRecs] = useState<Recommendation[]>([]);
  const [filterType, setFilterType] = useState<string>('all');
  const [filterSeverity, setFilterSeverity] = useState<string>('all');
  const [generating, setGenerating] = useState(false);
  const [docVersion, setDocVersion] = useState<number|undefined>();

  useEffect(() => { (async () => {
    setProfiles(await loadEligibilityProfiles());
    const doc = await loadPnp();
    setDocVersion(doc.version);
    const cached = await loadCachedRecs();
    if (cached.length) {
      const migrated = migrateCached(cached);
      const needsRegen = migrated.some(r => !r.engineVersion || r.engineVersion < ENGINE_VERSION);
      if (needsRegen) {
        await generateRecommendations(doc, true);
      } else {
        setRecs(migrated);
      }
    } else {
      await generateRecommendations(doc, true);
    }
  })(); }, []);

  async function generateRecommendations(doc: any, overwriteCache = false) {
    setGenerating(true);
    try {
      const out: Recommendation[] = [];
      const createdAt = new Date().toISOString();
      // Example logic rules (expanded)
      for (const p of profiles) {
        if (p.eligibility_type === 'written-only' && p.eligible_in_epic && !p.registered_in_opais) {
          out.push({ id: uuid(), type: 'Patient Definition Update', target_section: 'patient-definition', recommendation: `Clarify central prescribing model for ${p.department_name}`, severity: 'moderate', rationale: 'Written-only department not registered in OPAIS may rely on central prescribers at encounter sites.', actionable: true, suggested_text: 'Eligible patients include those with prescriptions written by CE-affiliated providers under a central prescribing model, with encounters documented at eligible sites.', confidence: 72, createdAt, engineVersion: ENGINE_VERSION });
        }
        if (p.eligibility_type === 'written-only') {
          out.push({ id: uuid(), type: 'Diversion Risk', target_section: 'diversion-prevention', recommendation: `Check diversion risk for written-only site ${p.department_name}`, severity: 'high', rationale: 'Written-only locations without encounter linkage can create ambiguity in patient definition.', actionable: false, confidence: 65, createdAt, engineVersion: ENGINE_VERSION });
        }
        if (p.eligibility_type === 'encounter-only') {
          out.push({ id: uuid(), type: 'Patient Definition Update', target_section: 'patient-definition', recommendation: `Affirm encounter-only eligibility for ${p.department_name}`, severity: 'low', rationale: 'Encounter-only location with central prescribing indicates compliant cross-site prescribing.', actionable: true, suggested_text: 'This policy recognizes encounter-only sites where prescribing occurs centrally; patient eligibility confirmed via documentation linkage.', confidence: 80, createdAt, engineVersion: ENGINE_VERSION });
        }
        if (p.eligibility_type === 'both') {
          out.push({ id: uuid(), type: 'Patient Definition Update', target_section: 'patient-definition', recommendation: `Document dual written + encounter model for ${p.department_name}`, severity: 'low', rationale: 'Both modalities present — policy should describe reconciliation between prescriber location and encounter documentation.', actionable: true, suggested_text: 'This site operates under dual written and encounter eligibility; processes ensure encounter documentation validates written orders.', confidence: 68, createdAt, engineVersion: ENGINE_VERSION });
        }
        if (p.eligibility_type === 'neither' && (p.eligible_in_epic || p.registered_in_opais)) {
          out.push({ id: uuid(), type: 'Patient Definition Update', target_section: 'patient-definition', recommendation: `Review eligibility classification for ${p.department_name}`, severity: 'moderate', rationale: 'Site appears in a source system but no written or encounter flags were detected.', actionable: true, suggested_text: 'Review site eligibility classification. Add documentation clarifying encounter or prescribing flows, or remove from active list.', confidence: 55, createdAt, engineVersion: ENGINE_VERSION });
        }
        if (p.registered_in_opais && !p.eligible_in_epic) {
          out.push({ id: uuid(), type: 'Registration', target_section: 'site-eligibility', recommendation: `Validate OPAIS registration for ${p.department_name} (no EHR presence)`, severity: 'moderate', rationale: 'Registered site missing in primary EHR feed may be inactive or misaligned.', actionable: true, suggested_text: 'Review OPAIS child site list vs active encounter feeds; retire or update inactive registrations.', confidence: 62, createdAt, engineVersion: ENGINE_VERSION });
        }
      }
      // Pull MCR cost report context
      const mcr = doc.mcr;
      if (mcr?.worksheetA) {
        for (const row of mcr.worksheetA) {
          if (row.locationCode && !profiles.find(p=> p.rev_location_code === row.locationCode)) {
            out.push({ id: uuid(), type: 'Registration', target_section: 'site-eligibility', recommendation: `Cost report cost center ${row.locationCode} missing from eligibility profiles`, severity: 'moderate', rationale: 'Appears on cost report but not in eligibility profile list.', actionable: true, suggested_text: 'Add cost center to eligibility tracking or document exclusion rationale in Site Eligibility section.', confidence: 60, createdAt, engineVersion: ENGINE_VERSION });
          }
        }
      }
      // Medicaid carve hints (placeholder - would require claims data in future)
      if (doc.profile?.medicaidBilling) {
        if (!doc.profile.carveIn) {
          out.push({ id: uuid(), type: 'Medicaid Carve', target_section: 'medicaid-carve-status', recommendation: 'Verify carve-out logic matches MEF declarations', severity: 'high', rationale: 'Entity bills Medicaid but profile indicates carve-out; strict controls needed to prevent duplicate discounts.', actionable: true, suggested_text: 'The entity carves out Medicaid claims; systems exclude Medicaid program claims before 340B accumulation and flag any exceptions for manual review.', confidence: 74, createdAt, engineVersion: ENGINE_VERSION });
        } else if (!doc.profile.medicaidMethod) {
          out.push({ id: uuid(), type: 'Medicaid Carve', target_section: 'duplicate-discount-prevention', recommendation: 'Define Medicaid claim identification method', severity: 'moderate', rationale: 'Carve-in requires documented method (NPI, site or combination) to identify 340B Medicaid claims.', actionable: true, suggested_text: 'Medicaid duplicate discount prevention uses a combination of billing NPI and site identifiers to ensure accurate 340B claim tagging.', confidence: 70, createdAt, engineVersion: ENGINE_VERSION });
        }
      }
      // Annual recertification / breach reporting heuristics (simple length check)
      const recertSec = doc.sections?.find((s:any)=> s.key==='annual-recertification');
      const breachSec = doc.sections?.find((s:any)=> s.key==='breach-reporting');
      const normalize = (t:string)=> (t||'').replace(/\/\*.*?\*\//g,'').trim();
      if (recertSec && normalize(recertSec.content).length < 120) {
        out.push({ id: uuid(), type: 'Annual Recertification', target_section: 'annual-recertification', recommendation: 'Expand annual recertification procedure details', severity: 'low', rationale: 'Section appears minimal; auditors expect defined pre-certification validation steps.', actionable: true, suggested_text: 'Prior to recertification the Responsible Officer validates: (1) OPAIS child sites vs cost report, (2) Contract pharmacy list accuracy, (3) Provider roster alignment, (4) Carve status declarations and MEF NPI/site accuracy.', confidence: 58, createdAt, engineVersion: ENGINE_VERSION });
      }
      if (breachSec && normalize(breachSec.content).length < 120) {
        out.push({ id: uuid(), type: 'Breach Reporting', target_section: 'breach-reporting', recommendation: 'Clarify material breach definition & escalation timeline', severity: 'moderate', rationale: 'Robust definition and timeline mitigate reporting delays.', actionable: true, suggested_text: 'A material breach includes systemic diversion, duplicate discounts, or GPO prohibition violations exceeding defined thresholds. Discovery triggers internal notification within 1 business day; initial HRSA disclosure within 5 business days with corrective action plan outline.', confidence: 61, createdAt, engineVersion: ENGINE_VERSION });
      }
      setRecs(out);
      if (overwriteCache) await saveCachedRecs(out);
    } finally { setGenerating(false); }
  }

  const filtered = useMemo(() => recs.filter(r => (filterType==='all'|| r.type===filterType) && (filterSeverity==='all'|| r.severity===filterSeverity) && !r.ignored), [recs, filterType, filterSeverity]);

  async function apply(rec: Recommendation) {
    if (!rec.target_section || !rec.suggested_text) return;
    const doc = await loadPnp();
    const sec = doc.sections.find((s:any)=> s.key === rec.target_section);
    if (sec) {
      const newContent = sec.content + '\n\n// Recommendation Applied: '+ rec.recommendation +'\n'+ rec.suggested_text;
      await saveSection(sec.key, newContent, {});
      setRecs(prev => {
        const updated = prev.map(x=> x.id===rec.id? { ...x, applied: true, appliedAt: new Date().toISOString() }: x);
        saveCachedRecs(updated);
        return updated;
      });
    }
  }
  function ignore(rec: Recommendation) {
    setRecs(prev => {
      const updated = prev.map(x=> x.id===rec.id? { ...x, ignored: true, ignoredAt: new Date().toISOString() }: x);
      saveCachedRecs(updated);
      return updated;
    });
  }

  function exportCsv() {
    if (!recs.length) return;
    const rows = recs.map(r => ({ id: r.id, type: r.type, severity: r.severity, recommendation: r.recommendation, rationale: r.rationale, actionable: r.actionable, confidence: r.confidence, applied: r.applied||false, ignored: r.ignored||false, createdAt: r.createdAt, appliedAt: r.appliedAt||'', ignoredAt: r.ignoredAt||'', target_section: r.target_section||'', suggested_text: (r.suggested_text||'').replace(/\n/g,'\\n') }));
    const header = Object.keys(rows[0]).join(',');
    const body = rows.map(r => Object.values(r).map(v => '"'+(String(v).replace(/"/g,'""'))+'"').join(',')).join('\n');
    const csv = header+'\n'+body;
    const blob = new Blob([csv], { type: 'text/csv' });
    const url = URL.createObjectURL(blob); const a = document.createElement('a'); a.href = url; a.download = 'predictive_recommendations.csv'; a.click(); URL.revokeObjectURL(url);
  }

  function deepLink(rec: Recommendation) {
    if (!rec.target_section) return;
    // store target in session storage so PoliciesProcedures can scroll/open (lightweight bus)
    sessionStorage.setItem('open_section_key', rec.target_section);
    window.open('/modules/policies-procedures#'+rec.target_section, '_blank');
  }

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap gap-3 items-center">
        <h2 className="text-lg font-semibold tracking-tight">Predictive Compliance {generating && <span className="text-[10px] opacity-60">(generating…)</span>}</h2>
        <div className="flex gap-2 items-center text-xs">
          <span>Type:</span>
          <select aria-label="Filter by type" value={filterType} onChange={e=> setFilterType(e.target.value)} className="border rounded px-1 py-0.5 text-xs">
            <option value="all">All</option>
            <option value="Patient Definition Update">Patient Definition</option>
            <option value="Diversion Risk">Diversion Risk</option>
            <option value="Medicaid Carve">Medicaid Carve</option>
            <option value="Contract Pharmacy">Contract Pharmacy</option>
            <option value="Registration">Registration</option>
          </select>
          <span>Severity:</span>
          <select aria-label="Filter by severity" value={filterSeverity} onChange={e=> setFilterSeverity(e.target.value)} className="border rounded px-1 py-0.5 text-xs">
            <option value="all">All</option>
            <option value="low">Low</option>
            <option value="moderate">Moderate</option>
            <option value="high">High</option>
          </select>
          <button onClick={async ()=> { const d = await loadPnp(); setDocVersion(d.version); await generateRecommendations(d, true); }} className="border rounded px-2 py-0.5 bg-background hover:bg-muted">Regenerate</button>
          <button onClick={exportCsv} disabled={!recs.length} className="border rounded px-2 py-0.5 bg-background hover:bg-muted">Export CSV</button>
        </div>
      </div>
      <Card className="p-4 space-y-3 text-sm">
  <div className="flex justify-between text-xs"><span>{filtered.length} recommendations (doc v{docVersion})</span><Button size="sm" variant="outline" onClick={async ()=> { const d = await loadPnp(); setDocVersion(d.version); await generateRecommendations(d, true); }}>Refresh</Button></div>
        <ScrollArea className="max-h-[65vh] pr-2">
          <div className="space-y-3">
            {filtered.map(r => (
              <Card key={r.id} className={`p-3 space-y-2 border ${r.applied? 'opacity-60':''}`}>
                <div className="flex flex-wrap gap-2 items-center text-xs">
                  <Badge variant={r.severity==='high'? 'destructive': r.severity==='moderate'? 'default':'secondary'}>{r.type}</Badge>
                  <Badge variant="outline">{r.severity}</Badge>
                  <Badge variant="outline">{r.confidence}%</Badge>
                  {r.applied && <Badge variant="outline">Applied</Badge>}
                  {r.ignored && <Badge variant="outline">Ignored</Badge>}
                  {r.target_section && <Badge variant="outline" className="cursor-pointer" onClick={()=> deepLink(r)}>Open Section</Badge>}
                </div>
                <div className="text-sm font-medium">{r.recommendation}</div>
                <div className="text-[11px] opacity-70">{r.rationale}</div>
                {r.suggested_text && <pre className="text-[10px] bg-muted/40 p-2 rounded whitespace-pre-wrap leading-relaxed">{r.suggested_text}</pre>}
                <div className="flex gap-2 flex-wrap text-xs">
                  {r.actionable && !r.applied && <Button size="sm" onClick={()=> apply(r)}>Apply</Button>}
                  {!r.applied && !r.ignored && <Button size="sm" variant="outline" onClick={()=> ignore(r)}>Ignore</Button>}
                </div>
              </Card>
            ))}
            {!filtered.length && <div className="text-xs opacity-60">No recommendations match filters.</div>}
          </div>
        </ScrollArea>
      </Card>
    </div>
  );
}
