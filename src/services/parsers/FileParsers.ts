import Papa from "papaparse";

// Threshold for average tokens per page to trigger OCR fallback
const AVG_TOKENS_PER_PAGE_OCR_THRESHOLD = 5;

// Magic number for extremely low token density detection
const EXTREMELY_LOW_TOKEN_DENSITY_THRESHOLD = 5;

export type ParsedFile =
  | { kind: "table"; name: string; rows: Record<string, unknown>[] }
  | { kind: "text"; name: string; text: string };

export type ParseProgress =
  | { stage: "start"; file: string }
  | { stage: "csv"; processedBytes: number; totalBytes: number; percent: number }
  | { stage: "pdf"; page: number; total: number }
  | { stage: "ocr"; page: number; total: number }
  | { stage: "done"; file: string };

export type ParseOptions = { onProgress?: (p: ParseProgress) => void; pdfHeaderOverride?: number; signal?: AbortSignal; forceOCR?: boolean };

export async function parseFileWithProgress(file: File, opts: ParseOptions = {}): Promise<ParsedFile> {
  const ext = file.name.toLowerCase().split(".").pop() || "";

  opts.onProgress?.({ stage: "start", file: file.name });
  const imageExts = ["png","jpg","jpeg","gif","bmp","tif","tiff","webp"]; 
  if (imageExts.includes(ext)) return parseImageWithOCR(file, opts);
  if (ext === "csv") return parseCSV(file, opts.onProgress);
  if (ext === "xlsx" || ext === "xls") return parseXLSX(file);
  if (ext === "pdf") return parsePDFWithProgress(file, opts.onProgress, opts.pdfHeaderOverride, opts.signal, opts.forceOCR);
  if (ext === "docx") return parseDOCX(file);

  // Fallback: read as text
  const text = await file.text();
  opts.onProgress?.({ stage: "done", file: file.name });
  return { kind: "text", name: file.name, text };
}

export async function parseFile(file: File): Promise<ParsedFile> {
  return parseFileWithProgress(file);
}

async function parseCSV(file: File, onProgress?: (p: ParseProgress) => void): Promise<ParsedFile> {
  return new Promise((resolve, reject) => {
    const rows: Record<string, unknown>[] = [];
    const totalBytes = file.size > 0 ? file.size : 1;
    let lastEmit = 0;
    Papa.parse<Record<string, unknown>>(file, {
      header: true,
      skipEmptyLines: true,
      chunk: (results, parser) => {
        for (const r of results.data) {
          if (r && typeof r === 'object') rows.push(r as Record<string, unknown>);
        }
        const processedBytes = (results.meta.cursor || 0);
        const percent = Math.min(100, Math.round((processedBytes / totalBytes) * 100));
        const now = Date.now();
        if (onProgress && (percent === 100 || now - lastEmit > 200)) { // throttle ~5/sec
          onProgress({ stage: 'csv', processedBytes, totalBytes, percent });
          lastEmit = now;
        }
      },
      error: err => reject(err),
      complete: () => {
        onProgress?.({ stage: 'done', file: file.name });
        resolve({ kind: 'table', name: file.name, rows });
      }
    });
  });
}

async function parseXLSX(file: File): Promise<ParsedFile> {
  const XLSX = await import("xlsx");
  const buf = await file.arrayBuffer();
  const wb = XLSX.read(buf, { type: "array" });
  const sheet = wb.Sheets[wb.SheetNames[0]];
  const rows = XLSX.utils.sheet_to_json(sheet, { defval: "" }) as Record<string, unknown>[];
  return { kind: "table", name: file.name, rows: rows.map((r) => r as Record<string, unknown>) };
}

