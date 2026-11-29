import {
  assessBalance,
  dailyRate,
  diffDays,
  type BalanceAssessment,
  type BudgetData,
  type Checkpoint,
  type Day,
} from '../../../engine';
import { applyKey, entryToMinorUnits, type EntryKey } from '../../amount-entry';

/** Two decimals: every currency of the app has an exponent of 2 for now (see EUR in the engine). */
const EXPONENT = 2;
const NBSP = '\u00a0';

/** Raw entry text ("1184,50") from minor units; whole amounts have no decimals. */
export function amountToEntry(units: number): string {
  const sign = units < 0 ? '-' : '';
  const abs = Math.abs(units);
  const whole = Math.trunc(abs / 10 ** EXPONENT);
  const cents = abs % 10 ** EXPONENT;
  return cents === 0
    ? `${sign}${whole}`
    : `${sign}${whole},${String(cents).padStart(EXPONENT, '0')}`;
}

/** "1 184,50": the raw text grouped by thousands for display; the raw text is what is stored and parsed. */
export function groupEntry(text: string): string {
  const negative = text.startsWith('-');
  const body = negative ? text.slice(1) : text;
  const [whole = '', fraction] = body.split(',');
  const grouped = whole.replace(/\B(?=(\d{3})+(?!\d))/g, NBSP);
  return `${negative ? '-' : ''}${grouped}${fraction === undefined ? '' : `,${fraction}`}`;
}

/** What a typed or pasted text becomes: digits, one comma, a leading minus; spaces and other symbols are dropped. */
export function cleanEntry(text: string): string {
  const negative = /^\s*[-\u2212]/.test(text);
  const body = text.replace(/\./g, ',').replace(/[^\d,]/g, '');
  const firstComma = body.indexOf(',');
  const normalized =
    firstComma < 0
      ? body
      : body.slice(0, firstComma + 1) + body.slice(firstComma + 1).replace(/,/g, '');
  const [whole = '', fraction] = normalized.split(',');
  const trimmed = fraction === undefined ? whole : `${whole},${fraction.slice(0, EXPONENT)}`;
  return `${negative ? '-' : ''}${trimmed}`;
}

/** A whole number of minor units, possibly negative, from a query parameter ("-5000"), else undefined. */
export function parseQuerySigned(raw: string | undefined): number | undefined {
  if (raw === undefined || !/^-?\d+$/.test(raw)) return undefined;
  const n = Number(raw);
  return Number.isSafeInteger(n) ? n + 0 : undefined;
}

export function pressKey(text: string, key: EntryKey): string {
  return applyKey(text, key, EXPONENT);
}

export function entryAmount(text: string): number | undefined {
  return entryToMinorUnits(text, EXPONENT);
}

export type EntryProblem = 'empty' | 'future';

/** Why a balance cannot be validated yet, or undefined when it can. A balance cannot be dated in the future. */
export function entryProblem(
  amount: number | undefined,
  date: Day,
  today: Day,
): EntryProblem | undefined {
  if (amount === undefined) return 'empty';
  if (date > today) return 'future';
  return undefined;
}

/** The budget without one checkpoint (the one being edited), so it is not compared with itself. */
function without(d: BudgetData, id: string | undefined): BudgetData {
  return id === undefined ? d : { ...d, checkpoints: d.checkpoints.filter((c) => c.id !== id) };
}

/** Is the balance plausible? (`first` / `consistent` / `unusual` / `recent`, from the engine.) */
export function assessEntry(
  d: BudgetData,
  date: Day,
  amount: number,
  editingId?: string,
): BalanceAssessment {
  return assessBalance(without(d, editingId), date, amount);
}

/** Days between the previous balance and `date` when it is less than 7 days, else undefined. */
export function recentGap(d: BudgetData, date: Day, editingId?: string): number | undefined {
  const a = assessBalance(without(d, editingId), date, 0);
  return a.state === 'recent' ? a.days : undefined;
}

export function nextCheckpointId(d: BudgetData): string {
  const used = new Set(d.checkpoints.map((c) => c.id));
  let n = d.checkpoints.length + 1;
  while (used.has(`cp-${n}`)) n++;
  return `cp-${n}`;
}

/**
 * Adds a checkpoint, or replaces the one with the same id (editing). A balance on a day that already has one
 * replaces it: one balance per day.
 */
export function applyCheckpoint(
  d: BudgetData,
  cp: { id?: string; date: Day; amount: number },
): { data: BudgetData; id: string } {
  const id = cp.id ?? nextCheckpointId(d);
  const kept = d.checkpoints.filter((c) => c.id !== id && c.date !== cp.date);
  return {
    data: { ...d, checkpoints: [...kept, { id, date: cp.date, amount: cp.amount }] },
    id,
  };
}

/** Removes a checkpoint. The last one cannot be removed: without a balance nothing can be projected. */
export function removeCheckpoint(d: BudgetData, id: string): BudgetData | undefined {
  if (d.checkpoints.length <= 1 || !d.checkpoints.some((c) => c.id === id)) return undefined;
  return { ...d, checkpoints: d.checkpoints.filter((c) => c.id !== id) };
}

/** The history list, newest first. */
export function historyRows(d: BudgetData): Checkpoint[] {
  return [...d.checkpoints].sort((a, b) => (a.date < b.date ? 1 : a.date > b.date ? -1 : 0));
}

export type SavedFeedback =
  | { kind: 'rate'; perDay: number }
  | { kind: 'recent' }
  | { kind: 'disabled' }
  | { kind: 'not-estimated' };

export interface SavedModel {
  saved: Checkpoint;
  feedback: SavedFeedback;
}

/**
 * The "saved" screen: the checkpoint just saved (by id, else the latest) and what GIGI learned from it.
 * A balance less than 7 days after the previous one is merged with the next interval, so nothing is measured yet.
 */
export function savedModel(d: BudgetData, id: string | undefined): SavedModel | undefined {
  const ordered = [...d.checkpoints].sort((a, b) => (a.date < b.date ? -1 : 1));
  const saved = (id !== undefined ? ordered.find((c) => c.id === id) : undefined) ?? ordered.at(-1);
  if (!saved) return undefined;
  const before = ordered.filter((c) => c.date < saved.date).at(-1);
  const rate = dailyRate(d);
  let feedback: SavedFeedback;
  if (before && diffDays(before.date, saved.date) < 7) feedback = { kind: 'recent' };
  else if (rate.active) feedback = { kind: 'rate', perDay: Math.round(rate.rate) };
  else if (rate.reason === 'disabled') feedback = { kind: 'disabled' };
  else feedback = { kind: 'not-estimated' };
  return { saved, feedback };
}
