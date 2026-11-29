export type Cell = string | number | boolean | Date | null;
export type Table = Cell[][];

/** Delimiters in order of preference: when "," is only a decimal mark, ";" wins a tie. */
const DELIMITERS = [';', '\t', ','];

function columnCounts(line: string, d: string): number {
  let quoted = false;
  let n = 1;
  for (const ch of line) {
    if (ch === '"') quoted = !quoted;
    else if (!quoted && ch === d) n++;
  }
  return n;
}

/** Picks the delimiter whose column count is the most consistent over the first lines (an "sep=;" line is honoured). */
export function detectDelimiter(text: string): string {
  const lines = text
    .replace(/^\uFEFF/, '')
    .split(/\r\n|\n|\r/)
    .filter((l) => l.trim() !== '');
  const hint = /^sep=(.)$/i.exec(lines[0] ?? '');
  if (hint) return hint[1]!;
  const sample = lines.slice(0, 20);
  let best = ',';
  let bestScore = 0;
  for (const d of DELIMITERS) {
    const counts = sample.map((l) => columnCounts(l, d));
    const modal = [...new Set(counts)]
      .map((c) => ({ c, n: counts.filter((x) => x === c).length }))
      .sort((a, b) => b.n - a.n || b.c - a.c)[0];
    const score = modal && modal.c > 1 ? modal.n : 0;
    if (score > bestScore) {
      best = d;
      bestScore = score;
    }
  }
  return best;
}

/** Minimal RFC 4180 CSV parser: quotes, escaped quotes, multi-line cells, CRLF, BOM. Empty cells become null. */
export function parseCsv(input: string, delimiter?: string): Table {
  return parseCsvDetailed(input, delimiter).rows;
}

export interface CsvResult {
  rows: Table;
  /** 1-based source line on which each row starts (blank rows and multi-line cells make this differ from the row index). */
  lines: number[];
  warnings: string[];
}

export function parseCsvDetailed(input: string, delimiter?: string): CsvResult {
  let text = input.replace(/^\uFEFF/, '');
  const sep = delimiter ?? detectDelimiter(text);
  let line = 1;
  if (/^sep=.\r?\n/i.test(text)) {
    text = text.replace(/^sep=.\r?\n/i, '');
    line = 2;
  }
  const rows: Table = [];
  const lines: number[] = [];
  const warnings: string[] = [];
  let row: Cell[] = [];
  let cell = '';
  let quoted = false;
  let wasQuoted = false;
  let rowStart = line;
  const endCell = () => {
    row.push(cell === '' && !wasQuoted ? null : cell);
    cell = '';
    wasQuoted = false;
  };
  const endRow = () => {
    endCell();
    if (row.some((c) => c !== null)) {
      rows.push(row);
      lines.push(rowStart);
    }
    row = [];
  };
  for (let i = 0; i < text.length; i++) {
    const ch = text[i]!;
    if (quoted) {
      if (ch === '"' && text[i + 1] === '"') {
        cell += '"';
        i++;
      } else if (ch === '"') quoted = false;
      else {
        if (ch === '\n') line++;
        cell += ch;
      }
    } else if (ch === '"' && cell === '' && !wasQuoted) {
      // A quote only opens a quoted cell at the very start of the cell: 5" pipe stays text.
      quoted = true;
      wasQuoted = true;
    } else if (ch === sep) endCell();
    else if (ch === '\n' || ch === '\r') {
      if (ch === '\r' && text[i + 1] === '\n') i++;
      endRow();
      line++;
      rowStart = line;
    } else cell += ch;
  }
  if (quoted) warnings.push(`Unterminated quote starting near line ${rowStart}`);
  if (cell !== '' || wasQuoted || row.length > 0) endRow();
  return { rows, lines, warnings };
}

export interface Sheet {
  name: string;
  rows: Table;
}

/** Reads an .xlsx file (all sheets). Loaded on demand so the spreadsheet code stays out of the main bundle. */
export async function readSpreadsheet(file: Blob): Promise<Sheet[]> {
  const { default: readExcelFile } = await import('read-excel-file/universal');
  const sheets = await readExcelFile(file);
  return sheets.map((s) => ({ name: s.sheet, rows: s.data as Table }));
}
