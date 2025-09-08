import React, { useState, useEffect } from 'react';
import { Card } from '@/components/ui/card';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Badge } from '@/components/ui/badge';
import { Tabs, TabsList, TabsTrigger, TabsContent } from '@/components/ui/tabs';
import { ScrollArea } from '@/components/ui/scroll-area';
import Papa from 'papaparse';
import localforage from 'localforage';

interface DeptProfile {
  department_name: string;
  rev_location_code?: string;
  registered_in_opais: boolean;
  eligible_in_epic: boolean;
  macro_helix_status?: string;
  eligibility_type: 'written-only'|'encounter-only'|'both'|'neither';
  actions: string[];
  matching_score: number; // 0..100
  sourceMatches?: { epic?: boolean; opais?: boolean; macro?: boolean };
  writtenFlag?: boolean; encounterFlag?: boolean;
  addressMismatch?: boolean;
}

function scoreMatch(fields: Array<[any,any]>) {
  let score = 0; let total = 0;
  fields.forEach(([a,b]) => { if (a!==undefined && b!==undefined) { total++; if ((a+'').trim().toLowerCase() === (b+'').trim().toLowerCase()) score++; }});
  return total? Math.round((score/total)*100): 0;
}

const EligibilityProfiler: React.FC = () => {
  const [epicFile, setEpicFile] = useState<File|undefined>();
  const [opaisFile, setOpaisFile] = useState<File|undefined>();
  const [macroFile, setMacroFile] = useState<File|undefined>();
  const [profiles, setProfiles] = useState<DeptProfile[]>([]);
  const [filter, setFilter] = useState<string>('all');
  const [loadingSaved, setLoadingSaved] = useState<boolean>(true);

  useEffect(() => {
    (async () => {
      try {
        const cached = await localforage.getItem<any>('eligibility_profiles_cache');
        if (cached && Array.isArray(cached)) setProfiles(cached);
      } finally { setLoadingSaved(false); }
    })();
  }, []);

  async function parseCsv(f?: File): Promise<any[]> {
    if (!f) return [];
    return new Promise((resolve, reject) => {
      Papa.parse(f, {
        header: true,
        skipEmptyLines: true,
        complete: (r: Papa.ParseResult<any>) => resolve(r.data as any[]),
        error: (e: Error) => reject(e),
      });
    });
  }

  async function run() {
    const [epic, opais, macro] = await Promise.all([parseCsv(epicFile), parseCsv(opaisFile), parseCsv(macroFile)]);
    const revIndexEpic: Record<string, any> = {};
    epic.forEach(r => { const k = r.rev_location_code || r.RevLocationCode || r.revenue_location_code || r['Revenue Location Code']; if (k) revIndexEpic[k] = r; });
    const revIndexOpais: Record<string, any> = {};
    opais.forEach(r => { const k = r.revenue_location_code || r.rev_loc_code || r['Revenue Location Code']; if (k) revIndexOpais[k] = r; });
    const revIndexMacro: Record<string, any> = {};
    macro.forEach(r => { const k = r.rev_location_code || r.RevenueLocation || r['Revenue Location']; if (k) revIndexMacro[k] = r; });

    const mergedCodes = new Set<string>([...Object.keys(revIndexEpic), ...Object.keys(revIndexOpais), ...Object.keys(revIndexMacro)]);
    const out: DeptProfile[] = [];

    mergedCodes.forEach(code => {
      const e = revIndexEpic[code];
      const o = revIndexOpais[code];
      const m = revIndexMacro[code];
      const department_name = (e?.department_name || e?.DeptName || o?.department_name || m?.department_name || code || '').toString();
      const eligible_in_epic = !!e;
      const registered_in_opais = !!o;
      const macroStatus = m?.status || m?.Status || (m? 'Present':'');
      const writtenFlag = !!(m?.written_flag || m?.Written || e?.written_flag);
      const encounterFlag = !!(e?.encounter_flag || e?.Encounter || m?.encounter_flag);
      let eligibility_type: DeptProfile['eligibility_type'] = 'neither';
      if (writtenFlag && encounterFlag) eligibility_type = 'both';
      else if (writtenFlag) eligibility_type = 'written-only';
      else if (encounterFlag) eligibility_type = 'encounter-only';
      const actions: string[] = [];
      if (eligible_in_epic && !registered_in_opais) actions.push('Register in OPAIS');
      if (registered_in_opais && !eligible_in_epic) actions.push('Review OPAIS site (no EPIC cost center)');
      if (macroStatus && macroStatus.toLowerCase().includes('inactive')) actions.push('Deactivate in OPAIS if appropriate');
      if (eligibility_type === 'written-only') actions.push('Check for diversion risk (no encounter records)');
      if (eligibility_type === 'encounter-only') actions.push('Confirm central prescribing coverage');
      const addressMismatch = e && o && (e.address||'').toLowerCase() !== (o.address||'').toLowerCase();
      if (addressMismatch) actions.push('Reconcile address mismatch');
      const matching_score = scoreMatch([[e?.department_name,o?.department_name],[e?.address,o?.address],[e?.rev_location_code,o?.rev_location_code]]);
      out.push({ department_name, rev_location_code: code, registered_in_opais, eligible_in_epic, macro_helix_status: macroStatus, eligibility_type, actions: actions.length? actions: ['None'], matching_score, sourceMatches: { epic: !!e, opais: !!o, macro: !!m }, writtenFlag, encounterFlag, addressMismatch });
    });

  const sorted = out.sort((a,b)=> a.department_name.localeCompare(b.department_name));
  setProfiles(sorted);
  // persist for predictive compliance module reuse
  await localforage.setItem('eligibility_profiles_cache', sorted);
  }

  const filtered = profiles.filter(p => {
    if (filter==='needs-registration') return p.eligible_in_epic && !p.registered_in_opais;
    if (filter==='mismatch') return p.actions.some(a=> a.toLowerCase().includes('mismatch'));
    if (filter==='eligible-only') return p.eligible_in_epic;
    return true;
  });

  function exportCsv() {
    const rows = profiles.map(p=> ({ ...p, actions: p.actions.join('; ') }));
    const csv = Papa.unparse(rows);
    const blob = new Blob([csv], { type: 'text/csv' });
    const url = URL.createObjectURL(blob); const a = document.createElement('a'); a.href = url; a.download = 'eligibility_profiles.csv'; a.click(); URL.revokeObjectURL(url);
  }

  return (
    <div className="space-y-5">
  <h2 className="text-lg font-semibold tracking-tight">Eligibility Profiler {loadingSaved && <span className="text-[10px] opacity-50">(loading…)</span>}</h2>
      <Card className="p-4 space-y-3 text-sm">
        <div className="grid md:grid-cols-3 gap-4 text-xs">
          <div className="flex flex-col gap-1"><label className="font-medium">EPIC Cost Center Report</label><Input type="file" accept=".csv,.xlsx" onChange={e=> setEpicFile(e.target.files?.[0])} /></div>
          <div className="flex flex-col gap-1"><label className="font-medium">OPAIS Child Site Export</label><Input type="file" accept=".csv" onChange={e=> setOpaisFile(e.target.files?.[0])} /></div>
          <div className="flex flex-col gap-1"><label className="font-medium">Macro Helix Settings Export</label><Input type="file" accept=".csv,.xlsx" onChange={e=> setMacroFile(e.target.files?.[0])} /></div>
        </div>
        <div className="flex gap-2 pt-2">
          <Button size="sm" onClick={run} disabled={!epicFile && !opaisFile && !macroFile}>Process</Button>
          <Button size="sm" variant="outline" onClick={exportCsv} disabled={!profiles.length}>Export CSV</Button>
        </div>
      </Card>
      <Card className="p-4 space-y-3 text-xs">
        <div className="flex flex-wrap gap-2 items-center">
          <span className="font-medium">Filters:</span>
          <Button size="sm" variant={filter==='all'? 'default':'outline'} onClick={()=> setFilter('all')}>All</Button>
          <Button size="sm" variant={filter==='eligible-only'? 'default':'outline'} onClick={()=> setFilter('eligible-only')}>Eligible Only</Button>
          <Button size="sm" variant={filter==='needs-registration'? 'default':'outline'} onClick={()=> setFilter('needs-registration')}>Needs Registration</Button>
          <Button size="sm" variant={filter==='mismatch'? 'default':'outline'} onClick={()=> setFilter('mismatch')}>Mismatch</Button>
          <span className="ml-auto text-[10px] opacity-60">{filtered.length} / {profiles.length} shown</span>
        </div>
        <ScrollArea className="max-h-[60vh]">
          <table className="w-full text-[11px] border-collapse">
            <thead className="bg-muted sticky top-0">
              <tr className="text-left">
                <th className="p-1">Dept</th>
                <th className="p-1">Code</th>
                <th className="p-1">Eligible</th>
                <th className="p-1">Registered</th>
                <th className="p-1">Macro</th>
                <th className="p-1">Type</th>
                <th className="p-1">Score</th>
                <th className="p-1">Actions</th>
              </tr>
            </thead>
            <tbody>
              {filtered.map(p => (
                <tr key={p.rev_location_code} className="border-b last:border-none hover:bg-muted/50">
                  <td className="p-1 font-medium flex items-center gap-1">{p.department_name}{p.addressMismatch && <Badge variant="destructive" className="text-[9px]">Addr</Badge>}</td>
                  <td className="p-1">{p.rev_location_code}</td>
                  <td className="p-1">{p.eligible_in_epic? '✅':'❌'}</td>
                  <td className="p-1">{p.registered_in_opais? '✅':'❌'}</td>
                  <td className="p-1">{p.macro_helix_status||''}</td>
                  <td className="p-1">{p.eligibility_type}</td>
                  <td className="p-1">{p.matching_score}%</td>
                  <td className="p-1"><span className="flex flex-wrap gap-1">{p.actions.map(a=> <Badge key={a} variant={a==='None'? 'secondary':'outline'} className="text-[9px]">{a}</Badge>)}</span></td>
                </tr>
              ))}
              {!filtered.length && <tr><td colSpan={8} className="p-4 text-center text-muted-foreground">No rows</td></tr>}
            </tbody>
          </table>
        </ScrollArea>
      </Card>
    </div>
  );
};

export default EligibilityProfiler;
