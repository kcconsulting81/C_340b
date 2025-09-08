import React, { useState } from 'react';
import { analyzePolicy, diffPolicyVersions } from '../../services/policy/policyAnalyzer';
import { PolicyDocumentRecord, PolicyDocType } from '../../services/policy/policyTypes';
// lightweight id generator to avoid external dependency
function uuid() {
  return 'xxxxxxxx-xxxx-4xxx-yxxx-xxxxxxxxxxxx'.replace(/[xy]/g, function(c) {
    const r = Math.random() * 16 | 0, v = c === 'x' ? r : (r & 0x3 | 0x8);
    return v.toString(16);
  });
}
import { Button } from '../../components/ui/button';
import { Card } from '../../components/ui/card';
import { Textarea } from '../../components/ui/textarea';
import { Tabs, TabsContent, TabsList, TabsTrigger } from '../../components/ui/tabs';
import { Badge } from '../../components/ui/badge';
import { Input } from '../../components/ui/input';

const emptyDoc = (): PolicyDocumentRecord => ({
  id: uuid(),
  title: 'Untitled',
  type: 'policy',
  content: '',
  createdAt: new Date().toISOString(),
  updatedAt: new Date().toISOString(),
});

export const PolicyManager: React.FC = () => {
  const [docs, setDocs] = useState<PolicyDocumentRecord[]>([]);
  const [activeId, setActiveId] = useState<string | null>(null);
  const [view, setView] = useState<'edit' | 'analyze' | 'diff'>('edit');
  const [diffIds, setDiffIds] = useState<{ a?: string; b?: string }>({});

  const active = docs.find(d => d.id === activeId) || null;

  function addDoc(type: PolicyDocType) {
    const d = { ...emptyDoc(), type, title: `New ${type}` };
    setDocs(prev => [...prev, d]);
    setActiveId(d.id);
  }

  function updateDoc(patch: Partial<PolicyDocumentRecord>) {
    if (!active) return;
    setDocs(prev => prev.map(d => d.id === active.id ? { ...d, ...patch, updatedAt: new Date().toISOString() } : d));
  }

  const analysis = active && view === 'analyze' ? analyzePolicy(active) : null;
  const diff = (view === 'diff' && diffIds.a && diffIds.b && diffIds.a !== diffIds.b) ? diffPolicyVersions(
    docs.find(d => d.id === diffIds.a)!,
    docs.find(d => d.id === diffIds.b)!
  ) : null;

  return (
    <div className="space-y-4 p-4">
      <div className="flex gap-2 flex-wrap">
        <Button onClick={() => addDoc('policy')}>New Policy</Button>
        <Button variant="secondary" onClick={() => addDoc('procedure')}>New Procedure</Button>
        <Button variant="secondary" onClick={() => addDoc('sop')}>New SOP</Button>
        <Tabs value={view} onValueChange={v => setView(v as any)}>
          <TabsList>
            <TabsTrigger value="edit">Edit</TabsTrigger>
            <TabsTrigger value="analyze" disabled={!active}>Analyze</TabsTrigger>
            <TabsTrigger value="diff" disabled={docs.length < 2}>Diff</TabsTrigger>
          </TabsList>
        </Tabs>
      </div>
      <div className="flex gap-4">
        <div className="w-64 space-y-2">
          <h3 className="font-semibold text-sm">Documents</h3>
          <div className="space-y-1 max-h-[60vh] overflow-auto pr-1">
            {docs.map(d => (
              <Card key={d.id} className={`p-2 cursor-pointer border ${d.id === activeId ? 'border-primary' : ''}`} onClick={() => setActiveId(d.id)}>
                <div className="flex justify-between items-center text-sm">
                  <span className="truncate" title={d.title}>{d.title}</span>
                  <Badge variant="outline" className="ml-2 text-xxs uppercase">{d.type}</Badge>
                </div>
                <div className="text-[10px] opacity-60 mt-1">v{d.version || '—'}</div>
              </Card>
            ))}
          </div>
        </div>
        <div className="flex-1">
          {view === 'edit' && active && (
            <Card className="p-4 space-y-3">
              <div className="grid grid-cols-2 gap-2">
                <Input value={active.title} onChange={e => updateDoc({ title: e.target.value })} placeholder="Title" />
                <Input value={active.version || ''} onChange={e => updateDoc({ version: e.target.value })} placeholder="Version" />
                <Input value={active.effectiveDate || ''} onChange={e => updateDoc({ effectiveDate: e.target.value })} placeholder="Effective Date (YYYY-MM-DD)" />
                <Input value={active.lastReviewed || ''} onChange={e => updateDoc({ lastReviewed: e.target.value })} placeholder="Last Reviewed (YYYY-MM-DD)" />
              </div>
              <Textarea className="min-h-[50vh]" value={active.content} onChange={e => updateDoc({ content: e.target.value })} placeholder="Write or paste policy text here..." />
            </Card>
          )}
          {view === 'analyze' && analysis && (
            <Card className="p-4 space-y-4">
              <h3 className="font-semibold">Section Coverage</h3>
              <div className="grid md:grid-cols-2 gap-3">
                {analysis.sections.map(sec => (
                  <div key={sec.section} className="border rounded p-2 text-sm space-y-1 bg-muted/30">
                    <div className="flex justify-between items-center">
                      <span className="font-medium">{sec.section}</span>
                      {sec.present ? <Badge className="bg-green-600">Present</Badge> : <Badge variant="destructive">Missing</Badge>}
                    </div>
                    {!sec.present && <div className="text-xs opacity-70">{sec.suggestion}</div>}
                    {sec.present && sec.matches.length > 0 && (
                      <div className="text-[10px] opacity-60 truncate" title={sec.matches.join('\n')}>{sec.matches[0]}</div>
                    )}
                  </div>
                ))}
              </div>
              <div className="text-xs opacity-70">Missing {analysis.missingCount} / {analysis.sections.length}</div>
            </Card>
          )}
          {view === 'diff' && (
            <Card className="p-4 space-y-4">
              <div className="flex gap-2">
                <select aria-label="Select document A" className="border rounded px-2 py-1 text-sm" value={diffIds.a || ''} onChange={e => setDiffIds(prev => ({ ...prev, a: e.target.value || undefined }))}>
                  <option value=''>Select A</option>
                  {docs.map(d => <option key={d.id} value={d.id}>{d.title}</option>)}
                </select>
                <select aria-label="Select document B" className="border rounded px-2 py-1 text-sm" value={diffIds.b || ''} onChange={e => setDiffIds(prev => ({ ...prev, b: e.target.value || undefined }))}>
                  <option value=''>Select B</option>
                  {docs.map(d => <option key={d.id} value={d.id}>{d.title}</option>)}
                </select>
              </div>
              {diff && (
                <div className="space-y-2 max-h-[60vh] overflow-auto text-xs font-mono">
                  {diff.changes.slice(0, 500).map(ch => (
                    <div key={ch.index} className="border rounded p-1">
                      <div className="opacity-60">Line {ch.index + 1}</div>
                      <div className="text-red-600 whitespace-pre-wrap">- {ch.a || ''}</div>
                      <div className="text-green-600 whitespace-pre-wrap">+ {ch.b || ''}</div>
                    </div>
                  ))}
                  {diff.changes.length === 0 && <div>No differences.</div>}
                </div>
              )}
            </Card>
          )}
          {!active && view === 'edit' && (
            <div className="text-sm opacity-70">Create or select a document to begin.</div>
          )}
        </div>
      </div>
    </div>
  );
};

export default PolicyManager;
