import { readdirSync, readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import { assessBalance, awaitedOperations, validateBudgetData } from '../../../../src/engine';
import { fictionalBudget } from '../../../../src/demo/fiction';
import { FLOW_MAP } from '../../../../src/ui/app/flow-map';
import { FLOWS } from '../../../fixtures/flows';
import { getSeed } from '../../../../src/ui/app/seeds';
import { commonFr } from '../../../../src/ui/i18n/common';
import { parseLocation } from '../../../../src/ui/app/paths';
import { homeCheckpointSimulateRoutes } from '../../../../src/ui/screens/home-checkpoint-simulate';
import { homeCheckpointSimulateFr } from '../../../../src/ui/screens/home-checkpoint-simulate/messages';
import { homeView } from '../../../../src/ui/screens/home-checkpoint-simulate/home-model';
import { monthDetail } from '../../../../src/ui/screens/home-checkpoint-simulate/living-model';
import {
  parseQueryAmount,
  parseQueryDay,
  simulateOutcome,
  type SimulateInput,
} from '../../../../src/ui/screens/home-checkpoint-simulate/simulate-model';

/** The 11 screens of the flows that this group builds. */
const OWNED = [
  'PisteVive',
  'ViveAccueilRisque',
  'ViveAccueilBandeaux',
  'ViveAujourdhui',
  'ViveMoisRisque',
  'ViveMajSolde',
  'ViveConfirmer',
  'ViveEnregistre',
  'ViveSimulerOui',
  'ViveSimulerNon',
  'ViveSimulerEtaler',
] as const;

const GROUP = 'src/ui/screens/home-checkpoint-simulate';

function seedData(id: string) {
  const entry = FLOW_MAP[id]!;
  const seed = getSeed(entry.seed)!;
  const today = entry.today ?? seed.today!;
  return {
    data: seed.data!,
    today,
    settings: seed.settings,
    query: parseLocation(`#${entry.path}`),
  };
}

describe('flow map entries of this group', () => {
  it('are all built, with a known seed and a route of this group', () => {
    const screens = new Set(homeCheckpointSimulateRoutes.map((r) => r.screen));
    for (const id of OWNED) {
      const e = FLOW_MAP[id]!;
      expect(e.implemented, id).toBe(true);
      expect(getSeed(e.seed), `${id} seed ${e.seed}`).toBeDefined();
      expect(screens.has(e.screen), `${id} screen ${e.screen}`).toBe(true);
      const path = e.path.split('?')[0]!;
      const routed = homeCheckpointSimulateRoutes.some(
        (r) =>
          r.path === path ||
          (r.path.includes(':') && r.path.split('/').length === path.split('/').length),
      );
      expect(routed, `${id} path ${path}`).toBe(true);
    }
  });

  it('no flag in the query: only real inputs (amount, date)', () => {
    for (const id of OWNED) {
      const keys = Object.keys(parseLocation(`#${FLOW_MAP[id]!.path}`).query);
      expect(
        keys.filter((k) => !['amount', 'date'].includes(k)),
        id,
      ).toEqual([]);
    }
  });

  it('the seeds are valid budgets', () => {
    for (const name of [
      'fiction',
      'fiction-stale',
      'fiction-overdraft',
      'fiction-short-month',
      'fiction-banners',
    ]) {
      expect(validateBudgetData(getSeed(name)!.data!), name).toEqual([]);
    }
  });

  it('the overdraft seed misses 15 € before the pay', () => {
    const { data, today } = getSeed('fiction-overdraft')!;
    expect(homeView(data!, today!)!.living.left).toBe(-1500);
  });
});

describe('each home state is produced by its seed, never faked', () => {
  it('PisteVive: normal, nothing at risk', () => {
    const { data, today } = seedData('PisteVive');
    const v = homeView(data, today)!;
    expect(v.living.left).toBeGreaterThan(0);
    expect(v.months!.short).toBe(0);
  });
  it('ViveAccueilRisque and ViveMoisRisque: October 2027 does not cover its charges', () => {
    const home = seedData('ViveAccueilRisque');
    expect(homeView(home.data, home.today)!.months).toMatchObject({
      short: 1,
      tight: { month: '2027-10' },
    });
    const { data, today } = seedData('ViveMoisRisque');
    expect(monthDetail(data, today, '2027-10')!.left).toBe(-18500);
  });
  it('ViveAccueilBandeaux: balance and backup older than 30 days', () => {
    const { data, today, settings } = seedData('ViveAccueilBandeaux');
    const v = homeView(data, today, settings?.lastBackupDay)!;
    expect(v.staleBalanceDays).toBe(41);
    expect(v.staleBackupDays).toBe(34); // the mockup banners read 41 and 34 days
  });
});

describe('each "Can I afford it?" state is produced by its amount', () => {
  const verdictOf = (id: string, mode: SimulateInput['mode'] = 'once') => {
    const { data, today, query } = seedData(id);
    const amount = parseQueryAmount(query.query.amount);
    const date = parseQueryDay(query.query.date)!;
    const o = simulateOutcome(data, { amount, date, mode, installments: 3 }, today);
    return o.kind === 'ready' ? o.view.verdict : o.kind;
  };
  it('ViveSimulerOui is "yes", ViveSimulerNon is "no" and passes once spread', () => {
    expect(verdictOf('ViveSimulerOui')).toBe('yes');
    expect(verdictOf('ViveSimulerNon')).toBe('no');
    expect(verdictOf('ViveSimulerEtaler', 'spread')).toBe('yes');
  });
});

describe('each checkpoint state is produced by real inputs', () => {
  it('ViveMajSolde edges: one amount is consistent, the other unusual, on the same day', () => {
    const e = FLOW_MAP.ViveMajSolde!;
    const { data } = seedData('ViveMajSolde');
    const stateOf = (key: string) => {
      const { query } = parseLocation(`#${e.edgeOverrides![key]!.path}`);
      const day = parseQueryDay(query.date)!;
      // Nothing was planned in the last days: the balance is judged without a question first.
      expect(awaitedOperations(data, day)).toEqual([]);
      return assessBalance(data, day, Number(query.amount)).state;
    };
    expect(stateOf('Valider mon solde (cohérent)→ViveEnregistre')).toBe('consistent');
    expect(stateOf('Valider mon solde (inhabituel)→ViveConfirmer')).toBe('unusual');
  });
  it('ViveConfirmer: the amount in the path is unusual', () => {
    const { data, query } = seedData('ViveConfirmer');
    const a = assessBalance(data, parseQueryDay(query.query.date)!, Number(query.query.amount));
    expect(a.state).toBe('unusual');
    expect(a.expected).toBe(357500);
  });
  it('the fiction data is the one the mockups describe: last balance 1 200 €', () => {
    expect(fictionalBudget().checkpoints.at(-1)).toMatchObject({
      date: '2026-11-15',
      amount: 120000,
    });
  });
});

describe('messages', () => {
  const catalogue: Record<string, string> = { ...commonFr, ...homeCheckpointSimulateFr };
  const texts = Object.values(catalogue).map((v) => v.replace(/\s+/g, ' '));

  it('every button of the flows on these screens has its label in the messages', () => {
    const labels = new Set<string>();
    for (const flow of FLOWS)
      for (const n of flow.nodes)
        if ((OWNED as readonly string[]).includes(n.id))
          for (const e of n.out) {
            if (e.k === 'missing' || e.m === false) continue;
            // `m` is the text the navigation test clicks when the flow's label is a description ("… (cohérent)").
            labels.add((typeof e.m === 'string' ? e.m : e.l).replace(/\s+/g, ' '));
          }
    // "Plus serré : {month}" is found as "Plus serré : octobre 2027".
    const patterns = texts.map(
      (t) => new RegExp(t.replace(/[.*+?^$()|[\]\\]/g, '\\$&').replace(/\{\w+\}/g, '.+')),
    );
    for (const label of labels)
      expect(
        texts.some((t) => t.includes(label)) || patterns.some((p) => p.test(label)),
        label,
      ).toBe(true);
  });

  it('every message key used in the screens exists, and every message is used', () => {
    const files = readdirSync(GROUP).filter((f) => /\.(svelte|ts)$/.test(f) && f !== 'messages.ts');
    const source = files.map((f) => readFileSync(`${GROUP}/${f}`, 'utf8')).join('\n');
    const used = new Set<string>();
    for (const m of source.matchAll(/'((?:hcs|common|nav)\.[A-Za-z0-9.]+)'/g)) used.add(m[1]!);
    // tp('hcs.ago', n) reads hcs.ago.one / hcs.ago.other.
    for (const k of ['hcs.ago', 'hcs.living.days', 'hcs.home.pay.late']) {
      used.delete(k);
      used.add(`${k}.one`).add(`${k}.other`);
    }
    for (const key of used) {
      expect(catalogue[key], `missing message ${key}`).toBeDefined();
    }
    const unused = Object.keys(homeCheckpointSimulateFr).filter((k) => !used.has(k));
    expect(unused).toEqual([]);
  });

  it('keeps the mockups’ wording for the key texts', () => {
    const fr = homeCheckpointSimulateFr;
    expect(fr['hcs.living.until']).toBe('pour vivre jusqu’au {income} du {date}');
    expect(fr['hcs.home.upcoming.title']).toBe('À venir');
    expect(fr['hcs.home.next.title']).toBe('Les mois suivants');
    expect(fr['hcs.home.next.tight']).toBe('Plus serré : {month}');
    expect(fr['hcs.home.staleBackup']).toBe('Dernière sauvegarde {ago}.');
    expect(fr['hcs.advice.title']).toBe('Pour que ça passe');
    expect(fr['hcs.checkpoint.negativeHint']).toBe(
      'Un solde négatif est possible : utilisez la touche « − ».',
    );
  });
});
