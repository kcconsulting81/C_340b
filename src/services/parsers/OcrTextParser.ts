import { ParsedFile } from "./FileParsers";

type Delimiter = "," | "\t" | "|" | "space";
type DelimiterOrAuto = Delimiter | "auto";

export type OCRParseOptions = {
	delimiter?: DelimiterOrAuto;
	headerRow?: number | "auto"; // 0-based index within non-empty lines
	trim?: boolean;
	minWhitespaceGroup?: number; // for space-delimited detection, default 2
	ruleLineAsRowBreak?: boolean; // treat lines of dashes/underscores as separators (default true)
};

const normalizeHeader = (h: string, used: Set<string>): string => {
	let s = h
		.toLowerCase()
		.replace(/[#%]/g, "")
		.replace(/[^a-z0-9]+/g, " ")
		.trim()
		.replace(/\s+/g, "_");
	if (!s) s = "col";
	let name = s;
	let i = 2;
	while (used.has(name)) {
		name = `${s}_${i++}`;
	}
	used.add(name);
	return name;
};

function inferDelimiter(lines: string[]): Delimiter {
	// Count separators on first few lines
	const sample = lines.slice(0, 8);
	const candidates: Array<{
		key: "," | "\t" | "|" | "space";
		score: number;
	}> = [
		{ key: ",", score: 0 },
		{ key: "\t", score: 0 },
		{ key: "|", score: 0 },
		{ key: "space", score: 0 },
	];
	const escapeRegexSpecialChars = (s: string) => s.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
	const sepCount = (l: string, sep: string) => (l.match(new RegExp(escapeRegexSpecialChars(sep), "g")) || []).length;
	for (const l of sample) {
		candidates[0].score += sepCount(l, ",");
		candidates[1].score += sepCount(l, "\t");
		candidates[2].score += sepCount(l, "|");
		// space heuristic: count groups of 2+ spaces
		candidates[3].score += (l.match(/\s{2,}/g) || []).length;
	}
	candidates.sort((a, b) => b.score - a.score);
	return candidates[0].key;
}
function splitLine(line: string, mode: Delimiter, minWhitespaceGroup = 2): string[] {
	if (mode === "space") return line.split(new RegExp("\\s{" + minWhitespaceGroup + ",}")).map((s) => s.trim());
	const sep = mode;
	return line.split(sep).map((s) => s.trim());
}

function looksLikeHeader(tokens: string[]): boolean {
	if (tokens.length === 0) return false;
	let alphaish = 0;
	let numericish = 0;
	tokens.forEach((t) => {
		const hasAlpha = /[a-z]/i.test(t);
		const isMostlyNum = /^[-+]?\d+[\d,./-]*$/.test(t) && !hasAlpha;
		if (hasAlpha) alphaish++;
		if (isMostlyNum) numericish++;
	});
	// header often has more alpha tokens than numeric
	return alphaish >= Math.ceil(tokens.length / 2) && alphaish >= 1 && alphaish > numericish;
}

export function parseOCRText(text: string, opts: OCRParseOptions = {}): ParsedFile {
	const { delimiter = "auto", headerRow = "auto", trim = true, minWhitespaceGroup = 2, ruleLineAsRowBreak = true } = opts;
	const rawLines = text.replace(/\r\n?/g, "\n").split("\n");
	const ruleLineRegex = /^[\s\-_=–—─]+$/; // unicode dashes/lines
	const cleaned: string[] = [];
	for (let i=0;i<rawLines.length;i++) {
		let line = trim ? rawLines[i].trim() : rawLines[i];
		if (!line) continue;
		if (ruleLineAsRowBreak && ruleLineRegex.test(line) && line.replace(/[\s]/g, "").length >= 3) {
			// Skip storing the rule line entirely; acts as a natural boundary already since we work line-by-line.
			continue;
		}
		cleaned.push(line);
	}
	const lines = cleaned;
	const uniqueId = typeof crypto !== "undefined" && typeof crypto.randomUUID === "function"
		? crypto.randomUUID()
		: `${Date.now()}_${Math.floor(Math.random() * 1e6)}`;
	if (lines.length === 0) return { kind: "table", name: `ocr_parsed_${uniqueId}.txt`, rows: [] };
	const getDelimiterMode = (delimiter: DelimiterOrAuto, lines: string[]): Delimiter => {
		if (delimiter === "auto") return inferDelimiter(lines);
		return delimiter as Delimiter;
	};
	const mode: Delimiter = getDelimiterMode(delimiter, lines);

	// Tokenize lines
	const tokenLines = lines.map((l) => splitLine(l, mode, minWhitespaceGroup));
	const maxCols = Math.max(...tokenLines.map((t) => t.length));
	const filtered = tokenLines.filter((t) => t.length > 1 || maxCols === 1);

	// Determine header index
	let headerIdx: number = 0;
	if (headerRow === "auto") {
		// Find first line with header-like tokens and near max columns
		const idx = filtered.findIndex((t) => looksLikeHeader(t) && t.length >= Math.max(2, Math.floor(maxCols * 0.6)));
		headerIdx = idx >= 0 ? idx : 0;
	} else if (typeof headerRow === "number") {
		headerIdx = Math.max(0, Math.min(headerRow, filtered.length - 1));
	}

	const headerTokens = filtered[headerIdx] || [];
	const used = new Set<string>();
	const headers = headerTokens.map((h) => normalizeHeader(h, used));

	const rows: Record<string, unknown>[] = [];
	for (let i = headerIdx + 1; i < filtered.length; i++) {
		const rowTokens = filtered[i];
		if (rowTokens.length === 0) continue;
		const obj: Record<string, unknown> = {};
		const len = Math.min(headers.length, rowTokens.length);
		for (let c = 0; c < len; c++) {
			obj[headers[c]] = rowTokens[c];
		}
		// pad missing columns with empty string
		for (let c = len; c < headers.length; c++) {
			obj[headers[c]] = "";
		}
		rows.push(obj);
	}

	return { kind: "table", name: `ocr_parsed_${uniqueId}.txt`, rows };
}

