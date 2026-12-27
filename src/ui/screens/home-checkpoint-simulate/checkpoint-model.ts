import {
  assessBalance,
  chosenEnvelope,
  dailyRate,
  measures,
  median,
  envelopeStatus,
  effectiveCheckpoints,
  keepAdjustedSavings,
  type BalanceAssessment,
  type EnvelopeStatus,
  type BudgetData,
  type Checkpoint,
  type Day,
  type PendingOperation,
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

/**
 * What a typed or pasted text becomes: digits, one comma, a leading minus; spaces and other symbols are dropped.
 * The decimal separator is the last "." or "," when it is the only one of its kind and is followed by at most two
 * digits ("1.184,50", "1,184.50", "12.5"); every other "." or "," is a thousands separator ("2.000", "1.234.567").
 */
export function cleanEntry(text: string): string {
  const negative = /^\s*[-\u2212]/.test(text);
  const body = text.replace(/[^\d.,]/g, '');
  const at = Math.max(body.lastIndexOf('.'), body.lastIndexOf(','));
  const alone = at >= 0 && body.split(body[at]!).length === 2;
  // "0,125" is a fraction too: nothing before it can be a group of thousands.
  const isDecimal = alone && (body.length - at - 1 <= EXPONENT || body.slice(0, at) === '0');
  const whole = (isDecimal ? body.slice(0, at) : body).replace(/[.,]/g, '');
  const trimmed = isDecimal ? `${whole},${body.slice(at + 1, at + 1 + EXPONENT)}` : whole;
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

/**
 * The budget as the engine measures it: without the checkpoint being edited, and keeping only the checkpoints the
 * engine keeps (a balance less than 7 days after the last kept one is merged with the next interval). The checks
 * below then compare a new balance with the last KEPT checkpoint, like the untracked-spending measure does.
 */
function kept(d: BudgetData, id: string | undefined): BudgetData {
  const rest = without(d, id);
  return { ...rest, checkpoints: effectiveCheckpoints(rest.checkpoints) };
}

/** Is the balance plausible? (`first` / `consistent` / `unusual` / `recent`, from the engine.) */
export function assessEntry(
  d: BudgetData,
  date: Day,
  amount: number,
  editingId?: string,
  exceptional = 0,
  pending: PendingOperation[] = [],
): BalanceAssessment {
  return assessBalance(
    kept(keepAdjustedSavings(d, date), editingId),
    date,
    amount,
    exceptional,
    pending,
  );
}

/** Days between the last kept balance and `date` when it is less than 7 days, else undefined. */
export function recentGap(d: BudgetData, date: Day, editingId?: string): number | undefined {
  const a = assessBalance(kept(d, editingId), date, 0);
  return a.state === 'recent' ? a.days : undefined;
}

/** Another balance already has this date: saving replaces it (one balance per day). */
export function sameDayConflict(d: BudgetData, date: Day, editingId?: string): boolean {
  return d.checkpoints.some((c) => c.date === date && c.id !== editingId);
}

export function nextCheckpointId(d: BudgetData): string {
  const used = new Set(d.checkpoints.map((c) => c.id));
  let n = d.checkpoints.length + 1;
  while (used.has(`cp-${n}`)) n++;
  return `cp-${n}`;
}

/** A balance as entered: `id` when it replaces an existing one. */
export interface BalanceEntry {
  id?: string;
  date: Day;
  amount: number;
  exceptional?: number;
  /** Planned operations the bank had not counted yet. */
  pending?: PendingOperation[];
}

/** The answers in a link: the positions of the operations still missing ("0,2"), "" when all of them went through. */
export function pendingToQuery(
  awaited: PendingOperation[],
  pending: PendingOperation[] | undefined,
): string | undefined {
  return pending
    ?.map((p) => awaited.findIndex((a) => a.itemId === p.itemId && a.date === p.date))
    .filter((i) => i >= 0)
    .join(',');
}

export function pendingFromQuery(
  awaited: PendingOperation[],
  raw: string | undefined,
): PendingOperation[] | undefined {
  if (raw === undefined) return undefined;
  const chosen = new Set(raw.split(','));
  return awaited
    .filter((_, i) => chosen.has(String(i)))
    .map(({ itemId, date }) => ({ itemId, date }));
}

/**
 * Adds a checkpoint, or replaces the one with the same id (editing). A balance on a day that already has one
 * replaces it: one balance per day. The savings lowered since the last balance are kept as such, and so are the
 * operations missing from the balance when nothing is said about them (`pending` absent) and its date is the same.
 */
export function applyCheckpoint(d: BudgetData, cp: BalanceEntry): { data: BudgetData; id: string } {
  const id = cp.id ?? nextCheckpointId(d);
  const pending =
    cp.pending ?? d.checkpoints.find((c) => c.id === cp.id && c.date === cp.date)?.pending ?? [];
  const kept = d.checkpoints.filter((c) => c.id !== id && c.date !== cp.date);
  return {
    data: {
      ...keepAdjustedSavings(d, cp.date),
      checkpoints: [
        ...kept,
        {
          id,
          date: cp.date,
          amount: cp.amount,
          ...(cp.exceptional ? { exceptional: cp.exceptional } : {}),
          ...(pending.length > 0 ? { pending } : {}),
        },
      ],
    },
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
  /** Spent per day over the last measured interval. */
  | { kind: 'rate'; perDay: number }
  /** A chosen envelope: spent and left for the period of the balance. */
  | { kind: 'envelope'; status: EnvelopeStatus }
  | { kind: 'recent' }
  | { kind: 'disabled' }
  | { kind: 'not-estimated' };

export interface SavedModel {
  saved: Checkpoint;
  feedback: SavedFeedback;
  /** Exceptional spending declared on this balance (minor units), not counted in the rate. */
  exceptional?: number;
}

/**
 * The "saved" screen: the checkpoint just saved (by id, else the latest) and what GIGI learned from it.
 * A balance less than 7 days after the last kept one is merged with the next interval, so nothing is measured yet.
 * An id that no longer exists (the balance was deleted) gives undefined: the screen must not describe another balance.
 */
export function savedModel(d: BudgetData, id: string | undefined): SavedModel | undefined {
  const ordered = [...d.checkpoints].sort((a, b) => (a.date < b.date ? -1 : 1));
  const saved = id !== undefined ? ordered.find((c) => c.id === id) : ordered.at(-1);
  if (!saved) return undefined;
  const isKept = effectiveCheckpoints(ordered).some((c) => c.id === saved.id);
  const rate = dailyRate(d);
  const measure = measures(d).find((m) => m.to === saved.date);
  let feedback: SavedFeedback;
  if (!isKept) feedback = { kind: 'recent' };
  else if (chosenEnvelope(d) !== undefined && measure && envelopeStatus(d, saved.date))
    feedback = { kind: 'envelope', status: envelopeStatus(d, saved.date)! };
  else if (rate.active) feedback = { kind: 'rate', perDay: Math.round(rate.rate) };
  else if (rate.reason === 'disabled') feedback = { kind: 'disabled' };
  else feedback = { kind: 'not-estimated' };
  return { saved, feedback, ...(saved.exceptional ? { exceptional: saved.exceptional } : {}) };
}

/** A declared exceptional amount (minor units): positive, else undefined (blank, zero or negative means none). */
export function exceptionalAmount(text: string): number | undefined {
  const n = entryAmount(text);
  return n !== undefined && n > 0 ? n : undefined;
}

/**
 * Suggested exceptional amount for an unusual balance: what was spent beyond the usual rhythm (median measure) over
 * the interval, rounded; 0 when nothing stands out or there is no earlier balance.
 */
export function suggestExceptional(
  d: BudgetData,
  date: Day,
  amount: number,
  editingId?: string,
  pending: PendingOperation[] = [],
): number {
  const k = kept(d, editingId);
  const a = assessBalance(k, date, amount, 0, pending);
  if (a.untracked === undefined || a.days === undefined) return 0;
  const habit = median(measures(k).map((m) => m.rate)) * a.days;
  return Math.max(0, Math.round(a.untracked - Math.max(0, habit)));
}
