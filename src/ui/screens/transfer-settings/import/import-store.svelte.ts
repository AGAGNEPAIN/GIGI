import { monthOf, startOfMonth, type Day } from '../../../../engine';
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
  /** Ids of the items this import already stored, so importing twice never duplicates them. */
  committedIds = $state.raw<string[]>([]);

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
    this.committedIds = [];
  }

  setSource(source: ImportSource): void {
    this.source = source;
    this.error = undefined;
    this.committedIds = [];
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
    const source = sourceFromCsv(demo.DEMO_IMPORT_NAME, demo.demoImportCsv());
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

/**
 * Stores the proposed items. With a budget they are added to it (after removing what an earlier "import" press
 * stored). Without a budget (first launch) they are kept in the onboarding draft:
 * `{ step: 'import', state: { items: Item[], needsDay: string[] } }`, which the onboarding finishes.
 */
export async function commitImport(
  app: App,
  today: Day,
  flaggedIndex?: number,
): Promise<CommitResult> {
  const report = wizard.report;
  if (!report) return { count: 0 };
  const previous = wizard.committedIds;
  const existing = app.data?.items.filter((p) => !previous.includes(p.id)).map((p) => p.id) ?? [];
  const built = buildImportedItems(report.items, startOfMonth(monthOf(today)), existing);
  if (app.data) {
    await app.update((d) => ({
      ...d,
      items: [...d.items.filter((p) => !previous.includes(p.id)), ...built.items],
    }));
  } else {
    await app.saveDraft({
      step: 'import',
      state: { items: built.items, needsDay: built.needsDay },
    });
  }
  wizard.committedIds = built.items.map((p) => p.id);
  return {
    count: built.items.length,
    firstId: flaggedIndex === undefined ? built.items[0]?.id : built.items[flaggedIndex]?.id,
  };
}
