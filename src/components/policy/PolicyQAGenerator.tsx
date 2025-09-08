import React, { useEffect, useMemo, useState } from 'react';
import { getQAConfig, generateFromTemplate, computeCompletion, PolicyQuestion } from '@/services/policy/policyQA';
import { Button } from '@/components/ui/button';
import { Textarea } from '@/components/ui/textarea';
import { Input } from '@/components/ui/input';
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select';
import { Badge } from '@/components/ui/badge';
import { saveSection, loadPnp } from '@/services/policy/pnpStore';
import { useToast } from '@/hooks/use-toast';

interface Props { sectionKey: string; }

export const PolicyQAGenerator: React.FC<Props> = ({ sectionKey }) => {
  const { toast } = useToast();
  const [answers, setAnswers] = useState<Record<string, any>>({});
  const [generated, setGenerated] = useState<string>('');
  const [edited, setEdited] = useState<string>('');
  const [loading, setLoading] = useState(true);
  const [templateVersion] = useState(1);
  const cfg = getQAConfig(sectionKey);

  useEffect(() => {
    (async () => {
      const doc = await loadPnp();
  const sec = doc.sections.find(s => s.key === sectionKey);
      if (sec?.qaAnswers) setAnswers(sec.qaAnswers);
  const autofillFlags = (sec as any)?.qaAutofill || {};
  setAutofill(autofillFlags);
      if (sec?.generatedPolicy) {
        setGenerated(sec.generatedPolicy.content);
        setEdited(sec.generatedPolicy.editedContent || sec.generatedPolicy.content);
      }
      setLoading(false);
    })();
  }, [sectionKey]);

  const completion = useMemo(() => cfg ? computeCompletion(cfg, answers) : null, [cfg, answers]);

  if (!cfg) return <div className="text-xs text-muted-foreground">No Q&A configured for this section yet.</div>;
  if (loading) return <div className="text-xs">Loading Q&A...</div>;

  function updateAnswer(id: string, value: any) {
    setAnswers(a => ({ ...a, [id]: value }));
  }

  const [autofill, setAutofill] = useState<Record<string, boolean>>({});

  function renderQuestion(q: PolicyQuestion) {
    switch (q.type) {
      case 'textarea':
        return <Textarea className="text-xs" rows={4} value={answers[q.id] || ''} onChange={e=> updateAnswer(q.id, e.target.value)} placeholder={q.label} />;
      case 'text':
        return <Input className="h-8 text-xs" value={answers[q.id] || ''} onChange={e=> updateAnswer(q.id, e.target.value)} placeholder={q.label} />;
      case 'boolean':
        return (
          <label className="flex gap-2 items-center text-xs">
            <input type="checkbox" checked={!!answers[q.id]} onChange={e=> updateAnswer(q.id, e.target.checked)} /> {q.label}
          </label>
        );
      case 'select':
        return (
          <Select value={answers[q.id] || ''} onValueChange={v => updateAnswer(q.id, v)}>
            <SelectTrigger className="h-8 text-xs">
              <SelectValue placeholder={q.label} />
            </SelectTrigger>
            <SelectContent>
              {(q.options||[]).map(opt => <SelectItem key={opt} value={opt}>{opt}</SelectItem>)}
            </SelectContent>
          </Select>
        );
      default:
        return <Input className="h-8 text-xs" value={answers[q.id] || ''} onChange={e=> updateAnswer(q.id, e.target.value)} placeholder={q.label} />;
    }
  }

  function generate() {
    if (!cfg) return;
    const out = generateFromTemplate(cfg.template, answers);
    setGenerated(out);
    setEdited(out);
  }

  function hashAnswers(obj: Record<string, any>): string {
    try {
      const json = JSON.stringify(obj);
      let encoded: string;
      if (typeof window !== 'undefined') {
        // Use Buffer for base64 encoding in browser via polyfill
        // @ts-ignore
        encoded = window.Buffer
          ? window.Buffer.from(json, 'utf-8').toString('base64')
          : btoa(unescape(encodeURIComponent(json)));
      } else {
        encoded = Buffer.from(json, 'utf-8').toString('base64');
      }
      return encoded.slice(0, 32);
    } catch {
      return 'na';
    }
  }

  async function saveAll() {
    await saveSection(sectionKey, edited || generated, { qaAnswers: answers, generated: { templateVersion, content: generated, editedContent: edited, answersHash: hashAnswers(answers) } });
    toast({ title: 'Saved', description: 'Q&A answers and generated policy stored.' });
  }

  const missing = completion?.missing?.length ? completion.missing : [];

  const [storedHash, setStoredHash] = useState<string|undefined>();
  useEffect(() => { (async () => { const doc = await loadPnp(); const sec = doc.sections.find(s=>s.key===sectionKey); setStoredHash(sec?.generatedPolicy?.answersHash); })(); }, [sectionKey]);
  const currentHash = useMemo(()=> hashAnswers(answers), [answers]);
  const drift = storedHash && currentHash !== storedHash && !!generated;

  function aiSuggest() {
    // Lightweight heuristic filler (no external AI call) – marks suggestions with [AI]
    if (!cfg) return;
    const newAnswers: Record<string, any> = { ...answers };
    cfg.questions.forEach(q => {
      if (q.required && (newAnswers[q.id] === undefined || newAnswers[q.id] === '')) {
        if (q.type === 'boolean') newAnswers[q.id] = true; else {
          newAnswers[q.id] = `[AI] Placeholder answer for: ${q.label}`;
        }
      }
    });
    setAnswers(newAnswers);
    toast({ title: 'AI Suggestions Added', description: 'Review placeholders before generating.' });
  }

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap gap-3 items-center">
        <h3 className="font-medium">Guided Q&A</h3>
        {completion && (
          <Badge variant={completion.percent === 100 ? 'default' : 'secondary'}>
            {completion.percent}% complete
          </Badge>
        )}
        {drift && <Badge variant="destructive">Answers Changed Since Draft</Badge>}
        {missing.length > 0 && <span className="text-xs text-destructive">Missing: {missing.join(', ')}</span>}
      </div>

      <div className="grid md:grid-cols-2 gap-6">
        <div className="space-y-4">
          {cfg.questions.map(q => {
            const isAuto = autofill[q.id];
            const isMissing = q.required && !answers[q.id];
            return (
              <div key={q.id} className={`space-y-1 ${isMissing ? 'border-l-2 border-destructive pl-2' : ''}`}>
                <label className="text-xs font-medium flex gap-2 items-center">
                  {q.label} {q.required && <span className="text-destructive">*</span>} {isAuto && <span className="px-1 py-0.5 rounded bg-muted text-[9px]">auto</span>}
                  {isMissing && <span className="text-[9px] text-destructive">required</span>}
                </label>
                {renderQuestion(q)}
                {q.help && <div className="text-[10px] opacity-60">{q.help}</div>}
              </div>
            );
          })}
          <div className="flex gap-2 flex-wrap">
      <Button size="sm" onClick={generate} disabled={missing.length>0}>Generate Draft</Button>
            <Button size="sm" variant="secondary" onClick={saveAll} disabled={!generated && !edited}>Save & Version</Button>
  <Button size="sm" variant="outline" onClick={aiSuggest} disabled={missing.length===0}>AI Suggest</Button>
            {missing.length>0 && <span className="text-[10px] text-destructive">Answer required (*) fields to enable generation.</span>}
          </div>
        </div>
        <div className="space-y-3">
          <h4 className="font-medium text-sm">Generated Policy Draft</h4>
          {!generated && <div className="text-xs opacity-70">Generate a draft to preview.</div>}
          {generated && (
            <>
              <Textarea className="font-mono text-[11px] min-h-[260px]" value={edited} onChange={e=> setEdited(e.target.value)} />
              <div className="flex gap-2 flex-wrap items-center">
                <Button size="sm" onClick={saveAll}>Save</Button>
                <Button size="sm" variant="outline" onClick={()=> setEdited(generated)}>Reset Edits</Button>
        {drift && <Badge variant="destructive">Answers changed – regen recommended</Badge>}
              </div>
            </>
          )}
        </div>
      </div>
    </div>
  );
};

export default PolicyQAGenerator;
