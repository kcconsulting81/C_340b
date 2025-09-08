import React, { useEffect, useState } from 'react';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Textarea } from '@/components/ui/textarea';
import { Card } from '@/components/ui/card';
import { saveMcrData, loadPnp, McrData } from '@/services/policy/pnpStore';
import { useToast } from '@/hooks/use-toast';

interface Props { }

const percentValid = (v: any) => typeof v === 'number' && v >= 0 && v <= 100; 
function validateWorksheetARow(r: any) {
  const issues: string[] = [];
  if (r.line && !/^\d{1,3}[A-Z]?$/.test(r.line)) issues.push('Line format');
  if (r.cost !== undefined && r.cost < 0) issues.push('Cost < 0');
  if (r.ftes !== undefined && (r.ftes < 0 || r.ftes > 10000)) issues.push('FTE range');
  if (r.locationCode && r.locationCode.length > 10) issues.push('Loc len');
  return issues;
}
function validateWorksheetCRow(r: any) {
  const issues: string[] = [];
  if (r.line && !/^\d{1,3}[A-Z]?$/.test(r.line)) issues.push('Line');
  if (r.revenue !== undefined && r.revenue < 0) issues.push('Rev < 0');
  return issues;
}

export const McrManualEntry: React.FC<Props> = () => {
  const { toast } = useToast();
  const [data, setData] = useState<McrData>({});
  const [loading, setLoading] = useState(true);
  const dshPass = data.s2?.dshPercent !== undefined ? data.s2.dshPercent >= 11.75 : undefined;

  useEffect(() => { (async () => { const doc = await loadPnp(); setData(doc.mcr || {}); setLoading(false); })(); }, []);

  function update(path: string, value: any) {
    setData(d => {
      const copy: any = { ...d };
      const parts = path.split('.');
      let cur = copy;
      for (let i = 0; i < parts.length - 1; i++) {
        cur[parts[i]] = cur[parts[i]] || {};
        cur = cur[parts[i]];
      }
      cur[parts[parts.length - 1]] = value;
      return copy;
    });
  }

  function addRow(section: 'worksheetA' | 'worksheetA6' | 'worksheetC') {
    setData(d => ({ ...d, [section]: [...(d as any)[section] || [], { id: Math.random().toString(36).slice(2) }] }));
  }

  function updateRow(section: 'worksheetA' | 'worksheetA6' | 'worksheetC', id: string, field: string, value: any) {
    setData(d => ({ ...d, [section]: (d as any)[section].map((r: any) => r.id === id ? { ...r, [field]: value } : r) }));
  }

  async function save() {
    const updated = await saveMcrData(data);
    toast({ title: 'MCR Saved', description: 'Medicare Cost Report data stored.' });
    setData(updated.mcr || {});
  }

  function exportPdf() {
    import('jspdf').then(({ default: jsPDF }) => {
      const pdf = new jsPDF({ unit: 'pt', format: 'letter' });
      let y = 40; pdf.setFontSize(14); pdf.text('Medicare Cost Report (Manual Entry)', 40, y); y += 20; pdf.setFontSize(10);
      pdf.text('Worksheet S-2', 40, y); y += 14;
      pdf.text(`Type of Control: ${data.s2?.typeOfControl || ''}`, 40, y); y += 12;
      pdf.text(`DSH %: ${data.s2?.dshPercent ?? ''}`, 40, y); y += 12;
      pdf.text(`Reporting Period: ${(data.s2?.reportingPeriodStart||'')} - ${(data.s2?.reportingPeriodEnd||'')}`, 40, y); y += 20;
      const addLines = (title: string, rows: any[]|undefined, cols: string[]) => {
        if (!rows?.length) return; pdf.text(title, 40, y); y += 14; rows.forEach(r => { const line = cols.map(c=>`${c}: ${r[c]??''}`).join(' | '); if (y > 760) { pdf.addPage(); y=40; } pdf.text(line, 48, y); y += 12; }); y += 6; };
      addLines('Worksheet A', data.worksheetA, ['line','costCenterName','cost','ftes','locationCode']);
      addLines('Worksheet A-6', data.worksheetA6, ['description','adjustment']);
      addLines('Worksheet C', data.worksheetC, ['line','description','revenue']);
      pdf.save('mcr_manual_entry.pdf');
    });
  }

  if (loading) return <div className="text-xs">Loading MCR...</div>;

  return (
    <div className="space-y-6">
      <Card className="p-4 space-y-4">
        <h4 className="font-medium text-sm">Worksheet S-2 (Entity Info)</h4>
        <div className="grid md:grid-cols-4 gap-4 text-xs">
          <div className="flex flex-col gap-1">
            <label className="font-medium">Type of Control (Line 21)</label>
            <Input value={data.s2?.typeOfControl||''} onChange={e=> update('s2.typeOfControl', e.target.value)} placeholder="Gov, Nonprofit..." />
          </div>
          <div className="flex flex-col gap-1">
            <label className="font-medium flex items-center gap-2">DSH % (Line 41) {dshPass!==undefined && <span className={dshPass? 'text-green-600':'text-red-600'}>{dshPass? 'PASS':'FAIL'}</span>}</label>
            <Input type="number" value={data.s2?.dshPercent ?? ''} onChange={e=> update('s2.dshPercent', e.target.value? parseFloat(e.target.value): undefined)} placeholder="e.g. 12.3" />
          </div>
          <div className="flex flex-col gap-1">
            <label className="font-medium">Reporting Start (Line 30)</label>
            <Input type="date" value={data.s2?.reportingPeriodStart||''} onChange={e=> update('s2.reportingPeriodStart', e.target.value)} />
          </div>
          <div className="flex flex-col gap-1">
            <label className="font-medium">Reporting End (Line 30)</label>
            <Input type="date" value={data.s2?.reportingPeriodEnd||''} onChange={e=> update('s2.reportingPeriodEnd', e.target.value)} />
          </div>
        </div>
      </Card>
      <Card className="p-4 space-y-2">
        <div className="flex items-center justify-between"><h4 className="font-medium text-sm">Worksheet A (Sites)</h4><Button size="sm" variant="outline" onClick={()=> addRow('worksheetA')}>Add Row</Button></div>
        <div className="space-y-2">
          {(data.worksheetA||[]).map(r => { const issues = validateWorksheetARow(r); return (
            <div key={r.id} className={`grid md:grid-cols-7 gap-2 text-[11px] items-start ${issues.length ? 'bg-amber-50 dark:bg-amber-900/10 rounded p-1' : ''}`}> 
              <Input placeholder="Line" value={r.line||''} onChange={e=> updateRow('worksheetA', r.id, 'line', e.target.value)} />
              <Input placeholder="Cost Center" value={r.costCenterName||''} onChange={e=> updateRow('worksheetA', r.id, 'costCenterName', e.target.value)} />
              <Input placeholder="Cost" type="number" value={r.cost ?? ''} onChange={e=> updateRow('worksheetA', r.id, 'cost', e.target.value? parseFloat(e.target.value): undefined)} />
              <Input placeholder="FTEs" type="number" value={r.ftes ?? ''} onChange={e=> updateRow('worksheetA', r.id, 'ftes', e.target.value? parseFloat(e.target.value): undefined)} />
              <Input placeholder="Location" value={r.locationCode||''} onChange={e=> updateRow('worksheetA', r.id, 'locationCode', e.target.value)} />
              <Textarea placeholder="Notes" className="h-10" value={(r as any).notes||''} onChange={e=> updateRow('worksheetA', r.id, 'notes', e.target.value)} />
              <div className="text-[10px] flex flex-col gap-0.5 min-w-[90px]">{issues.length? issues.map(i=> <span key={i} className="text-amber-600">{i}</span>): <span className="text-green-600">OK</span>}</div>
            </div>
          ); })}
        </div>
      </Card>
      <Card className="p-4 space-y-2">
        <div className="flex items-center justify-between"><h4 className="font-medium text-sm">Worksheet A-6 (Adjustments)</h4><Button size="sm" variant="outline" onClick={()=> addRow('worksheetA6')}>Add Row</Button></div>
        <div className="space-y-2">
          {(data.worksheetA6||[]).map(r => (
            <div key={r.id} className="grid md:grid-cols-3 gap-2 text-[11px] items-start">
              <Input placeholder="Description" value={r.description||''} onChange={e=> updateRow('worksheetA6', r.id, 'description', e.target.value)} />
              <Input placeholder="Adjustment" type="number" value={r.adjustment ?? ''} onChange={e=> updateRow('worksheetA6', r.id, 'adjustment', e.target.value? parseFloat(e.target.value): undefined)} />
              <Textarea placeholder="Notes" className="h-10" value={(r as any).notes||''} onChange={e=> updateRow('worksheetA6', r.id, 'notes', e.target.value)} />
            </div>
          ))}
        </div>
      </Card>
      <Card className="p-4 space-y-2">
        <div className="flex items-center justify-between"><h4 className="font-medium text-sm">Worksheet C (Revenue)</h4><Button size="sm" variant="outline" onClick={()=> addRow('worksheetC')}>Add Row</Button></div>
        <div className="space-y-2">
          {(data.worksheetC||[]).map(r => { const issues = validateWorksheetCRow(r); return (
            <div key={r.id} className={`grid md:grid-cols-5 gap-2 text-[11px] items-start ${issues.length? 'bg-amber-50 dark:bg-amber-900/10 rounded p-1':'"'}`}> 
              <Input placeholder="Line" value={r.line||''} onChange={e=> updateRow('worksheetC', r.id, 'line', e.target.value)} />
              <Input placeholder="Description" value={r.description||''} onChange={e=> updateRow('worksheetC', r.id, 'description', e.target.value)} />
              <Input placeholder="Revenue" type="number" value={r.revenue ?? ''} onChange={e=> updateRow('worksheetC', r.id, 'revenue', e.target.value? parseFloat(e.target.value): undefined)} />
              <Textarea placeholder="Notes" className="h-10" value={(r as any).notes||''} onChange={e=> updateRow('worksheetC', r.id, 'notes', e.target.value)} />
              <div className="text-[10px] flex flex-col gap-0.5 min-w-[70px]">{issues.length? issues.map(i=> <span key={i} className="text-amber-600">{i}</span>): <span className="text-green-600">OK</span>}</div>
            </div>
          ); })}
        </div>
      </Card>
      <div className="flex gap-2">
        <Button size="sm" onClick={save}>Save MCR</Button>
        <Button size="sm" variant="outline" onClick={exportPdf}>Export PDF</Button>
      </div>
    </div>
  );
};

export default McrManualEntry;
