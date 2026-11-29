import { onDestroy } from 'svelte';
import { monthOf, periodOf, periodStart, startOfMonth, type Day } from '../../../../engine';
import {
  analyzeTable,
  buildImportedItems,
  readSpreadsheet,
  type ColumnMapping,
  type ImportReport,
} from '../../../../import-export';
import type { App } from '../../../app/app.svelte';
import { loadDemoFiles } from '../demo-hooks';
import {
  guessMapping,
  normLabel,
  planImport,
  stable,
  type ImportPlan,
  isMappingComplete,
  looksLikeHeader,
  sourceFromCsv,
  sourceFromSheets,
  type ImportSource,
  type MappingBasis,
  type SourceSheet,
} from './import-model';

export type LoadError = 'unreadable' | 'empty';

/**
 * State of the import wizard (file, sheet, header choice, column mapping, analysis). It lives in this module so
 * the four screens share it; it is never saved (a reload restarts the import) and nothing leaves the device.
 */
class ImportWizard {
  source = $state.raw<ImportSource | undefined>(undefined);
  sheetIndex = $state(0);
  hasHeader = $state(true);
  mapping = $state<Partial<ColumnMapping>>({});
  basis = $state<MappingBasis>('none');
  report = $state.raw<ImportReport | undefined>(undefined);
  error = $state<LoadError | undefined>(undefined);
  /** The items this import already stored (with their content then), so importing twice never duplicates them. */
  committed = $state.raw<{ id: string; label: string; snapshot: string }[]>([]);

  get sheet(): SourceSheet | undefined {
    return this.source?.sheets[this.sheetIndex];
  }
  get rows() {
    return this.sheet?.rows ?? [];
  }

  reset(): void {
    this.source = undefined;
    this.sheetIndex = 0;
    this.hasHeader = true;
    this.mapping = {};
    this.basis = 'none';
    this.report = undefined;
    this.error = undefined;
    this.committed = [];
  }

  setSource(source: ImportSource): void {
    this.source = source;
    this.error = undefined;
    this.committed = [];
    this.chooseSheet(0);
  }

  chooseSheet(index: number): void {
    this.sheetIndex = index;
    this.hasHeader = looksLikeHeader(this.rows);
    this.remap();
  }

  setHasHeader(value: boolean): void {
    this.hasHeader = value;
    this.remap();
  }

  /** Re-detects the columns (after a change of sheet or of the header choice). */
  remap(): void {
    const guessed = guessMapping(this.rows, this.hasHeader);
    this.mapping = guessed.mapping;
    this.basis = guessed.basis;
    this.report = undefined;
  }

  setColumn(role: keyof ColumnMapping, index: number | undefined): void {
    this.mapping = { ...this.mapping, [role]: index };
    this.report = undefined;
  }

  /** Reads the rows through the mapping. Returns false when the mapping is not complete. */
  analyze(exponent: number): boolean {
    if (!isMappingComplete(this.mapping)) return false;
    this.report = analyzeTable(this.rows, this.mapping, {
      hasHeader: this.hasHeader,
      exponent,
      sourceLines: this.sheet?.lines,
    });
    return true;
  }

  /** Opens the system file picker and reads the file. Cancelling changes nothing. */
  async pickFile(app: App): Promise<void> {
    const picked = await app.native.sharing.pickFile('.csv,.txt,.xlsx');
    if (!picked) return;
    try {
      const isExcel = /\.xlsx$/i.test(picked.name);
      const source = isExcel
        ? sourceFromSheets(picked.name, await readSpreadsheet(picked.data))
        : sourceFromCsv(picked.name, await picked.data.text());
      if (!source) {
        this.error = 'empty';
        return;
      }
      this.setSource(source);
    } catch {
      this.error = 'unreadable';
    }
  }

  /** Test hook: loads the built-in sample file (only in a test build, see demo-hooks.ts). */
  async loadDemo(): Promise<boolean> {
    const demo = await loadDemoFiles();
    if (!demo) return false;
    const source = sourceFromSheets(demo.DEMO_IMPORT_SHEET_FILE, demo.demoImportSheets());
    if (!source) return false;
    this.setSource(source);
    return true;
  }
}

export const wizard = new ImportWizard();

export interface CommitResult {
  /** The id of the item to open to fix anomalies, when one was asked for. */
  firstId?: string;
  count: number;
}

/** Clears the wizard when the user leaves the import screens for another part of the app. Call at component init. */
export function resetWhenLeavingImport(): void {
  onDestroy(() => {
    // The address itself, not `router.path`: while a screen is torn down the router's reactive path may still
    // show the old one.
    if (!location.hash.startsWith('#/import/')) wizard.reset();
  });
}

/**
 * Stores the proposed items. With a budget they are added to it, each on day 1 of the month (the file has no day;
 * the table lets the user edit it), after removing what an earlier "import" press stored, but only the items the
 * user has not touched since: an edited or deleted imported item is left alone and its proposed twin is skipped.
 * Without a budget (first launch) they are kept in the onboarding draft:
 * `{ step: 'import', state: { items: Item[], needsDay: string[] } }`, which the onboarding finishes. Answers
 * already in an existing draft are kept.
 */
export async function commitImport(
  app: App,
  today: Day,
  flaggedIndex?: number,
): Promise<CommitResult> {
  const report = wizard.report;
  if (!report) return { count: 0 };
  const previous = wizard.committed;
  const startDay = app.data?.budget.periodStartDay ?? 1;
  // The start of the budget period that contains today (the calendar month while there is no budget yet).
  const start = app.data
    ? periodStart(periodOf(today, startDay), startDay)
    : startOfMonth(monthOf(today));

  if (!app.data) {
    const built = buildImportedItems(report.items, start, []);
    const old = app.draft;
    const oldState =
      old && typeof old.state === 'object' && old.state !== null && !Array.isArray(old.state)
        ? (old.state as Record<string, unknown>)
        : {};
    await app.saveDraft({
      step: old && old.step !== 'import' ? old.step : 'import',
      state: { ...oldState, items: built.items, needsDay: built.needsDay },
    });
    wizard.committed = built.items.map((p) => ({ id: p.id, label: p.label, snapshot: '' }));
    return {
      count: built.items.length,
      firstId: built.items[flaggedIndex ?? 0]?.id,
    };
  }

  let plan: ImportPlan | undefined;
  await app.update((d) => {
    plan = planImport(d.items, previous, report.items, start);
    return { ...d, items: plan.items };
  });
  const done = plan!;
  wizard.committed = done.built.map((p) => ({ id: p.id, label: p.label, snapshot: stable(p) }));
  const target = report.items[flaggedIndex ?? 0];
  const key = target ? normLabel(target.label) : undefined;
  const firstId =
    key === undefined
      ? undefined
      : (done.built.find((p) => normLabel(p.label) === key)?.id ?? done.kept[key]);
  return { count: done.built.length, firstId };
}