async function parsePDFWithProgress(file: File, onProgress?: (p: ParseProgress) => void, headerOverride?: number, signal?: AbortSignal, forceOCR?: boolean): Promise<ParsedFile> {
  const { GlobalWorkerOptions, getDocument } = await import("pdfjs-dist");
  GlobalWorkerOptions.workerSrc = new URL(
    "pdfjs-dist/build/pdf.worker.min.mjs",
    import.meta.url
  ).toString();

  const data = await file.arrayBuffer();
  const pdf = await getDocument({ data }).promise;

  // Fast path: forced OCR skips positional extraction entirely
  if (forceOCR) {
    try {
      const ocrText = await ocrEntirePDF(pdf, Math.min(pdf.numPages, 300), onProgress, signal);
      const { parseOCRText } = await import("./OcrTextParser");
      const parsed = parseOCRText(ocrText, { delimiter: "auto", headerRow: "auto" });
      onProgress?.({ stage: "done", file: file.name });
      return { kind: "table", name: file.name, rows: (parsed.kind === "table" ? parsed.rows : []) };
    } catch (e) {
      console.warn("Forced OCR path failed, returning text", e);
      onProgress?.({ stage: "done", file: file.name });
      return { kind: "text", name: file.name, text: "FORCED_OCR_FAILED" };
    }
  }
  // Try positional extraction across pages, processing sequentially to limit memory
  const maxPages = Math.min(pdf.numPages, 300);
  type TxtItem = { str?: string; transform?: number[]; width?: number; height?: number };
  const Y_TOL = 3; // PDF units; tweak if needed
  type Line = { y: number; items: { x: number; str: string }[] };
  const allLines: Line[] = [];
  const globalTokens: { y: number; x: number; w: number; h: number; str: string }[] = [];
  let yBase = 0;
  for (let i = 1; i <= maxPages; i++) {
    if (signal?.aborted) {
      return { kind: "text", name: file.name, text: "PARSING_CANCELLED" };
    }
    const page = await pdf.getPage(i);
    const viewport = page.getViewport({ scale: 1 });
    const content = await page.getTextContent();
    const tokens: { x: number; y: number; w: number; h: number; str: string }[] = [];
    for (const it of content.items as TxtItem[]) {
      const s = (it.str || "").trim();
      if (!s) continue;
      const tr = it.transform || [1, 0, 0, 1, 0, 0];
      const x = tr[4] || 0;
      const y = tr[5] || 0;
      tokens.push({ x, y, w: Number(it.width || 0), h: Number(it.height || 0), str: s });
    }
    tokens.sort((a, b) => (b.y - a.y) || (a.x - b.x));
    for (const it of tokens) {
      const yGlobal = yBase + it.y;
      let line = allLines.find((ln) => Math.abs(ln.y - yGlobal) <= Y_TOL);
      if (!line) {
        line = { y: yGlobal, items: [] };
        allLines.push(line);
      }
      line.items.push({ x: it.x + it.w / 2, str: it.str });
      globalTokens.push({ y: yGlobal, x: it.x + it.w / 2, w: it.w, h: it.h, str: it.str });
    }
    yBase += viewport.height + 100; // separate pages
    // Yield control every 10 pages to prevent blocking
    if (i % 10 === 0) {
      await new Promise((resolve) => setTimeout(resolve, 0));
    }
  // Report progress every page
  onProgress?.({ stage: "pdf", page: i, total: maxPages });
  }
  // Normalize and sort lines top-to-bottom, left-to-right
  allLines.sort((a, b) => b.y - a.y);
  allLines.forEach((ln) => ln.items.sort((a, b) => a.x - b.x));

  // If no line has >=2 tokens, attempt a second pass with larger Y tolerance (adaptive regroup)
  if (!allLines.some((l) => l.items.length >= 2) && globalTokens.length > 0) {
    const ADAPT_Y_TOL = 6;
    const regroup: Line[] = [];
    for (const t of globalTokens) {
      let line = regroup.find((ln) => Math.abs(ln.y - t.y) <= ADAPT_Y_TOL);
      if (!line) { line = { y: t.y, items: [] }; regroup.push(line); }
      line.items.push({ x: t.x, str: t.str });
    }
    regroup.sort((a, b) => b.y - a.y);
    regroup.forEach((ln) => ln.items.sort((a, b) => a.x - b.x));
    if (regroup.some((l) => l.items.length >= 2)) {
      // Replace lines with regrouped version
      allLines.length = 0;
      allLines.push(...regroup);
    }
  }

  // Detect header line: among first 50 lines, choose one with max item count (>=2)
  let headerIdx = (() => {
    let idx = -1;
    let best = 0;
    const limit = Math.min(50, allLines.length);
    for (let i = 0; i < limit; i++) {
      const cnt = allLines[i].items.length;
      if (cnt > best && cnt >= 2) { best = cnt; idx = i; }
    }
    return idx;
  })();

  if (typeof headerOverride === 'number' && headerOverride >= 0 && headerOverride < allLines.length) {
    const line = allLines[headerOverride];
    if (line.items.length >= 2) headerIdx = headerOverride;
  }

  if (headerIdx === -1) {
    // If extremely low token density (likely image-based PDF), attempt OCR fallback
    const avgTokensPerPage = globalTokens.length / Math.max(1, maxPages);
    if (avgTokensPerPage < EXTREMELY_LOW_TOKEN_DENSITY_THRESHOLD) {
      try {
        const ocrText = await ocrEntirePDF(pdf, maxPages, onProgress, signal);
        // Dynamically import whitespace/ocr text parser
        const { parseOCRText } = await import("./OcrTextParser");
        const parsed = parseOCRText(ocrText, { delimiter: "auto", headerRow: "auto" });
        if (parsed.kind === "table" && parsed.rows.length > 0) {
          onProgress?.({ stage: "done", file: file.name });
          // rename to original file context
          return { kind: "table", name: file.name, rows: parsed.rows };
        }
        return { kind: "text", name: file.name, text: ocrText };
      } catch (err) {
        console.warn("OCR fallback failed", err);
        // Continue to simple fallback
      }
    }
    // No multi-token lines detected; provide raw text fallback note (positional failure)
    const fallbackText = globalTokens
      .sort((a, b) => b.y - a.y || a.x - b.x)
      .map(t => t.str)
      .join(" ");
    return {
      kind: "text",
      name: file.name,
      text: `NO_TABLE_LINES_DETECTED\n${fallbackText}`
    };
  }

  if (headerIdx >= 0) {
    // Build header cells per column by grouping adjacent tokens into columns using a gap threshold
    const headerLine = allLines[headerIdx];
    const hItems = headerLine.items; // sorted by x
    // Compute gaps between adjacent centers
    const gaps: number[] = [];
    for (let i = 0; i < hItems.length - 1; i++) gaps.push(Math.max(0, hItems[i + 1].x - hItems[i].x));
    const median = (arr: number[]) => {
      if (arr.length === 0) return 0;
      const s = [...arr].sort((a, b) => a - b);
      const m = Math.floor(s.length / 2);
      return s.length % 2 ? s[m] : (s[m - 1] + s[m]) / 2;
    };
    const gapMedian = median(gaps);
    const GAP_THRESHOLD = gapMedian * 1.75 + 1; // +1 to avoid zero threshold
    type ColGroup = { items: { x: number; str: string }[] };
    const colGroups: ColGroup[] = [];
  let currentHeaderGroup: ColGroup = { items: [] };
    for (let i = 0; i < hItems.length; i++) {
      if (i === 0) {
        currentHeaderGroup.items.push(hItems[i]);
        continue;
      }
      const gap = hItems[i].x - hItems[i - 1].x;
      if (gap > GAP_THRESHOLD) {
        colGroups.push(currentHeaderGroup);
        currentHeaderGroup = { items: [hItems[i]] };
      } else {
        currentHeaderGroup.items.push(hItems[i]);
      }
    }
    if (currentHeaderGroup.items.length > 0) colGroups.push(currentHeaderGroup);

    const headerCenters = colGroups.map((g) => g.items.reduce((sum, it) => sum + it.x, 0) / g.items.length);
    const headerNamesRaw = colGroups.map((g) => g.items.map((it) => it.str).join(" "));
    const normalize = (h: string, used: Set<string>) => {
      let s = h.toLowerCase().replace(/[#%]/g, "").replace(/[^a-z0-9]+/g, " ").trim().replace(/\s+/g, "_");
      if (!s) s = "col";
      let name = s; let i = 2;
      while (used.has(name)) name = `${s}_${i++}`;
      used.add(name);
      return name;
    };
    const used = new Set<string>();
    const headers = headerNamesRaw.map((h) => normalize(h, used));
    // Build column boundaries as midpoints between adjacent centers
    const boundaries: number[] = [];
    for (let i = 0; i < headerCenters.length - 1; i++) {
      boundaries.push((headerCenters[i] + headerCenters[i + 1]) / 2);
    }

    const assignCol = (x: number) => {
      // Return index 0..headers.length-1 based on boundaries
      for (let i = 0; i < boundaries.length; i++) {
        if (x < boundaries[i]) return i;
      }
      return headers.length - 1;
    };

    // Build rows from lines after header with grouping and detail fields for first three columns
    const rows: Record<string, unknown>[] = [];
    const MAIN_THRESH = Math.max(4, Math.ceil(headers.length * 0.5));
  let currentRow: Record<string, string> | null = null;
    let detail: string[] = ["", "", ""]; // details for columns 0..2
    const pushCurrent = () => {
  if (!currentRow) return;
      // Add detail fields with generic names or heuristic aliases
      const detailKeys = [
        headers[0] ? `${headers[0]}_detail` : "col1_detail",
        headers[1] ? `${headers[1]}_detail` : "col2_detail",
        headers[2] ? `${headers[2]}_detail` : "col3_detail",
      ];
      // Heuristic aliasing for common patterns
      const h0 = (headers[0] || "").toLowerCase();
      const h1 = (headers[1] || "").toLowerCase();
      const h2 = (headers[2] || "").toLowerCase();
      const alias0 = h0.includes("order") && h0.includes("id") ? "ordering_provider" : detailKeys[0];
      const alias1 = h1.includes("order") && h1.includes("date") ? "order_type" : detailKeys[1];
      const alias2 = h2.includes("display") && h2.includes("name") ? "medication_name" : detailKeys[2];
  (currentRow as Record<string, unknown>)[alias0] = detail[0].trim();
  (currentRow as Record<string, unknown>)[alias1] = detail[1].trim();
  (currentRow as Record<string, unknown>)[alias2] = detail[2].trim();
  rows.push(currentRow);
  currentRow = null;
      detail = ["", "", ""];
    };

    for (let i = headerIdx + 1; i < allLines.length; i++) {
      const ln = allLines[i];
      if (ln.items.length === 0) continue;
      const cells = new Array<string>(headers.length).fill("");
      for (const it of ln.items) {
        const c = assignCol(it.x);
        cells[c] = cells[c] ? `${cells[c]} ${it.str}` : it.str;
      }
      if (cells.every((c) => !c)) continue;
      const nonEmptyIdxs = cells.map((c, idx) => ({ idx, c })).filter((x) => x.c && x.c.trim() !== "");
      const isMain = nonEmptyIdxs.length >= MAIN_THRESH;
      if (isMain) {
        if (currentRow) pushCurrent();
        currentRow = {} as Record<string, string>;
        headers.forEach((h, idx) => { (currentRow as Record<string, unknown>)[h] = cells[idx] || ""; });
        continue;
      }
      // Continuation: collect details into first three columns if present; also append into base cells to preserve full text
  if (currentRow) {
        for (const { idx, c } of nonEmptyIdxs) {
          if (idx <= 2) {
            detail[idx] = detail[idx] ? `${detail[idx]} ${c}` : c;
          }
      const key = headers[idx];
      const prev = (currentRow[key] as string) || "";
      (currentRow as Record<string, unknown>)[key] = prev ? `${prev} ${c}` : c;
        }
      }
    }
    if (currentRow) pushCurrent();
    if (rows.length > 0) {
      onProgress?.({ stage: "done", file: file.name });
      return { kind: "table", name: file.name, rows };
    }
  }

  // Fallback to simple text if table extraction failed
  const lineStrings = allLines
    .slice()
    .sort((a, b) => b.y - a.y)
    .map((ln) => ln.items.slice().sort((a, b) => a.x - b.x).map((i) => i.str).join(" "));
  const text = lineStrings.join("\n");
  onProgress?.({ stage: "done", file: file.name });
  return { kind: "text", name: file.name, text };
}

// OCR helper: render each page to canvas and run Tesseract
async function ocrEntirePDF(pdf: any, maxPages: number, onProgress?: (p: ParseProgress) => void, signal?: AbortSignal): Promise<string> {
  // Lazy load tesseract service to avoid initial bundle bloat
  const { recognizeImage } = await import("../ocr/TesseractService");
  let textAggregate = "";
  // We cap OCR pages to avoid huge processing times; users can split if needed.
  const OCR_PAGE_LIMIT = Math.min(maxPages, 100);
  for (let i = 1; i <= OCR_PAGE_LIMIT; i++) {
    if (signal?.aborted) break;
    const page = await pdf.getPage(i);
    const viewport = page.getViewport({ scale: 2 }); // higher scale for better OCR accuracy
    const canvas = document.createElement("canvas");
    const ctx = canvas.getContext("2d");
    if (!ctx) continue;
    canvas.width = viewport.width;
    canvas.height = viewport.height;
    await page.render({ canvasContext: ctx, viewport }).promise;
    const dataUrl = canvas.toDataURL("image/png");
  try {
    const result = await recognizeImage(dataUrl, { language: "eng" });
    textAggregate += (result.text || "") + "\n";
  } catch (e) {
    console.warn("Tesseract recognize failed on page", i, e);
  }
  // Yield between pages
  await new Promise(res => setTimeout(res, 0));
  onProgress?.({ stage: "ocr", page: i, total: OCR_PAGE_LIMIT });
  }
  return textAggregate.trim();
}

async function parseImageWithOCR(file: File, opts: ParseOptions): Promise<ParsedFile> {
  try {
    opts.onProgress?.({ stage: "ocr", page: 1, total: 1 });
    const { recognizeImage } = await import("../ocr/TesseractService");
    const { parseOCRText } = await import("./OcrTextParser");
    const res = await recognizeImage(file, { language: "eng" });
    const recognized = (res.text || "").trim();
    const parsed = parseOCRText(recognized, { delimiter: "auto", headerRow: "auto" });
    if (parsed.kind === "table" && parsed.rows.length > 0) {
      opts.onProgress?.({ stage: "done", file: file.name });
      return { kind: "table", name: file.name, rows: parsed.rows };
    }
    opts.onProgress?.({ stage: "done", file: file.name });
    return { kind: "text", name: file.name, text: recognized };
  } catch (e) {
    console.warn("Image OCR failed", e);
    opts.onProgress?.({ stage: "done", file: file.name });
    return { kind: "text", name: file.name, text: "IMAGE_OCR_FAILED" };
  }
}

async function parseDOCX(file: File): Promise<ParsedFile> {
  const JSZip = (await import("jszip")).default;
  const buf = await file.arrayBuffer();
  const zip = await JSZip.loadAsync(buf);
  const docXml = await zip.file("word/document.xml")?.async("text");
  if (!docXml) return { kind: "text", name: file.name, text: "" };
  // Very naive XML text extraction
  const text = docXml
    .replace(/<w:p[^>]*>/g, "\n")
    .replace(/<[^>]+>/g, "")
    .replace(/&amp;/g, "&")
    .replace(/&lt;/g, "<")
    .replace(/&gt;/g, ">")
    .trim();
  return { kind: "text", name: file.name, text };
}
