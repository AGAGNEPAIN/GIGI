import { readFileSync, readdirSync, statSync } from 'node:fs';
import { join } from 'node:path';
import { describe, expect, it } from 'vitest';
import { validateBudgetData } from '../../../../src/engine';
import { inspectBackup } from '../../../../src/import-export';
import { CURRENT_SCHEMA_VERSION } from '../../../../src/storage/schema';
import { DEFAULT_SETTINGS } from '../../../../src/storage/repository';
import { commonFr } from '../../../../src/ui/i18n/common';
import { frenchKeys, registerMessages } from '../../../../src/ui/i18n/index.svelte';
import {
  demoBackupIncompatible,
  demoBackupValid,
} from '../../../../src/ui/screens/transfer-settings/demo-files';
import { extrasUpdate, readExtras } from '../../../../src/ui/screens/transfer-settings/extras';
import { uniqueId } from '../../../../src/ui/screens/transfer-settings/ids';
import { transferSettingsFr } from '../../../../src/ui/screens/transfer-settings/messages';
import {
  describeRestoreError,
  failureOf,
} from '../../../../src/ui/screens/transfer-settings/restore/restore-model';
import {
  backupMessage,
  backupStatus,
  currencyAndLanguage,
} from '../../../../src/ui/screens/transfer-settings/settings/settings-model';
import { transferSettingsSeed } from '../../../../src/ui/screens/transfer-settings/seeds';
import {
  amountToText,
  currencySymbol,
} from '../../../../src/ui/screens/transfer-settings/ui/amount-text';
import { entryToMinorUnits } from '../../../../src/ui/amount-entry';

describe('backup status (F9: warn after 30 days)', () => {
  it('is fresh up to 30 days and stale from 31', () => {
    expect(backupStatus('2026-10-29', '2026-11-28')).toEqual({
      kind: 'age',
      days: 30,
      stale: false,
    });
    expect(backupStatus('2026-10-28', '2026-11-28')).toEqual({
      kind: 'age',
      days: 31,
      stale: true,
    });
  });
  it('counts 34 days as in the mockup', () => {
    const s = backupStatus('2026-10-25', '2026-11-28');
    expect(s).toEqual({ kind: 'age', days: 34, stale: true });
    expect(backupMessage(s)).toEqual({ key: 'settings.backup.ago', count: 34 });
  });
  it('is stale when there never was a backup', () => {
    expect(backupStatus(undefined, '2026-11-28')).toEqual({ kind: 'never', stale: true });
    expect(backupMessage({ kind: 'never', stale: true }).key).toBe('settings.backup.never');
  });
  it('treats today, yesterday and a future date sensibly', () => {
    expect(backupMessage(backupStatus('2026-11-28', '2026-11-28')).key).toBe(
      'settings.backup.today',
    );
    expect(backupMessage(backupStatus('2026-11-27', '2026-11-28')).key).toBe(
      'settings.backup.yesterday',
    );
    expect(backupStatus('2026-12-05', '2026-11-28')).toEqual({
      kind: 'age',
      days: 0,
      stale: false,
    });
  });
  it('names currency and language', () => {
    expect(currencyAndLanguage('EUR', 'fr')).toBe('Euro · Français');
    expect(currencyAndLanguage('USD', 'en')).toBe('USD · en');
  });
});

describe('restore', () => {
  it('the built-in valid backup is readable', () => {
    const r = inspectBackup(demoBackupValid());
    expect(r.ok).toBe(true);
    if (r.ok) expect(r.summary.exportedOn).toBe('2026-11-20');
  });
  it('the built-in incompatible backup is refused with the versions found and supported', () => {
    const r = inspectBackup(demoBackupIncompatible());
    expect(r.ok).toBe(false);
    const failure = failureOf(r)!;
    expect(failure.fileVersion).toBe(CURRENT_SCHEMA_VERSION + 2);
    const v = describeRestoreError(failure);
    expect(v.messageKey).toBe('message.newer');
    expect(v.adviceKey).toBe('advice.update');
    expect(v.params).toEqual({
      found: CURRENT_SCHEMA_VERSION + 2,
      supported: CURRENT_SCHEMA_VERSION,
    });
  });
  it('every refusal has a message, and only a newer version asks to update the app', () => {
    for (const error of [
      'unreadable',
      'not-gigi',
      'newer-version',
      'invalid-version',
      'missing-migration',
      'migration-failed',
      'invalid-data',
    ] as const) {
      const v = describeRestoreError({ ok: false, error, supportedVersion: 1 });
      expect(transferSettingsFr[`transferSettings.restore.error.${v.messageKey}`]).toBeTruthy();
      expect(transferSettingsFr[`transferSettings.restore.error.${v.detailKey}`]).toBeTruthy();
      expect(v.adviceKey === 'advice.update').toBe(error === 'newer-version');
    }
    expect(failureOf(inspectBackup('not json'))?.error).toBe('unreadable');
    expect(failureOf(inspectBackup(JSON.stringify({ app: 'other' })))?.error).toBe('not-gigi');
  });
  it('every error text ends by saying that nothing was changed', () => {
    expect(transferSettingsFr['transferSettings.restore.error.advice.update']).toContain(
      'Aucune donnée n’a été modifiée.',
    );
    expect(transferSettingsFr['transferSettings.restore.error.advice.retry']).toContain(
      'Aucune donnée n’a été modifiée.',
    );
  });
});

