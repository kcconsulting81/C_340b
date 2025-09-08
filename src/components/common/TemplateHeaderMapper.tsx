import React, { useMemo, useState } from 'react';
import { Card } from '@/components/ui/card';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { ScrollArea } from '@/components/ui/scroll-area';
import { useToast } from '@/hooks/use-toast';

interface TemplateHeaderMapperProps {
  rows: Record<string, unknown>[];
  onApply: (newRows: Record<string, unknown>[]) => void;
  onSkip?: () => void;
  maxColumns?: number; // optional cap for initial auto-sizing, not for add/remove
  title?: string;
}

interface TemplateCol {
  id: string;
  header: string;
  sample: string;
  source?: string; // chosen source generic column key
  status?: 'matched' | 'ambiguous' | 'unmatched';
  note?: string; // explanation
}

// Two editable template rows.
// Row 1: Desired final header names.
// Row 2: Representative sample values (any value appearing in a source column) used to identify mapping.
export const TemplateHeaderMapper: React.FC<TemplateHeaderMapperProps> = ({ rows, onApply, onSkip, maxColumns, title = 'Template Mapping' }) => {
  const { toast } = useToast();
  const genericCols = useMemo(() => rows.length ? Object.keys(rows[0]) : [], [rows]);
  const initialCols = useMemo(() => {
    const base = genericCols.slice(0, maxColumns || genericCols.length);
    const getUUID = () => {
      if (typeof window !== 'undefined' && window.crypto && typeof window.crypto.randomUUID === 'function') {
        return window.crypto.randomUUID();
      }
      // Fallback: proper UUID v4 generator
      return 'xxxxxxxx-xxxx-4xxx-yxxx-xxxxxxxxxxxx'.replace(/[xy]/g, function(c) {
        const r = Math.random() * 16 | 0;
        const v = c === 'x' ? r : (r & 0x3 | 0x8);
        return v.toString(16);
      });
    };
    return base.map((): TemplateCol => ({ id: getUUID(), header: '', sample: '', source: undefined, status: 'unmatched' }));
  // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []); // only once
  const [templateCols, setTemplateCols] = useState<TemplateCol[]>(initialCols);
  const [busy, setBusy] = useState(false);

  const normalizeHeader = (h: string) => h.toLowerCase().replace(/[^a-z0-9]+/g,' ').trim().replace(/\s+/g,'_');

  const addColumn = () => {
    setTemplateCols(cols => [...cols, { id: crypto.randomUUID(), header: '', sample: '', source: undefined, status: 'unmatched' }]);
  };
  const removeColumn = (id?: string) => {
    setTemplateCols(cols => cols.length <=1 ? cols : cols.filter(c => id ? c.id !== id : c.id !== cols[cols.length-1].id));
  };

  const autoMap = () => {
    if (!rows.length) return;
    setTemplateCols(cols => cols.map(col => {
      if (!col.header && !col.sample) return { ...col, status: 'unmatched', source: undefined, note: 'No header/sample' };
      let candidates: string[] = [];
      // Sample based exact match search
      if (col.sample) {
        for (const g of genericCols) {
          const hit = rows.some(r => {
            const v = r[g];
            return v != null && String(v).trim() === col.sample.trim();
          });
          if (hit) candidates.push(g);
        }
      }
      // If no sample match and header provided, try fuzzy token presence (substring) in any cell
      const normHeader = normalizeHeader(col.header);
      if (!candidates.length && col.header) {
        for (const g of genericCols) {
          const anyHit = rows.some(r => {
            const v = r[g];
            if (v == null) return false;
            const s = String(v).toLowerCase();
            return normHeader.length > 2 && s.includes(normHeader.replace(/_/g,' '));
          });
          if (anyHit) candidates.push(g);
        }
      }
      if (candidates.length === 1) return { ...col, source: candidates[0], status: 'matched', note: 'Exact sample match' };
      if (candidates.length > 1) return { ...col, source: undefined, status: 'ambiguous', note: `${candidates.length} possible sources` };
      // fallback: if header present but no match, attempt position mapping
      const idx = templateCols.indexOf(col);
      const positional = genericCols[idx];
      if (positional) return { ...col, source: positional, status: 'matched', note: 'Positional' };
      return { ...col, source: undefined, status: 'unmatched', note: 'No match found' };
    }));
  };

  const apply = () => {
    if (!rows.length) return;
    setBusy(true);
    try {
      // Ensure auto mapping run at least once
      autoMap();
      // Build colMap from templateCols with source + header
      const effective = templateCols.filter(c => c.source && c.header);
      if (!effective.length) {
        toast({ title: 'No mappings', description: 'Provide headers and samples or assign sources.', variant: 'destructive' });
        return;
      }
      const newRows = rows.map(r => {
        const obj: Record<string, unknown> = {};
        for (const col of effective) {
          const finalHeader = normalizeHeader(col.header) || col.source!;
          obj[finalHeader] = r[col.source!];
        }
        return obj;
      });
      onApply(newRows);
      toast({ title: 'Template applied', description: `${effective.length} column(s) mapped.` });
    } finally {
      setBusy(false);
    }
  };

  return (
    <Card className="p-4 space-y-4" aria-label="Template header mapper">
      <div className="flex items-center justify-between flex-wrap gap-2">
        <h3 className="font-medium text-sm">{title}</h3>
        <div className="flex gap-2 flex-wrap">
          <Button variant="secondary" size="sm" type="button" onClick={addColumn}>Add Column</Button>
          <Button variant="outline" size="sm" type="button" onClick={()=>removeColumn()}>Remove Last</Button>
          <Button variant="outline" size="sm" type="button" onClick={autoMap}>Auto Map</Button>
          {onSkip && <Button variant="outline" size="sm" onClick={onSkip}>Skip</Button>}
          <Button size="sm" onClick={apply} disabled={busy}>Apply Template</Button>
        </div>
      </div>
      <p className="text-xs text-muted-foreground">Row 1: headers. Row 2: sample values to locate source columns. Row 3: adjust source column (if ambiguous). Status icons show match quality.</p>
      <ScrollArea className="border rounded max-h-80 p-2">
        <div className="min-w-full overflow-auto">
          <table className="w-full text-xs border-collapse">
            <thead>
              <tr>
                {templateCols.map(col => (
                  <th key={col.id} className="border px-1 py-1 bg-muted font-normal text-[10px] whitespace-nowrap">
                    {col.status === 'matched' && '✅'}
                    {col.status === 'ambiguous' && '⚠️'}
                    {col.status === 'unmatched' && '❔'}
                  </th>
                ))}
              </tr>
            </thead>
            <tbody>
              <tr>
                {templateCols.map((col,i)=>(
                  <td key={col.id+':h'} className="border p-1">
                    <Input value={col.header} onChange={e=> setTemplateCols(cs=> cs.map(c=> c.id===col.id? {...c, header: e.target.value}: c))} className="h-7 text-[11px]" placeholder="Final header" />
                  </td>
                ))}
              </tr>
              <tr>
                {templateCols.map((col,i)=>(
                  <td key={col.id+':s'} className="border p-1">
                    <Input value={col.sample} onChange={e=> setTemplateCols(cs=> cs.map(c=> c.id===col.id? {...c, sample: e.target.value}: c))} className="h-7 text-[11px]" placeholder="Sample value" />
                  </td>
                ))}
              </tr>
              <tr>
                {templateCols.map(col => (
                  <td key={col.id+':src'} className="border p-1">
                    <select aria-label="Source column" className="h-7 text-[11px] border rounded w-full bg-background" value={col.source || ''} onChange={e=> setTemplateCols(cs=> cs.map(c=> c.id===col.id? {...c, source: e.target.value || undefined}: c))}>
                      <option value="">(auto)</option>
                      {genericCols.map(gc => <option key={gc} value={gc}>{gc}</option>)}
                    </select>
                    {col.note && <div className="text-[9px] text-muted-foreground truncate" title={col.note}>{col.note}</div>}
                    <button type="button" onClick={()=>removeColumn(col.id)} className="text-[9px] text-destructive underline">remove</button>
                  </td>
                ))}
              </tr>
            </tbody>
          </table>
        </div>
      </ScrollArea>
      <div className="text-[10px] text-muted-foreground">Legend: ✅ matched, ⚠️ ambiguous, ❔ unmatched. Adjust header/sample or pick a source column manually. Auto Map re-runs detection.</div>
    </Card>
  );
};

export default TemplateHeaderMapper;
