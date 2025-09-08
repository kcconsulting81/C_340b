import React, { useCallback, useEffect, useRef, useState } from 'react';
import { Card } from '@/components/ui/card';
import { Button } from '@/components/ui/button';
import { Progress as ProgressBar } from '@/components/ui/progress';
import { useToast } from '@/hooks/use-toast';
import { recognizeImage } from '@/services/ocr/TesseractService';
import { parseOCRText } from '@/services/parsers/OcrTextParser';
import type { ParsedFile } from '@/services/parsers/FileParsers';

interface MultiImageOcrUploaderProps {
  label?: string;
  onParsed: (parsed: ParsedFile) => void;
  maxImages?: number;
}

type ImgEntry = {
  id: string;
  file: File;
  url: string;
  status: 'pending' | 'processing' | 'done' | 'error';
  text?: string;
  progress?: number; // 0..100 internal OCR progress
};

export const MultiImageOcrUploader: React.FC<MultiImageOcrUploaderProps> = ({ label = 'Paste or drop images', onParsed, maxImages = 400 }) => {
  const { toast } = useToast();
  const [images, setImages] = useState<ImgEntry[]>([]);
  const [overallProgress, setOverallProgress] = useState<number>(0);
  const [phase, setPhase] = useState<'idle' | 'processing' | 'done'>('idle');
  const [cancelled, setCancelled] = useState(false);
  const abortRef = useRef<{ cancelled: boolean }>({ cancelled: false });
  const inputRef = useRef<HTMLInputElement | null>(null);

  const addFiles = useCallback((fileList: FileList | File[]) => {
    const files = Array.from(fileList);
    const newEntries: ImgEntry[] = [];
    for (const f of files) {
      if (!f.type.startsWith('image/')) continue;
      if (images.length + newEntries.length >= maxImages) break;
      newEntries.push({ id: crypto.randomUUID(), file: f, url: URL.createObjectURL(f), status: 'pending' });
    }
    if (newEntries.length) {
      setImages(prev => [...prev, ...newEntries]);
      toast({ title: 'Images added', description: `${newEntries.length} image(s)` });
    }
  }, [images.length, maxImages, toast]);

  const handlePaste = useCallback((e: ClipboardEvent) => {
    if (!e.clipboardData) return;
    const items = e.clipboardData.items;
    const files: File[] = [];
    for (const item of items) {
      if (item.kind === 'file') {
        const f = item.getAsFile();
        if (f && f.type.startsWith('image/')) files.push(f);
      }
    }
    if (files.length) {
      e.preventDefault();
      addFiles(files);
    }
  }, [addFiles]);

  useEffect(() => {
    window.addEventListener('paste', handlePaste);
    return () => window.removeEventListener('paste', handlePaste);
  }, [handlePaste]);

  const removeImage = (id: string) => {
    setImages(prev => prev.filter(i => i.id !== id));
  };

  const clearAll = () => {
    setImages([]);
    setOverallProgress(0);
    setPhase('idle');
    setCancelled(false);
  };

  const processAll = async () => {
    if (!images.length) return;
    setPhase('processing');
    setCancelled(false);
    abortRef.current.cancelled = false;
    let aggregateText = '';
    const CONCURRENCY = 3; // small pool to speed up but avoid memory spikes
    let index = 0;

    const results: { id: string; text: string }[] = [];

    const worker = async () => {
      while (index < images.length && !abortRef.current.cancelled) {
        const current = images[index++];
        setImages(prev => prev.map(img => img.id === current.id ? { ...img, status: 'processing', progress: 0 } : img));
        try {
          const res = await recognizeImage(current.url, {
            language: 'eng',
            onProgress: p => {
              setImages(prev => prev.map(img => img.id === current.id ? { ...img, progress: Math.round((p.progress || 0) * 100) } : img));
            }
          });
          results.push({ id: current.id, text: res.text || '' });
          setImages(prev => prev.map(img => img.id === current.id ? { ...img, status: 'done', text: res.text, progress: 100 } : img));
        } catch (e) {
          console.error('OCR failed', e);
          setImages(prev => prev.map(img => img.id === current.id ? { ...img, status: 'error' } : img));
        }
        const doneCount = results.length + images.filter(i=>i.status==='error').length;
        setOverallProgress(Math.round((doneCount / images.length) * 100));
        await new Promise(r => setTimeout(r, 0));
      }
    };

    await Promise.all(Array.from({ length: Math.min(CONCURRENCY, images.length) }, () => worker()));

    if (!abortRef.current.cancelled) {
      // Preserve order as originally added
      for (const img of images) {
        const r = results.find(x => x.id === img.id);
        if (r) aggregateText += r.text.trim() + '\n';
      }
      const parsed = parseOCRText(aggregateText, { delimiter: 'auto', headerRow: 'auto' });
      onParsed({ kind: 'table', name: 'combined_images_ocr', rows: (parsed.kind === 'table' ? parsed.rows : []) });
      toast({ title: 'OCR complete', description: 'Table generated' });
      setPhase('done');
    } else {
      toast({ title: 'OCR cancelled', variant: 'destructive' });
      setPhase('idle');
    }
  };

  const cancel = () => {
    abortRef.current.cancelled = true;
    setCancelled(true);
  };

  const dropHandlers = {
    onDragOver: (e: React.DragEvent) => { e.preventDefault(); },
    onDrop: (e: React.DragEvent) => { e.preventDefault(); addFiles(e.dataTransfer.files); },
  };

  return (
    <Card className="p-4 space-y-4" aria-label="Multi image OCR uploader">
      <div className="flex items-center justify-between">
        <h3 className="text-sm font-medium">{label}</h3>
        <div className="flex gap-2">
          <Button size="sm" variant="secondary" onClick={() => inputRef.current?.click()}>Add Images</Button>
          <Button size="sm" variant="outline" onClick={clearAll} disabled={!images.length || phase==='processing'}>Clear</Button>
          {phase !== 'processing' && <Button size="sm" onClick={processAll} disabled={!images.length}>Process ({images.length})</Button>}
          {phase === 'processing' && <Button size="sm" variant="destructive" onClick={cancel}>Cancel</Button>}
        </div>
      </div>
      <div {...dropHandlers} className="border border-dashed rounded-md p-4 text-xs text-muted-foreground flex flex-col items-center justify-center gap-2 cursor-pointer"
           onClick={() => inputRef.current?.click()}>
        <p>Paste (Ctrl+V) or drop images here.</p>
        <p className="text-[10px]">Supported: PNG, JPG. You can add more before processing.</p>
      </div>
      {images.length > 0 && (
        <div className="grid grid-cols-2 md:grid-cols-4 gap-3 max-h-72 overflow-auto pr-1">
          {images.map(img => (
            <div key={img.id} className="relative border rounded-sm overflow-hidden">
              <img src={img.url} alt="uploaded" className="object-cover w-full h-28" />
              <div className="absolute top-1 left-1 bg-black/50 text-[10px] px-1 rounded text-white">
                {img.status === 'pending' && 'pending'}
                {img.status === 'processing' && `${img.progress || 0}%`}
                {img.status === 'done' && 'done'}
                {img.status === 'error' && 'error'}
              </div>
              {phase !== 'processing' && (
                <button onClick={() => removeImage(img.id)}
                        className="absolute top-1 right-1 bg-black/60 text-white text-[10px] px-1 rounded hover:bg-black/80">✕</button>
              )}
            </div>
          ))}
        </div>
      )}
      {phase === 'processing' && (
        <div className="space-y-1">
          <div className="flex justify-between text-xs text-muted-foreground">
            <span>Processing images… {overallProgress}%</span>
            <span>{images.filter(i=>i.status==='done').length} / {images.length}</span>
          </div>
          <ProgressBar value={overallProgress} className="h-2" />
        </div>
      )}
      {cancelled && <p className="text-xs text-destructive">Cancelled</p>}
      <input ref={inputRef} type="file" accept="image/*" multiple hidden onChange={e => addFiles(e.target.files || [])} />
    </Card>
  );
};
