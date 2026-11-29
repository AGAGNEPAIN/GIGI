import { describe, expect, it } from 'vitest';
import { validateBudgetData } from '../../../../src/engine';
import { analyzeTable, buildImportedItems, type Anomaly } from '../../../../src/import-export';
import { fictionalBudget } from '../../../../src/demo/fiction';
import { demoImportCsv } from '../../../../src/ui/screens/transfer-settings/demo-files';
import {
  columnCount,
  columnLetter,
  describeAnomaly,
  firstFlaggedItem,
  guessMapping,
  isMappingComplete,
  looksLikeHeader,
  previewRows,
  remainingSteps,
  sourceFromCsv,
  sourceFromSheets,
} from '../../../../src/ui/screens/transfer-settings/import/import-model';

const money = (u: number) => `${u / 100} €`;

describe('sourceFromCsv / sourceFromSheets', () => {
  it('reads a CSV into one sheet and keeps the source line of each row', () => {
    const s = sourceFromCsv('a.csv', 'Libellé,Montant\n\nLoyer,800\n')!;
    expect(s.kind).toBe('csv');
    expect(s.sheets).toHaveLength(1);
    expect(s.sheets[0]!.rows).toEqual([
      ['Libellé', 'Montant'],
      ['Loyer', '800'],
    ]);
    expect(s.sheets[0]!.lines).toEqual([1, 3]);
  });
  it('returns nothing for an empty file', () => {
    expect(sourceFromCsv('a.csv', '')).toBeUndefined();
    expect(sourceFromCsv('a.csv', '\n\n')).toBeUndefined();
  });
  it('drops empty sheets and returns nothing when none is left', () => {
    const s = sourceFromSheets('a.xlsx', [
      { name: 'Vide', rows: [] },
      { name: 'Budget', rows: [['a']] },
    ])!;
    expect(s.sheets.map((x) => x.name)).toEqual(['Budget']);
    expect(sourceFromSheets('a.xlsx', [{ name: 'Vide', rows: [] }])).toBeUndefined();
  });
});

describe('columns', () => {
  it('names columns like a spreadsheet', () => {
    expect([0, 1, 25, 26, 27, 51, 52, 701, 702].map(columnLetter)).toEqual([
      'A',
      'B',
      'Z',
      'AA',
      'AB',
      'AZ',
      'BA',
      'ZZ',
      'AAA',
    ]);
  });
  it('counts the widest row', () => {
    expect(columnCount([['a'], ['a', 'b', 'c'], []])).toBe(3);
    expect(columnCount([])).toBe(0);
  });
  it('takes the first row as headers unless it holds an amount or a month', () => {
    expect(
      looksLikeHeader([
        ['Libellé', 'Montant'],
        ['Loyer', '800'],
      ]),
    ).toBe(true);
    expect(
      looksLikeHeader([
        ['Loyer', '800'],
        ['Eau', '30'],
      ]),
    ).toBe(false);
    expect(looksLikeHeader([['Loyer', 'nov. 2026']])).toBe(false);
    expect(looksLikeHeader([['Loyer', 800]])).toBe(false);
    expect(looksLikeHeader([])).toBe(false);
  });
  it('detects columns from the headers, and says so', () => {
    const g = guessMapping(
      [
        ['Libellé', 'Montant', 'Mois'],
        ['Loyer', '800', '2026-11'],
      ],
      true,
    );
    expect(g).toEqual({ mapping: { label: 0, amount: 1, month: 2 }, basis: 'headers' });
  });
  it('falls back to the content when there is no header row', () => {
    const g = guessMapping(
      [
        ['Loyer', '800', '2026-11'],
        ['Eau', '30', '2026-11'],
      ],
      false,
    );
    expect(g.basis).toBe('content');
    expect(g.mapping).toEqual({ label: 0, amount: 1, month: 2 });
  });
  it('reports "none" when nothing can be recognised', () => {
    const g = guessMapping([['a']], false);
    expect(g.basis).toBe('none');
    expect(isMappingComplete(g.mapping)).toBe(false);
  });
  it('never uses one column for two roles', () => {
    const g = guessMapping(
      [
        ['Montant', 'x'],
        ['10', 'y'],
      ],
      true,
    );
    expect(g.mapping.label).not.toBe(g.mapping.amount);
  });
  it('needs a label and an amount in different columns', () => {
    expect(isMappingComplete({ label: 0, amount: 1 })).toBe(true);
    expect(isMappingComplete({ label: 0, amount: 0 })).toBe(false);
    expect(isMappingComplete({ label: 0 })).toBe(false);
  });
});

describe('previewRows', () => {
  const rows = [
    ['Libellé', 'Montant', 'Mois'],
    ['Loyer', '800', '2026-11'],
    ['Électricité', '90', '2026-11'],
    ['Internet', '30', null],
    ['Eau', '20', '2026-11'],
  ];
  it('shows the first three data rows through the mapping', () => {
    expect(previewRows(rows, { label: 0, amount: 1, month: 2 }, true)).toEqual([
      { label: 'Loyer', amount: '800', month: '2026-11' },
      { label: 'Électricité', amount: '90', month: '2026-11' },
      { label: 'Internet', amount: '30', month: undefined },
    ]);
  });
  it('includes the first row when it is data', () => {
    expect(previewRows(rows, { label: 0, amount: 1 }, false, 1)[0]!.label).toBe('Libellé');
  });
  it('leaves blanks for unmapped roles', () => {
    expect(previewRows(rows, {}, true, 1)).toEqual([{ label: '', amount: '', month: undefined }]);
  });
});

