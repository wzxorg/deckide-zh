export interface CsvParseResult {
  rows: string[][];
  delimiter: string;
  columnCount: number;
  truncatedRows: boolean;
  truncatedColumns: boolean;
}

export interface CsvParseOptions {
  delimiter?: string;
  maxRows?: number;
  maxColumns?: number;
  signal?: AbortSignal;
  onProgress?: (rowCount: number) => void;
}

export const CSV_DEFAULT_MAX_ROWS = 200000;
export const CSV_DEFAULT_MAX_COLUMNS = 200;

const YIELD_INTERVAL_MS = 16;
const CHECK_EVERY_CHARS = 2048;

function createAbortError(): Error {
  try {
    return new DOMException('CSV parsing aborted', 'AbortError');
  } catch {
    const error = new Error('CSV parsing aborted');
    error.name = 'AbortError';
    return error;
  }
}

export function isAbortError(error: unknown): boolean {
  return (error as { name?: string } | null)?.name === 'AbortError';
}

export function detectCsvDelimiter(text: string, preferred?: string): string {
  if (preferred) return preferred;
  const counts: Record<string, number> = { ',': 0, ';': 0, '\t': 0 };
  let inQuotes = false;
  const start = text.charCodeAt(0) === 0xfeff ? 1 : 0;

  for (let i = start; i < text.length; i++) {
    const ch = text[i];
    if (ch === '"') {
      inQuotes = !inQuotes;
      continue;
    }
    if (inQuotes) continue;
    if (ch === '\n' || ch === '\r') break;
    if (ch in counts) counts[ch]++;
  }

  let best = ',';
  let bestCount = 0;
  for (const candidate of [',', ';', '\t']) {
    if (counts[candidate] > bestCount) {
      best = candidate;
      bestCount = counts[candidate];
    }
  }
  return best;
}

export async function parseCsv(
  text: string,
  options: CsvParseOptions = {}
): Promise<CsvParseResult> {
  const maxRows = options.maxRows ?? CSV_DEFAULT_MAX_ROWS;
  const maxColumns = options.maxColumns ?? CSV_DEFAULT_MAX_COLUMNS;
  const delimiter = detectCsvDelimiter(text, options.delimiter);
  const signal = options.signal;

  const rows: string[][] = [];
  let row: string[] = [];
  let field = '';
  let inQuotes = false;
  let fieldStarted = false;
  let rowHasData = false;
  let columnCount = 0;
  let truncatedRows = false;
  let truncatedColumns = false;
  let stopped = false;
  let lastYield = performance.now();
  let sinceCheck = 0;

  const pushField = () => {
    if (row.length < maxColumns) {
      row.push(field);
      if (row.length > columnCount) columnCount = row.length;
    } else {
      truncatedColumns = true;
    }
    field = '';
    fieldStarted = false;
  };

  const finishRow = () => {
    if (!rowHasData && row.length === 0 && field === '') {
      return;
    }
    pushField();
    if (rows.length >= maxRows) {
      truncatedRows = true;
      stopped = true;
      return;
    }
    rows.push(row);
    row = [];
    rowHasData = false;
  };

  let i = text.charCodeAt(0) === 0xfeff ? 1 : 0;
  const length = text.length;

  while (i < length) {
    const ch = text.charCodeAt(i);

    if (inQuotes) {
      if (ch === 34) {
        if (i + 1 < length && text.charCodeAt(i + 1) === 34) {
          field += '"';
          i += 2;
        } else {
          inQuotes = false;
          i += 1;
        }
      } else {
        field += text[i];
        i += 1;
      }
    } else if (ch === 34 && !fieldStarted) {
      inQuotes = true;
      fieldStarted = true;
      rowHasData = true;
      i += 1;
    } else if (text[i] === delimiter) {
      pushField();
      rowHasData = true;
      i += 1;
    } else if (ch === 10 || ch === 13) {
      if (ch === 13 && i + 1 < length && text.charCodeAt(i + 1) === 10) {
        i += 1;
      }
      finishRow();
      i += 1;
      if (stopped) break;
    } else {
      field += text[i];
      fieldStarted = true;
      rowHasData = true;
      i += 1;
    }

    sinceCheck++;
    if (sinceCheck >= CHECK_EVERY_CHARS) {
      sinceCheck = 0;
      if (signal?.aborted) throw createAbortError();
      if (performance.now() - lastYield >= YIELD_INTERVAL_MS) {
        options.onProgress?.(rows.length);
        await new Promise((resolve) => setTimeout(resolve, 0));
        if (signal?.aborted) throw createAbortError();
        lastYield = performance.now();
      }
    }
  }

  if (!stopped && (rowHasData || row.length > 0 || field !== '')) {
    finishRow();
  }

  return { rows, delimiter, columnCount, truncatedRows, truncatedColumns };
}
