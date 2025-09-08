import Tesseract, { RecognizeResult } from 'tesseract.js'

export type OCRProgress = {
  status: string
  progress: number
}

export type OCRResult = {
  text: string
  confidence: number
  raw: RecognizeResult
}

export type OCROptions = {
  language?: string
  onProgress?: (p: OCRProgress) => void
  // Paths help in Electron to avoid file:// issues. Defaults point to CDN.
  workerPath?: string
  corePath?: string
  langPath?: string
}

const DEFAULTS = {
  language: 'eng',
  workerPath: 'https://unpkg.com/tesseract.js@4.0.2/dist/worker.min.js',
  corePath: 'https://unpkg.com/tesseract.js-core@4.0.2/tesseract-core.wasm.js',
  langPath: 'https://tessdata.projectnaptha.com/4.0.0',
}

type TesseractInput = string | File | Blob | ImageData | HTMLImageElement | HTMLCanvasElement;

export async function recognizeImage(
  image: TesseractInput,
  options: OCROptions = {}
): Promise<OCRResult> {
  const {
    language = DEFAULTS.language,
    onProgress,
    langPath = DEFAULTS.langPath,
  } = options

  interface TesseractLoggerMessage {
    status?: string;
    progress?: number;
  }

  const result = await Tesseract.recognize(image as unknown as string | Tesseract.ImageLike, language, {
    workerPath: options.workerPath ?? DEFAULTS.workerPath,
    corePath: options.corePath ?? DEFAULTS.corePath,
    langPath,
    logger: (m: TesseractLoggerMessage) => {
      if (onProgress && m?.status) {
        onProgress({ status: m.status, progress: m.progress ?? 0 })
      }
    },
  });

  return {
    text: result.data.text,
    confidence: result.data.confidence ?? 0,
    raw: result,
  };
}

// Type guard for clipboard with read method
function hasClipboardRead(navigatorObj: typeof navigator): navigatorObj is typeof navigator & { clipboard: { read: () => Promise<ClipboardItem[]> } } {
  return !!navigatorObj.clipboard && typeof (navigatorObj.clipboard as { read?: unknown }).read === 'function';
}

export async function recognizeClipboard(options: OCROptions = {}): Promise<OCRResult> {
  // Browser/Electron-only. Requires clipboard-read permission.
  if (!hasClipboardRead(navigator)) {
    throw new Error('Clipboard read not supported in this context');
  }
  const items = await navigator.clipboard.read();
  for (const item of items) {
    for (const type of item.types) {
      if (type.startsWith('image/')) {
        const blob = await item.getType(type);
        return recognizeImage(blob, options);
      }
    }
  }
  throw new Error('No image found in clipboard');
}
