import React, { useCallback, useEffect, useRef, useState } from 'react'
import type { OCRProgress, OCRResult } from '../../services/ocr/TesseractService'
// Lazy import heavy OCR only when needed
let ocrSvc: typeof import("../../services/ocr/TesseractService") | null = null;
async function getOcr() {
  if (!ocrSvc) ocrSvc = await import("../../services/ocr/TesseractService");
  return ocrSvc;
}
import { Button } from '../ui/button'
import { parseOCRText } from '../../services/parsers/OcrTextParser'
import { Card, CardContent, CardFooter, CardHeader, CardTitle } from '../ui/card'
import { Textarea } from '../ui/textarea'

type Props = {
  onRecognized?: (result: OCRResult) => void
  onParsed?: (parsed: import('../../services/parsers/FileParsers').ParsedFile) => void
  title?: string
}

export default function OcrReader({ onRecognized, onParsed, title = 'OCR Reader' }: Props) {
  const [imageUrl, setImageUrl] = useState<string | null>(null)
  const [progress, setProgress] = useState<OCRProgress | null>(null)
  const [text, setText] = useState('')
  const fileInputRef = useRef<HTMLInputElement | null>(null)

const handleFiles = useCallback(async (files: FileList | null) => {
  if (!files || !files[0]) return;
  const file = files[0];
  // Show preview
  try {
    const url = URL.createObjectURL(file);
    // Revoke previous to avoid leaks
    if (imageUrl) URL.revokeObjectURL(imageUrl);
    setImageUrl(url);
  } catch {}
  const { recognizeImage } = await getOcr();
  const result = await recognizeImage(file, { onProgress: setProgress });
  setText(result.text);
  onRecognized?.(result);
  // Auto-parse so user immediately gets table preview & column mapping
  try {
    const parsed = parseOCRText(result.text);
    onParsed?.(parsed);
  } catch (e) {
    console.error('Auto-parse after OCR failed', e);
  }
}, [onRecognized, onParsed, imageUrl])

  const onDrop = useCallback((e: React.DragEvent) => {
    e.preventDefault()
    handleFiles(e.dataTransfer.files)
  }, [handleFiles])

  const onPaste = useCallback(async (e: React.ClipboardEvent) => {
    const items = e.clipboardData.items
    for (const item of items) {
      if (item.type.startsWith('image/')) {
        const blob = item.getAsFile()
        if (blob) {
          const url = URL.createObjectURL(blob)
          setImageUrl(url)
          const { recognizeImage } = await getOcr();
          const result = await recognizeImage(blob, { onProgress: setProgress })
          setText(result.text)
          onRecognized?.(result)
          try {
            const parsed = parseOCRText(result.text)
            onParsed?.(parsed)
          } catch (e) {
            console.error('Auto-parse (paste) failed', e)
          }
        }
        break
      }
    }
  }, [onRecognized, onParsed])

  const runClipboard = useCallback(async () => {
    try {
  const { recognizeClipboard } = await getOcr();
  const result = await recognizeClipboard({ onProgress: setProgress });
      setText(result.text)
      onRecognized?.(result)
      try {
        const parsed = parseOCRText(result.text)
        onParsed?.(parsed)
      } catch (e) {
        console.error('Auto-parse (clipboard) failed', e)
      }
    } catch (err) {
      console.error(err)
    }
  }, [onRecognized, onParsed])

  useEffect(() => {
    return () => {
      if (imageUrl) URL.revokeObjectURL(imageUrl)
    }
  }, [imageUrl])

  return (
    <Card onPaste={onPaste} onDrop={onDrop} onDragOver={(e)=>e.preventDefault()} className="w-full">
      <CardHeader>
        <CardTitle>{title}</CardTitle>
      </CardHeader>
      <CardContent className="space-y-3">
        <div className="flex gap-2 flex-wrap">
          <input aria-label="Upload image for OCR" ref={fileInputRef} type="file" accept="image/*" className="hidden" onChange={(e)=>handleFiles(e.target.files)} />
          <Button size="sm" variant="secondary" onClick={()=>fileInputRef.current?.click()}>Upload Image</Button>
          <Button size="sm" variant="secondary" onClick={runClipboard}>Read from Clipboard</Button>
        </div>
        <div className="border rounded p-2 h-48 flex items-center justify-center bg-muted/30">
          {imageUrl ? <img src={imageUrl} alt="OCR source" className="max-h-44 object-contain" /> : <span>Drop image here, paste (Ctrl+V), or upload.</span>}
        </div>
        {progress && (
          <div className="text-sm text-muted-foreground">{progress.status} {Math.round((progress.progress||0)*100)}%</div>
        )}
        <Textarea value={text} onChange={(e)=>setText(e.target.value)} className="h-40" placeholder="Recognized text will appear here..." />
      </CardContent>
      <CardFooter className="flex items-center justify-between gap-2 flex-wrap">
        <div className="text-xs text-muted-foreground">OCR powered by Tesseract.js</div>
        <Button size="sm" onClick={()=>{
          const parsed = parseOCRText(text)
          onParsed?.(parsed)
        }}>Parse to Table</Button>
      </CardFooter>
    </Card>
  )
}
