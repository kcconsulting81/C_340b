import React, { useMemo, useState } from 'react';
import { Button } from '@/components/ui/button';
import { Dialog, DialogContent, DialogFooter, DialogHeader, DialogTitle, DialogTrigger } from '@/components/ui/dialog';
import { Input } from '@/components/ui/input';
import { ScrollArea } from '@/components/ui/scroll-area';
import { cn } from '@/lib/utils';
import { COLUMN_SCHEMA, buildSynonymLookup, normalizeToken, similarity } from '@/services/parsers/ColumnSchema';

interface ColumnMapperDialogProps {
  rows: Record<string, unknown>[];
  triggerClassName?: string;
  onApply: (newRows: Record<string, unknown>[]) => void;
  suggestedHeaderRowIndex?: number; // if we have a guess which row is header-like
  autoOpenOnGeneric?: boolean; // auto open dialog if all columns are generic like col, col_2
}

export const ColumnMapperDialog: React.FC<ColumnMapperDialogProps> = ({ rows, triggerClassName, onApply, suggestedHeaderRowIndex, autoOpenOnGeneric = false }) => {
  const [open, setOpen] = useState(false);
  const [headerRowIndex, setHeaderRowIndex] = useState<number | ''>(suggestedHeaderRowIndex ?? '');

  const columnKeys = useMemo(() => rows.length ? Object.keys(rows[0]) : [], [rows]);
  const [customNames, setCustomNames] = useState<Record<string, string>>(() => {
    const out: Record<string,string> = {};
    for (const k of columnKeys) out[k] = k;
    return out;
  });

  const sampleValues = useMemo(() => {
    const samples: Record<string,string> = {};
    if (rows.length) {
      for (const k of columnKeys) {
        const val = rows[0][k];
        samples[k] = typeof val === 'string' ? val.slice(0,120) : (val == null ? '' : String(val));
      }
    }
    return samples;
  }, [rows, columnKeys]);

  const apply = () => {
    if (!rows.length) { setOpen(false); return; }
    let newRows = [...rows];
    // If a header row index is chosen, use that row's values as new headers
    if (headerRowIndex !== '' && headerRowIndex >= 0 && headerRowIndex < rows.length) {
      const headerSource = rows[headerRowIndex];
      const newHeaderMap: Record<string,string> = {};
      columnKeys.forEach(k => {
        const raw = headerSource[k];
        let name = typeof raw === 'string' ? raw : (raw == null ? k : String(raw));
        name = name.toLowerCase().replace(/[^a-z0-9]+/g,' ').trim().replace(/\s+/g,'_') || k;
        newHeaderMap[k] = name;
      });
      // Remaining data rows after the header row
      newRows = rows.filter((_,idx)=> idx !== headerRowIndex).map(r => {
        const obj: Record<string,unknown> = {};
        for (const oldK of columnKeys) {
            obj[newHeaderMap[oldK]] = r[oldK];
        }
        return obj;
      });
      // Update customNames to reflect new names before manual rename stage
      const updatedCustom: Record<string,string> = {};
      for (const oldK of columnKeys) updatedCustom[oldK] = newHeaderMap[oldK];
      setCustomNames(updatedCustom);
    }

    // Then apply manual renames (customNames may refer to original keys if header row not chosen)
    if (headerRowIndex === '' ) {
      newRows = newRows.map(r => {
        const obj: Record<string,unknown> = {};
        for (const oldK of columnKeys) {
          const newK = customNames[oldK] || oldK;
          obj[newK] = r[oldK];
        }
        return obj;
      });
    } else {
      // header row replacement already applied; still allow rename on resulting keys
      newRows = newRows.map(r => {
        const obj: Record<string,unknown> = {};
        for (const oldK of columnKeys) {
          const interimName = (rows[headerRowIndex as number][oldK] ? String(rows[headerRowIndex as number][oldK]) : oldK).toLowerCase().replace(/[^a-z0-9]+/g,' ').trim().replace(/\s+/g,'_') || oldK;
          const finalName = customNames[oldK] || interimName;
          obj[finalName] = r[interimName];
        }
        return obj;
      });
    }

    // Representatives: if user selected a representative row for a column, override all values with that representative's value.
  const repCols = Object.entries(representatives).filter(([,idx]) => typeof idx === 'number');
    if (repCols.length) {
      newRows = newRows.map(r => ({ ...r }));
      for (const [col, idx] of repCols) {
        if (idx == null) continue;
        if (idx >= 0 && idx < rows.length) {
          // Value source depends on whether header row was removed earlier
            let sourceRow: Record<string,unknown> | undefined;
            if (headerRowIndex !== '' && idx === headerRowIndex) {
              // header row removed, treat next row as representative fallback
              sourceRow = rows[idx + 1];
            } else {
              sourceRow = rows[idx];
            }
            if (sourceRow) {
              const val = sourceRow[col];
              for (const r of newRows) {
                if (col in r) r[col] = val;
              }
            }
        }
      }
    }

    onApply(newRows);
    setOpen(false);
  };

  const allGeneric = columnKeys.length && columnKeys.every(k => /^col(\_\d+)?$/i.test(k));

  // Auto open when generic columns detected (likely no proper headers extracted)
  React.useEffect(() => {
    if (autoOpenOnGeneric && allGeneric && rows.length && !open) {
      // small delay to ensure table rendered prior to dialog for better UX
      const t = setTimeout(() => setOpen(true), 50);
      return () => clearTimeout(t);
    }
  }, [autoOpenOnGeneric, allGeneric, rows, open]);

  // Heuristic header row suggestion when all columns generic
  const [suggestion, setSuggestion] = useState<number | null>(null);
  React.useEffect(() => {
    if (!allGeneric || !rows.length) return;
    if (headerRowIndex !== '' ) return; // user already chose / provided
    // Evaluate first up to 8 rows
    const limit = Math.min(rows.length, 8);
    let bestIdx = -1; let bestScore = 0;
    for (let i=0;i<limit;i++) {
      const r = rows[i];
      const vals = columnKeys.map(k => r[k]);
      const total = vals.length || 1;
      let alphaCells = 0; let numericOnly = 0; const unique = new Set<string>();
      for (const v of vals) {
        const s = (v==null?'' : String(v)).trim();
        if (!s) continue;
        unique.add(s.toLowerCase());
        if (/[a-z]/i.test(s)) alphaCells++;
        if (/^[-+]?\d+[\d,./-]*$/.test(s) && !/[a-z]/i.test(s)) numericOnly++;
      }
      const alphaRatio = alphaCells/total;
      const numericPenalty = numericOnly/total;
      const uniqueness = unique.size/total;
      // Prefer rows with significant alpha content and diversity, penalize numeric-only
      const score = alphaRatio + uniqueness*0.25 - numericPenalty*0.4;
      if (alphaRatio >= 0.4 && score > bestScore) { bestScore = score; bestIdx = i; }
    }
    if (bestIdx >= 0) {
      setSuggestion(bestIdx);
      setHeaderRowIndex(bestIdx); // pre-fill
    }
  }, [allGeneric, rows, columnKeys, headerRowIndex]);

  // Advanced mapping state
  const [advanced, setAdvanced] = useState(false);
  const [representatives, setRepresentatives] = useState<Record<string, number | undefined>>({});

  // Build aggregated token suggestions from all cells
  const tokenSuggestions = useMemo(() => {
    const set = new Set<string>();
    for (const r of rows) {
      for (const k of columnKeys) {
        const v = r[k];
        if (v == null) continue;
        const s = String(v).trim();
        if (!s) continue;
        // add full cell
        if (s.length <= 60) set.add(s);
        // also tokenize on spaces if multi-word
        if (s.includes(' ')) {
          s.split(/\s+/).forEach(t => { if (t.length > 1 && t.length <= 40) set.add(t); });
        }
      }
    }
    return Array.from(set).slice(0, 600).sort((a,b)=> a.localeCompare(b));
  }, [rows, columnKeys]);

  const commonHeaders = [
    'ndc','drug','description','item','code','date','quantity','qty','price','cost','amount','total','provider','contract','status','type','id','name','address','city','state','zip','patient','dob','gender','invoice','unit','units','claim','revenue','dept','account'
  ];

  const autoMatch = () => {
    const newNames = { ...customNames };
    const syn = buildSynonymLookup();
    const targetIds = new Set(COLUMN_SCHEMA.map(c=>c.id));
    for (const k of columnKeys) {
      const current = newNames[k];
      if (!/^col(\_\d+)?$/i.test(current)) continue;
      // Attempt synonym exact match across tokens in all suggestions
      let best: { id: string; score: number } | null = null;
      for (const sugg of tokenSuggestions) {
        const norm = normalizeToken(sugg);
        const direct = syn.get(norm);
        if (direct) {
          const score = 0.9 + norm.length/1000; // high weight for direct
          if (!best || score > best.score) best = { id: direct, score };
        } else {
          // fuzzy compare with each schema id/label
          for (const entry of COLUMN_SCHEMA) {
            const sim = similarity(norm, normalizeToken(entry.id));
            if (sim >= 0.5 && (!best || sim > best.score)) best = { id: entry.id, score: sim };
          }
        }
      }
      if (best && targetIds.has(best.id)) newNames[k] = best.id;
    }
    setCustomNames(newNames);
  };

  return (
    <Dialog open={open} onOpenChange={setOpen}>
      <DialogTrigger asChild>
        <Button size="sm" variant={allGeneric ? 'destructive':'outline'} className={cn('ml-2', triggerClassName)}>
          {allGeneric ? 'Map Columns (Needed)' : 'Adjust Columns'}
        </Button>
      </DialogTrigger>
      <DialogContent className="max-w-4xl">
        <DialogHeader>
          <DialogTitle>Column Mapping</DialogTitle>
        </DialogHeader>
        <div className="space-y-4">
          <div className="text-xs text-muted-foreground">Rename columns or choose an existing row to use as headers. Then apply.</div>
          <div className="flex items-center gap-2 flex-wrap text-xs">
            <label className="flex items-center gap-1">Header row index:
              <Input type="number" className="h-7 w-24" value={headerRowIndex} onChange={e => setHeaderRowIndex(e.target.value === '' ? '' : Number(e.target.value))} placeholder="(none)" />
            </label>
            {typeof headerRowIndex === 'number' && (headerRowIndex < 0 || headerRowIndex >= rows.length) && (
              <span className="text-destructive">Out of range</span>
            )}
            <label className="flex items-center gap-1">
              <input type="checkbox" className="h-4 w-4" checked={advanced} onChange={e=> setAdvanced(e.target.checked)} /> Adv. mapping
            </label>
            {advanced && (
              <button type="button" onClick={autoMatch} className="text-xs underline text-primary">Auto match</button>
            )}
          </div>
          <ScrollArea className="max-h-72 border rounded p-2">
            <div className="flex flex-wrap gap-3">
              {columnKeys.map(k => (
                <div key={k} className="space-y-1 text-xs w-[160px]">
                  <Input list={`tokens_${k}`} value={customNames[k]} onChange={e=> setCustomNames(c=>({...c, [k]: e.target.value}))} className="h-7 text-xs" aria-label={`Rename column ${k}`} />
                  <datalist id={`tokens_${k}`}>
                    {advanced && tokenSuggestions.map(t => <option key={t} value={t} />)}
                  </datalist>
                  <div className="truncate text-muted-foreground" title={sampleValues[k] || ''}>{sampleValues[k] || '—'}</div>
                  {advanced && (
                    <div className="flex items-center gap-1">
                      <label className="flex items-center gap-1">
                        Rep row
                        <Input type="number" className="h-6 w-14" value={representatives[k] ?? ''} onChange={e=> setRepresentatives(r=>({...r, [k]: e.target.value===''? undefined: Number(e.target.value)}))} />
                      </label>
                    </div>
                  )}
                </div>
              ))}
            </div>
          </ScrollArea>
          <div className="text-[10px] text-muted-foreground">Sample values use first data row. Advanced mode: datalist suggestions aggregated from all text cells; choose a representative row index per column.</div>
        </div>
        <DialogFooter className="flex justify-between">
          <div className="text-xs text-muted-foreground">Total columns: {columnKeys.length} • Rows: {rows.length}</div>
          <div className="flex gap-2">
            <Button variant="outline" size="sm" onClick={()=>setOpen(false)}>Cancel</Button>
            <Button size="sm" onClick={apply}>Apply Mapping</Button>
          </div>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
};