describe('describeAnomaly', () => {
  const view = (a: Anomaly) => describeAnomaly(a, money);
  it('describes a high value with its amount', () => {
    const v = view({ kind: 'high-value', label: 'Assurance', declared: 120000, computed: 4000 });
    expect(v.titleKey).toBe('import.anomaly.title.withAmount');
    expect(v.detailKey).toBe('import.anomaly.highValue.detail');
    expect(v.badgeKey).toBe('import.anomaly.highValue.badge');
    expect(v.params).toMatchObject({ label: 'Assurance', declared: '1200 €' });
  });
  it('tells a harmless duplicate from one whose amounts were added', () => {
    expect(view({ kind: 'duplicate', label: 'Internet', sameAmount: true }).detailKey).toBe(
      'import.anomaly.duplicate.detailSame',
    );
    expect(view({ kind: 'duplicate', label: 'Internet', sameAmount: false }).detailKey).toBe(
      'import.anomaly.duplicate.detailDifferent',
    );
  });
  it('gives both totals of a mismatch', () => {
    const v = view({ kind: 'total-mismatch', declared: 248000, computed: 236000 });
    expect(v.params).toMatchObject({ declared: '2480 €', computed: '2360 €' });
    expect(v.badgeKey).toBe('import.anomaly.totalMismatch.badge');
  });
  it('points ignored rows at their line', () => {
    expect(view({ kind: 'invalid-amount', row: 7, label: 'Eau' }).params.row).toBe(7);
    expect(view({ kind: 'missing-label', row: 9 }).titleKey).toBe('import.anomaly.title.row');
    expect(view({ kind: 'missing-label', row: 9 }).badgeKey).toBe('import.anomaly.ignored.badge');
  });
  it('flags a negative amount with its sign kept in the text', () => {
    const v = view({ kind: 'negative-amount', label: 'Remboursement', declared: -5000 });
    expect(v.params.declared).toBe('-50 €');
    expect(v.detailKey).toBe('import.anomaly.negative.detail');
  });
});

describe('sample import file (demo)', () => {
  const source = sourceFromCsv('budget-2026.csv', demoImportCsv())!;
  const rows = source.sheets[0]!.rows;
  const mapping = guessMapping(rows, looksLikeHeader(rows)).mapping;
  const report = analyzeTable(rows, mapping as { label: number; amount: number; month: number }, {
    hasHeader: true,
    sourceLines: source.sheets[0]!.lines,
  });
  it('has 11 items and three anomalies, as in the mockup', () => {
    expect(report.items).toHaveLength(11);
    expect(report.anomalies.map((a) => a.kind).sort()).toEqual([
      'duplicate',
      'high-value',
      'total-mismatch',
    ]);
  });
  it('points the first flagged item at the high value (or the duplicate)', () => {
    const i = firstFlaggedItem(report)!;
    expect(['Assurance habitation', 'Internet']).toContain(report.items[i]!.label);
  });
  it('builds items that the engine accepts', () => {
    const built = buildImportedItems(report.items, '2026-11-01', ['rent']);
    const data = { ...fictionalBudget(), items: [...fictionalBudget().items, ...built.items] };
    expect(validateBudgetData(data)).toEqual([]);
  });
});

describe('firstFlaggedItem', () => {
  it('is undefined when no anomaly names an item', () => {
    expect(
      firstFlaggedItem({
        items: [{ label: 'A', amount: 1, months: [] }],
        anomalies: [{ kind: 'total-mismatch', declared: 1, computed: 2 }],
        skippedRows: 0,
        totalRows: 1,
      }),
    ).toBeUndefined();
  });
  it('matches labels ignoring case and spaces', () => {
    expect(
      firstFlaggedItem({
        items: [
          { label: 'A', amount: 1, months: [] },
          { label: 'Assurance  Habitation', amount: 1, months: [] },
        ],
        anomalies: [{ kind: 'high-value', label: 'assurance habitation' }],
        skippedRows: 0,
        totalRows: 0,
      }),
    ).toBe(1);
  });
});

describe('remainingSteps', () => {
  it('lists the three steps as to do without a budget (first launch)', () => {
    expect(remainingSteps(undefined)).toEqual([
      { id: 'balance', done: false },
      { id: 'income', done: false },
      { id: 'monthStart', done: false },
    ]);
  });
  it('marks as done what a budget already holds', () => {
    const d = fictionalBudget();
    expect(remainingSteps(d).every((s) => s.done)).toBe(true);
    expect(remainingSteps({ ...d, checkpoints: [], incomes: [] }).map((s) => s.done)).toEqual([
      false,
      false,
      true,
    ]);
  });
});
