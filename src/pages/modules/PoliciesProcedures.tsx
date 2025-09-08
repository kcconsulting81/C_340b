import React, { useEffect, useState } from 'react';
import { loadPnp, saveSection, exportPnpToJson, PnpDocument, PnpSection, listBackups, loadBackup, addAttachment, saveProfile, isSectionEnabled } from '@/services/policy/pnpStore';
import { getQAConfig, computeCompletion } from '@/services/policy/policyQA';
import { evaluateCompliance } from '@/services/policy/pnpSchema';
import PolicySectionForm from '@/components/common/PolicySectionForm';
import PolicyQAGenerator from '@/components/policy/PolicyQAGenerator';
import McrManualEntry from '@/components/policy/McrManualEntry';
import { Button } from '@/components/ui/button';
import { Card } from '@/components/ui/card';
import { Accordion, AccordionContent, AccordionItem, AccordionTrigger } from '@/components/ui/accordion';
import { Textarea } from '@/components/ui/textarea';
import { Badge } from '@/components/ui/badge';
import { Tooltip, TooltipContent, TooltipTrigger } from '@/components/ui/tooltip';
import { Tabs, TabsContent, TabsList, TabsTrigger } from '@/components/ui/tabs';
import { ScrollArea } from '@/components/ui/scroll-area';
import { Download, Info, Save, History, FileText, Upload, ShieldAlert } from 'lucide-react';
// Heavy libs (docx, jsPDF) will be loaded dynamically inside export handlers for smaller initial bundle
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select';
import { Switch } from '@/components/ui/switch';
import { useToast } from '@/hooks/use-toast';
// (no static jsPDF import)

const MAX_ATTACHMENT_SIZE = 250_000; // 250KB file size limit for base64 encoding
const baseFont = 'font-mono';

interface EditState {
  [sectionKey: string]: string;
}