describe('seed', () => {
  it('is valid budget data with events and scenarios stored in the settings', () => {
    const s = transferSettingsSeed();
    expect(validateBudgetData(s.data)).toEqual([]);
    const extras = readExtras({ ...DEFAULT_SETTINGS, ...s.settings });
    expect(extras.scenarios).toHaveLength(2);
    expect(extras.disabledEvents).toHaveLength(1);
  });
});

describe('extras (stored next to the settings)', () => {
  it('reads nothing as empty lists, including from damaged values', () => {
    expect(readExtras(DEFAULT_SETTINGS)).toEqual({ scenarios: [], disabledEvents: [] });
    expect(
      readExtras({ ...DEFAULT_SETTINGS, ...extrasUpdate({ scenarios: 'x' as never }) }),
    ).toEqual({ scenarios: [], disabledEvents: [] });
  });
});

describe('amount text', () => {
  it('writes whole amounts without decimals and others with a comma', () => {
    expect(amountToText(240000, 2)).toBe('2400');
    expect(amountToText(1250, 2)).toBe('12,5');
    expect(amountToText(1205, 2)).toBe('12,05');
    expect(amountToText(0, 2)).toBe('0');
    expect(amountToText(-5000, 2)).toBe('-50');
    expect(amountToText(-5050, 2)).toBe('-50,5');
    expect(amountToText(500, 0)).toBe('500');
  });
  it('property: the text reads back as the same amount', () => {
    for (const units of [0, 1, 99, 100, 101, 1250, 240000, -1, -150, 123456789]) {
      expect(entryToMinorUnits(amountToText(units, 2), 2)).toBe(units);
    }
  });
  it('shows the euro sign, else the code', () => {
    expect(currencySymbol({ code: 'EUR', exponent: 2 })).toBe('€');
    expect(currencySymbol({ code: 'CHF', exponent: 2 })).toBe('CHF');
  });
});

describe('uniqueId', () => {
  it('slugifies and de-duplicates', () => {
    expect(uniqueId('Garde d’enfant', [], 'x')).toBe('garde-d-enfant');
    expect(uniqueId('a', ['a'], 'x')).toBe('a-2');
    expect(uniqueId('', [], 'fallback')).toBe('fallback');
  });
});

// Every message key written in a screen of this group must exist (a missing one shows as ⟦key⟧ on screen).
describe('messages', () => {
  registerMessages('fr', commonFr);
  registerMessages('fr', transferSettingsFr);
  const root = 'src/ui/screens/transfer-settings';
  const files: string[] = [];
  const walk = (dir: string) => {
    for (const f of readdirSync(dir)) {
      const p = join(dir, f);
      if (statSync(p).isDirectory()) walk(p);
      else if (/\.(svelte|ts)$/.test(f) && f !== 'messages.ts') files.push(p);
    }
  };
  walk(root);
  const keys = new Set(frenchKeys());
  const used: { file: string; key: string; plural: boolean }[] = [];
  for (const file of files) {
    const text = readFileSync(file, 'utf8');
    for (const match of text.matchAll(/\b(m|mp)\(\s*'([^']+)'/g))
      used.push({ file, key: match[2]!, plural: match[1] === 'mp' });
    for (const match of text.matchAll(/\b(m|mp)\(\s*`([^`$]+)\$\{/g))
      used.push({ file, key: `${match[2]}*`, plural: match[1] === 'mp' });
  }
  it('finds the keys used by the screens', () => {
    expect(used.length).toBeGreaterThan(100);
  });
  it('defines every key used by a screen', () => {
    const missing = used
      .filter(({ key, plural }) => {
        const full = key.startsWith('common.') ? key : `transferSettings.${key}`;
        if (key.endsWith('*')) return ![...keys].some((k) => k.startsWith(full.slice(0, -1)));
        return plural ? !(keys.has(`${full}.one`) && keys.has(`${full}.other`)) : !keys.has(full);
      })
      .map((u) => `${u.file}: ${u.key}`);
    expect(missing).toEqual([]);
  });
  it('defines keys of the model files too (anomaly and restore keys are built there)', () => {
    for (const k of [
      'import.anomaly.title.withAmount',
      'import.anomaly.ignored.badge',
      'settings.backup.ago',
    ])
      expect(keys.has(`transferSettings.${k}`)).toBe(true);
  });
  it('keeps the exact mockup texts', () => {
    const t = (k: string) => transferSettingsFr[`transferSettings.${k}`];
    expect(t('import.file.note')).toBe(
      'Formats acceptés : CSV et Excel. Le fichier est lu sur votre téléphone, rien n’est envoyé.',
    );
    expect(t('import.anomalies.import.other')).toBe('Importer les {count} postes');
    expect(t('import.anomalies.fixFirst')).toBe('Corriger les anomalies d’abord');
    expect(t('restore.error.message.newer')).toBe(
      'Ce fichier vient d’une version plus récente de GIGI (version {found}). Cette appli lit jusqu’à la version {supported}.',
    );
    expect(t('restore.error.advice.update')).toBe(
      'Mettez GIGI à jour, puis réessayez. Aucune donnée n’a été modifiée.',
    );
    expect(t('events.example')).toBe(
      'Exemple : « Déménagement » remplace l’ancien loyer par le nouveau à la date choisie.',
    );
    expect(t('incomes.form.hint')).toBe(
      'Un montant très éloigné des mois précédents sera signalé pour éviter une faute de frappe.',
    );
  });
});
