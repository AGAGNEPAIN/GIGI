export type Cell = string | number | boolean | Date | null;
export type Table = Cell[][];

const DELIMITERS = [',', ';', '\t'];

/** Picks the delimiter that appears most in the first line, outside quotes. */
export function detectDelimiter(text: string): string {
  const counts = new Map(DELIMITERS.map((d) => [d, 0]));
  let quoted = false;
  for (const ch of text) {
    if (ch === '"') quoted = !quoted;
    else if (!quoted && (ch === '\n' || ch === '\r')) break;
    else if (!quoted && counts.has(ch)) counts.set(ch, counts.get(ch)! + 1);
  }
  return [...counts].sort((a, b) => b[1] - a[1])[0]![0];
}

/** Minimal RFC 4180 CSV parser: quotes, escaped quotes, multi-line cells, CRLF, BOM. Empty cells become null. */
export function parseCsv(input: string, delimiter?: string): Table {
  const text = input.replace(/^\uFEFF/, '');
  const sep = delimiter ?? detectDelimiter(text);
  const rows: Table = [];
  let row: Cell[] = [];
  let cell = '';
  let quoted = false;
  let wasQuoted = false;
  const endCell = () => {
    row.push(cell === '' && !wasQuoted ? null : cell);
    cell = '';
    wasQuoted = false;
  };
  const endRow = () => {
    endCell();
    if (row.some((c) => c !== null)) rows.push(row);
    row = [];
  };
  for (let i = 0; i < text.length; i++) {
    const ch = text[i]!;
    if (quoted) {
      if (ch === '"' && text[i + 1] === '"') {
        cell += '"';
        i++;
      } else if (ch === '"') quoted = false;
      else cell += ch;
    } else if (ch === '"') {
      quoted = true;
      wasQuoted = true;
    } else if (ch === sep) endCell();
    else if (ch === '\n') endRow();
    else if (ch === '\r') {
      if (text[i + 1] === '\n') i++;
      endRow();
    } else cell += ch;
  }
  if (cell !== '' || wasQuoted || row.length > 0) endRow();
  return rows;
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