const PoliciesProcedures: React.FC = () => {
  const [doc, setDoc] = useState<PnpDocument | null>(null);
  const [edit, setEdit] = useState<EditState>({});
  const [activeTab, setActiveTab] = useState<'overview' | 'sections' | 'compliance' | 'history' | 'admin'>('overview');
  const [openItems, setOpenItems] = useState<string[]>([]);
  const [isSaving, setIsSaving] = useState(false);
  const [backups, setBackups] = useState<any[]>([]);
  // compliance summary derived from structured data per section
  const [complianceEval, setComplianceEval] = useState<any[]>([]);
  const { toast } = useToast();
  const [overrideState, setOverrideState] = useState<Record<string, { active: boolean; justification: string }>>({});
  const [uploadingFor, setUploadingFor] = useState<string | null>(null);
  const [dataEdit, setDataEdit] = useState<Record<string, any>>({});
  // profile draft (unsaved profile editing)
  const [profileDraft, setProfileDraft] = useState<any>({});

  useEffect(() => {
    (async () => {
      const loaded = await loadPnp();
      setDoc(loaded);
      const es: EditState = {};
      loaded.sections.forEach(s => { es[s.key] = s.content; });
      setEdit(es);
      setOverrideState(Object.fromEntries(loaded.sections.map(s => [s.key, { active: !!s.overrideFlag?.active, justification: s.overrideFlag?.justification || '' }])));
      setDataEdit(Object.fromEntries(loaded.sections.map(s => [s.key, s.data || {}])));
      setProfileDraft(loaded.profile || {});
      setBackups(await listBackups());
      // initial compliance evaluation
      const structured: any = {};
      loaded.sections.forEach(s => structured[s.key] = s.data || {});
      setComplianceEval(evaluateCompliance(structured));
      // deep-link open section support
      const anchor = window.location.hash?.replace('#','');
      const stored = sessionStorage.getItem('open_section_key');
      const targetKey = stored || anchor;
      if (targetKey && loaded.sections.find(s=> s.key===targetKey)) {
        setActiveTab('sections');
        setTimeout(()=> {
          const el = document.querySelector(`[data-section-key="${targetKey}"]`);
          if (el) el.scrollIntoView({ behavior: 'smooth', block: 'start' });
        }, 250);
      }
      if (stored) sessionStorage.removeItem('open_section_key');
    })();
  }, []);

  async function handleSave(section: PnpSection) {
    setIsSaving(true);
    try {
      const override = overrideState[section.key];
      const updated = await saveSection(section.key, edit[section.key], { override: override ? { active: override.active, justification: override.justification } : undefined, data: dataEdit[section.key] });
      setDoc(updated);
      // recompute compliance
      const structured: any = {};
      updated.sections.forEach(s => structured[s.key] = s.data || {});
      setComplianceEval(evaluateCompliance(structured));
      toast({ title: 'Saved', description: section.title });
    } finally {
      setIsSaving(false);
    }
  }

  async function handleAttachment(section: PnpSection, file: File) {
    try {
      setUploadingFor(section.key);
      const data = await file.arrayBuffer();
      // base64 encode small files (< 250KB) else skip embedding
      let b64: string | undefined;
      if (file.size < MAX_ATTACHMENT_SIZE) {
        const bytes = new Uint8Array(data);
        let binary = '';
        for (let i = 0; i < bytes.length; i++) binary += String.fromCharCode(bytes[i]);
        b64 = 'data:' + file.type + ';base64,' + btoa(binary);
      }
      const updated = await addAttachment(section.key, file, b64 || '');
      setDoc(updated);
      toast({ title: 'Attachment added', description: file.name });
    } catch (e:any) {
      toast({ title: 'Attachment failed', description: e.message, variant: 'destructive' });
    } finally {
      setUploadingFor(null);
    }
  }

  async function exportPdf() {
    if (!doc) return;
    const { default: jsPDF } = await import('jspdf');
    const pdf = new jsPDF({ unit: 'pt', format: 'letter' });
    const lineHeight = 14;
    let y = 40; let page = 1;
    pdf.setFontSize(14);
    pdf.text(`Policies & Procedures (v${doc.version})`, 40, y);
    y += 20;
    pdf.setFontSize(10);
    doc.sections.forEach(sec => {
      const title = `${sec.title} (${sec.key})`;
      if (y > 740) { pdf.addPage(); page++; y = 40; }
      pdf.setFont('helvetica', 'bold'); pdf.setFontSize(11);
      pdf.text(title, 40, y); y += 16;
      pdf.setFont('helvetica', 'normal'); pdf.setFontSize(9);
      const lines = pdf.splitTextToSize(sec.content || '', 520);
      lines.forEach((ln: string) => {
        if (y > 760) { pdf.addPage(); page++; y = 40; }
        pdf.text(ln, 55, y); y += lineHeight;
      });
      y += 8;
    });
    pdf.save(`policies_procedures_v${doc.version}.pdf`);
  }

  function exportJson() {
    if (!doc) return;
    const blob = new Blob([exportPnpToJson(doc)], { type: 'application/json' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url; a.download = 'pnp_v' + doc.version + '.json'; a.click();
    URL.revokeObjectURL(url);
  }
  async function exportDocx() {
    if (!doc) return;
    const { Document, Packer, Paragraph, HeadingLevel, TextRun } = await import('docx');
    const children: any[] = [];
    children.push(new Paragraph({ text: `Policies & Procedures (v${doc.version})`, heading: HeadingLevel.HEADING_1 }));
    doc.sections.forEach(sec => {
      children.push(new Paragraph({ text: sec.title, heading: HeadingLevel.HEADING_2 }));
      (sec.content || '').split(/\n+/).forEach(line => {
        if (!line.trim()) { children.push(new Paragraph({ text: '' })); } else {
          children.push(new Paragraph({ children: [new TextRun(line)] }));
        }
      });
    });
    const docx = new Document({ sections: [{ properties: {}, children }] });
    const blob = await Packer.toBlob(docx);
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url; a.download = `policies_procedures_v${doc.version}.docx`; a.click();
    URL.revokeObjectURL(url);
  }

  // recompute compliance whenever structured data changes
  useEffect(() => {
    if (!doc) return;
    const structured: any = {};
    doc.sections.forEach(s => structured[s.key] = s.data || {});
    setComplianceEval(evaluateCompliance(structured));
  }, [doc]);

  return (
    <div className="space-y-4">
      <div className="flex items-center gap-2">
        <h2 className="text-lg font-semibold tracking-tight">Policies & Procedures</h2>
        <Badge variant="outline" className="text-[10px]">v{doc?.version}</Badge>
        <div className="ml-auto flex gap-2">
          <Tooltip>
            <TooltipTrigger asChild>
              <Button variant="outline" size="sm" onClick={exportPdf} disabled={!doc}>
                <Download className="h-4 w-4 mr-1" /> PDF
              </Button>
            </TooltipTrigger>
            <TooltipContent>Download current document as PDF</TooltipContent>
          </Tooltip>
          <Tooltip>
            <TooltipTrigger asChild>
              <Button variant="outline" size="sm" onClick={exportDocx} disabled={!doc}>
                <Download className="h-4 w-4 mr-1" /> DOCX
              </Button>
            </TooltipTrigger>
            <TooltipContent>Download Word (DOCX) version</TooltipContent>
          </Tooltip>
          <Tooltip>
            <TooltipTrigger asChild>
              <Button variant="outline" size="sm" onClick={exportJson} disabled={!doc}>
                <FileText className="h-4 w-4 mr-1" /> JSON
              </Button>
            </TooltipTrigger>
            <TooltipContent>Export for audit archive</TooltipContent>
          </Tooltip>
        </div>
      </div>
      <Tabs value={activeTab} onValueChange={v => setActiveTab(v as any)}>
        <TabsList>
          <TabsTrigger value="overview">Overview</TabsTrigger>
          <TabsTrigger value="sections" disabled={!doc}>Sections</TabsTrigger>
          <TabsTrigger value="compliance" disabled={!doc}>Compliance</TabsTrigger>
          <TabsTrigger value="history" disabled={!doc}>History</TabsTrigger>
          <TabsTrigger value="admin" disabled={!doc}>Admin</TabsTrigger>
        </TabsList>
  <TabsContent value="overview">
          {doc && (
            <Accordion type="multiple" value={openItems} onValueChange={v => setOpenItems(v as string[])} className="space-y-3">
        {doc.sections.map(sec => (
        <AccordionItem key={sec.key} value={sec.key} className="border rounded-lg px-3 pt-1 bg-card/60 backdrop-blur">
                  <AccordionTrigger className="text-left font-medium text-base py-2">
                    <div className="flex items-center gap-2">
      <span className="flex items-center gap-2">{sec.title}{(() => { const c = complianceEval.find(c=>c.section===sec.key); if (c) return <Badge variant={c.score===1? 'default':'destructive'} className="text-[10px]">{Math.round(c.score*100)}%</Badge>; return null; })()}{(() => { const cfg = getQAConfig(sec.key); if (!cfg) return null; const comp = computeCompletion(cfg, sec.qaAnswers||{}); return <Badge variant={comp.percent===100? 'default':'secondary'} className="text-[10px]">Q&A {comp.percent}%</Badge>; })()}</span>
                      <Tooltip>
                        <TooltipTrigger asChild>
                          <Info className="h-4 w-4 text-muted-foreground" />
                        </TooltipTrigger>
                        <TooltipContent className="max-w-xs text-xs leading-relaxed">
                          {sec.help}
                        </TooltipContent>
                      </Tooltip>
                    </div>
                  </AccordionTrigger>
                  <AccordionContent>
                    <ScrollArea className="max-h-[40vh] pr-2">
                      <pre className={`text-sm whitespace-pre-wrap leading-relaxed ${baseFont}`}>{sec.content}</pre>
          {(() => { const c = complianceEval.find(c=>c.section===sec.key); if (!c || c.score===1) return null; return <div className="mt-2 text-[10px] text-destructive">Missing: {c.missing.join(', ')}</div>; })()}
                    </ScrollArea>
                  </AccordionContent>
                </AccordionItem>
              ))}
            </Accordion>
          )}
        </TabsContent>
  <TabsContent value="sections">
          {doc && (
            <div className="space-y-4">
              {doc.sections.filter(sec => isSectionEnabled(doc.profile, sec.key)).map(sec => (
                <Card key={sec.key} data-section-key={sec.key} className={`p-4 space-y-4 ${sec.overrideFlag?.active ? 'ring-1 ring-amber-500/60' : ''}`}>
                  <div className="flex items-start gap-2">
                    <h3 className="font-medium text-base flex-1 flex items-center gap-2">{sec.title} {sec.overrideFlag?.active && <Tooltip><TooltipTrigger asChild><ShieldAlert className="h-4 w-4 text-amber-600" /></TooltipTrigger><TooltipContent className="max-w-xs text-xs">Override active: {sec.overrideFlag?.justification}</TooltipContent></Tooltip>}</h3>
                    <Tooltip>
                      <TooltipTrigger asChild>
                        <Info className="h-4 w-4 mt-0.5 text-muted-foreground" />
                      </TooltipTrigger>
                      <TooltipContent className="max-w-xs text-xs leading-relaxed">{sec.help}</TooltipContent>
                    </Tooltip>
                  </div>
                  <div className="grid sm:grid-cols-3 gap-4 text-xs bg-muted/30 p-3 rounded-md">
                    <div className="flex flex-col gap-1">
                      <label className="font-medium">Status</label>
                      <Select value={sec.status} onValueChange={v => handleSave({ ...sec, status: v as any })}>
                        <SelectTrigger className="h-8 text-xs"><SelectValue /></SelectTrigger>
                        <SelectContent>
                          <SelectItem value="draft">Draft</SelectItem>
                          <SelectItem value="in-review">In Review</SelectItem>
                          <SelectItem value="approved">Approved</SelectItem>
                        </SelectContent>
                      </Select>
                    </div>
                    <div className="flex flex-col gap-1">
                      <label className="font-medium flex items-center gap-2">Override <Switch checked={overrideState[sec.key]?.active} onCheckedChange={v => setOverrideState(p => ({ ...p, [sec.key]: { ...p[sec.key], active: v } }))} /></label>
                      <textarea
                        disabled={!overrideState[sec.key]?.active}
                        value={overrideState[sec.key]?.justification || ''}
                        onChange={e => setOverrideState(p => ({ ...p, [sec.key]: { ...p[sec.key], justification: e.target.value } }))}
                        placeholder="Override justification"
                        className="border rounded p-1 text-xs h-16 resize-none"
                      />
                    </div>
                    <div className="flex flex-col gap-1">
                      <label className="font-medium">Attachments</label>
                      <div className="flex flex-wrap gap-1 text-[10px] max-h-20 overflow-auto bg-background/50 p-1 rounded border">
                        {sec.attachments.map(a => <span key={a.id} className="px-1 py-0.5 bg-secondary rounded border">{a.filename}</span>)}
                        <label className="px-1 py-0.5 bg-primary text-primary-foreground rounded cursor-pointer flex items-center gap-1 text-[10px]">
                          <Upload className="h-3 w-3" /> Add
                          <input type="file" className="hidden" onChange={e => { const f = e.target.files?.[0]; if (f) handleAttachment(sec, f); }} />
                        </label>
                      </div>
                      {uploadingFor === sec.key && <div className="text-[10px] animate-pulse">Uploading…</div>}
                    </div>
                  </div>
                  <Tabs defaultValue="content" className="space-y-3">
                    <TabsList className="h-8 text-[11px]">
                      <TabsTrigger value="qa">Q&A</TabsTrigger>
                      <TabsTrigger value="content">Content</TabsTrigger>
                      <TabsTrigger value="structured">Structured</TabsTrigger>
                    </TabsList>
                    <TabsContent value="qa" className="space-y-2">
                      <PolicyQAGenerator sectionKey={sec.key} />
                    </TabsContent>
                    <TabsContent value="structured" className="space-y-2">
                      <label className="text-[11px] font-medium">Structured Fields</label>
                      <PolicySectionForm sectionKey={sec.key} data={dataEdit[sec.key] || {}} onChange={d => setDataEdit(prev => ({ ...prev, [sec.key]: d }))} />
                    </TabsContent>
                    <TabsContent value="content" className="space-y-2">
                      <Textarea
                        value={edit[sec.key]}
                        onChange={e => setEdit(prev => ({ ...prev, [sec.key]: e.target.value }))}
                        className="min-h-48 font-mono text-xs"
                      />
                      <div className="flex gap-2 justify-end">
                        <Button size="sm" variant="outline" disabled={isSaving || edit[sec.key] === sec.content} onClick={() => setEdit(prev => ({ ...prev, [sec.key]: sec.content }))}>Reset</Button>
                        <Button size="sm" disabled={isSaving || edit[sec.key] === sec.content} onClick={() => handleSave(sec)}>
                          <Save className="h-4 w-4 mr-1" /> Save Section
                        </Button>
                      </div>
                    </TabsContent>
                  </Tabs>
                  <div className="text-[10px] opacity-60">Versions: {sec.versions.length}</div>
                </Card>
              ))}
            </div>
          )}
        </TabsContent>
        <TabsContent value="compliance">
          <Card className="p-4 space-y-3">
            <h3 className="font-medium">Compliance Summary</h3>
            <div className="grid md:grid-cols-2 lg:grid-cols-3 gap-3 text-sm">
              {complianceEval.map(r => (
                <div key={r.section} className="border rounded p-2 flex flex-col gap-1">
                  <div className="flex justify-between"><span>{r.section}</span><span>{Math.round(r.score*100)}%</span></div>
                  {r.missing.length > 0 && <div className="text-[10px] opacity-60">Missing: {r.missing.join(', ')}</div>}
                </div>
              ))}
            </div>
          </Card>
        </TabsContent>
        <TabsContent value="history">
          {doc && (
            <div className="space-y-4">
              {doc.sections.filter(sec => isSectionEnabled(doc.profile, sec.key)).map(sec => (
                <Card key={sec.key} className="p-3 space-y-2">
                  <div className="flex items-center gap-2 text-sm"><History className="h-4 w-4" /> {sec.title}</div>
                  <ol className="text-xs list-decimal ml-5 space-y-1 max-h-52 overflow-auto pr-2">
                    {sec.versions.slice().reverse().map(v => (
                      <li key={v.version} className="flex flex-col">
                        <span className="flex justify-between"><span>v{v.version} {v.status}</span><span className="opacity-60">{new Date(v.updatedAt).toLocaleString()}</span></span>
                        {v.diffSummary && <span className="opacity-60">{v.diffSummary}{v.overrideApplied && ' (override)'} </span>}
                      </li>
                    ))}
                  </ol>
                </Card>
              ))}
            </div>
          )}
        </TabsContent>
        <TabsContent value="admin">
          <div className="space-y-4">
            <Card className="p-4 space-y-3 text-sm">
              <h3 className="font-medium">Quick Start Profile</h3>
              <div className="grid md:grid-cols-3 gap-3 text-xs">
                <div className="flex flex-col gap-1">
                  <label className="font-medium">Hospital Type</label>
                  <Select value={profileDraft.hospitalType||''} onValueChange={v => setProfileDraft((p:any)=>({...p, hospitalType: v}))}>
                    <SelectTrigger className="h-8"><SelectValue placeholder="Select" /></SelectTrigger>
                    <SelectContent>
                      {['DSH','PED','CAN','SCH','RRC','CH'].map(t=> <SelectItem key={t} value={t}>{t}</SelectItem>)}
                    </SelectContent>
                  </Select>
                </div>
                <div className="flex flex-col gap-1">
                  <label className="font-medium">Ownership</label>
                  <Select value={profileDraft.ownershipClass||''} onValueChange={v => setProfileDraft((p:any)=>({...p, ownershipClass: v}))}>
                    <SelectTrigger className="h-8"><SelectValue placeholder="Select" /></SelectTrigger>
                    <SelectContent>
                      {['gov-owned','private-nonprofit','public-corp'].map(t=> <SelectItem key={t} value={t}>{t}</SelectItem>)}
                    </SelectContent>
                  </Select>
                </div>
                <div className="flex flex-col gap-1">
                  <label className="font-medium flex items-center gap-2">Contract Pharmacy
                    <Switch checked={!!profileDraft.contractPharmacy} onCheckedChange={v => setProfileDraft((p:any)=>({...p, contractPharmacy: v}))} /></label>
                </div>
                <div className="flex flex-col gap-1">
                  <label className="font-medium flex items-center gap-2">Medicaid Billing
                    <Switch checked={!!profileDraft.medicaidBilling} onCheckedChange={v => setProfileDraft((p:any)=>({...p, medicaidBilling: v}))} /></label>
                </div>
                <div className="flex flex-col gap-1">
                  <label className="font-medium flex items-center gap-2">Carve-In
                    <Switch checked={!!profileDraft.carveIn} onCheckedChange={v => setProfileDraft((p:any)=>({...p, carveIn: v}))} /></label>
                </div>
                {profileDraft.medicaidBilling && (
                  <div className="flex flex-col gap-1">
                    <label className="font-medium">Medicaid Method</label>
                    <Select value={profileDraft.medicaidMethod||''} onValueChange={v => setProfileDraft((p:any)=>({...p, medicaidMethod: v}))}>
                      <SelectTrigger className="h-8"><SelectValue placeholder="Select" /></SelectTrigger>
                      <SelectContent>
                        {['by-npi','by-site','both'].map(t=> <SelectItem key={t} value={t}>{t}</SelectItem>)}
                      </SelectContent>
                    </Select>
                  </div>
                )}
                <div className="flex flex-col gap-1">
                  <label className="font-medium">Inventory Type</label>
                  <Select value={profileDraft.inventoryType||''} onValueChange={v => setProfileDraft((p:any)=>({...p, inventoryType: v}))}>
                    <SelectTrigger className="h-8"><SelectValue placeholder="Select" /></SelectTrigger>
                    <SelectContent>
                      {['virtual','physical'].map(t=> <SelectItem key={t} value={t}>{t}</SelectItem>)}
                    </SelectContent>
                  </Select>
                </div>
                <div className="flex flex-col gap-1">
                  <label className="font-medium flex items-center gap-2">Virtual Replenishment
                    <Switch checked={!!profileDraft.usesVirtualReplenishment} onCheckedChange={v => setProfileDraft((p:any)=>({...p, usesVirtualReplenishment: v}))} /></label>
                </div>
              </div>
              <div className="flex gap-2 pt-2">
                <Button size="sm" onClick={async ()=> { const updated = await saveProfile(profileDraft); setDoc(updated); toast({ title:'Profile saved'}); }}>Save Profile</Button>
              </div>
              {doc?.profile?.gpoProhibited && <div className="text-[10px] text-amber-600">GPO Prohibited based on hospital type.</div>}
            </Card>
            <Card className="p-4 space-y-2 text-sm">
              <h3 className="font-medium">Backups</h3>
              <ol className="list-decimal ml-5 space-y-1">
                {backups.slice().reverse().map(b => (
                  <li key={b.id} className="flex justify-between items-center gap-2">
                    <span>v{b.version} {new Date(b.createdAt).toLocaleString()}</span>
                    <Button size="sm" variant="outline" onClick={async () => { const snap = await loadBackup(b.id); if (snap) { setDoc(snap); setEdit(Object.fromEntries(snap.sections.map(s=>[s.key,s.content]))); } }}>Load</Button>
                  </li>
                ))}
              </ol>
              <div className="text-[10px] opacity-60">Auto-created on each save (retains last 10)</div>
            </Card>
            <Card className="p-4 space-y-3 text-sm">
              <h3 className="font-medium">Medicare Cost Report (Manual Entry)</h3>
              <McrManualEntry />
            </Card>
            {doc?.auditLog && (
              <Card className="p-4 space-y-2 text-xs">
                <h3 className="font-medium text-sm">Audit Log</h3>
                <div className="max-h-72 overflow-auto pr-2 space-y-1">
                  {doc.auditLog.slice().reverse().map(ev => (
                    <div key={ev.id} className="flex justify-between gap-3 border-b pb-0.5 last:border-none">
                      <div className="flex-1">[{ev.action}] {ev.sectionKey}</div>
                      <div className="text-muted-foreground">{new Date(ev.at).toLocaleString()}</div>
                    </div>
                  ))}
                </div>
              </Card>
            )}
          </div>
        </TabsContent>
      </Tabs>
  </div>
  );
};

export default PoliciesProcedures;
