import { readdirSync, readFileSync } from 'node:fs';
import vm from 'node:vm';
import { describe, expect, it } from 'vitest';
import { assessBalance, validateBudgetData } from '../../../../src/engine';
import { fictionalBudget } from '../../../../src/demo/fiction';
import { FLOW_MAP } from '../../../../src/ui/app/flow-map';
import { getSeed } from '../../../../src/ui/app/seeds';
import { commonFr } from '../../../../src/ui/i18n/common';
import { parseLocation } from '../../../../src/ui/app/paths';
import { homeCheckpointSimulateRoutes } from '../../../../src/ui/screens/home-checkpoint-simulate';
import { homeCheckpointSimulateFr } from '../../../../src/ui/screens/home-checkpoint-simulate/messages';
import { homeView } from '../../../../src/ui/screens/home-checkpoint-simulate/home-model';
import { riskyMonthModel } from '../../../../src/ui/screens/home-checkpoint-simulate/risky-month-model';
import { curveModel } from '../../../../src/ui/screens/home-checkpoint-simulate/curve-model';
import {
  parseQueryAmount,
  parseQueryDay,
  simulateView,
} from '../../../../src/ui/screens/home-checkpoint-simulate/simulate-model';
import { recentGap } from '../../../../src/ui/screens/home-checkpoint-simulate/checkpoint-model';
import { overdraftBudget } from '../../../../src/ui/screens/home-checkpoint-simulate/seeds';

/** The 16 screens of flows.html that this group builds. */
const OWNED = [
  'PisteVive',
  'ViveAccueilRisque',
  'ViveAccueilBandeaux',
  'ViveAccueilPremier',
  'ViveAujourdhui',
  'ViveCourbe',
  'ViveMoisRisque',
  'ViveMajSolde',
  'ViveMajSoldeRecent',
  'ViveConfirmer',
  'ViveEnregistre',
  'ViveSimulerOui',
  'ViveSimulerJuste',
  'ViveSimulerNon',
  'ViveSimulerSansProvision',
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
    for (const name of ['fiction', 'fiction-no-provision', 'fiction-stale', 'fiction-overdraft']) {
      expect(validateBudgetData(getSeed(name)!.data!), name).toEqual([]);
    }
  });

  it('the overdraft seed keeps the 33 € untracked rate and a negative end of month', () => {
    const v = homeView(overdraftBudget(), '2026-11-20')!;
    expect(v.endOfMonth.balance).toBeLessThan(0);
    expect(getSeed('fiction-overdraft')!.today).toBe('2026-11-20');
  });
});

describe('each home state is produced by its seed, never faked', () => {
  it('PisteVive: normal, nothing at risk', () => {
    const { data, today } = seedData('PisteVive');
    const v = homeView(data, today)!;
    expect(v.riskyMonths).toEqual([]);
    expect(v.overdraft).toBe(false);
    expect(v.estimate).toBe(false);
  });
  it('ViveAccueilRisque: negative projected balance, one risky month', () => {
    const { data, today } = seedData('ViveAccueilRisque');
    const v = homeView(data, today)!;
    expect(v.overdraft).toBe(true);
    expect(v.riskyMonths.map((r) => r.month)).toEqual(['2026-11']);
  });
  it('ViveAccueilBandeaux: balance and backup older than 30 days', () => {
    const { data, today, settings } = seedData('ViveAccueilBandeaux');
    const v = homeView(data, today, settings?.lastBackupDay)!;
    expect(v.staleBalanceDays).toBe(41);
    expect(v.staleBackupDays).toBe(34); // the mockup banners read 41 and 34 days
  });
  it('ViveAccueilPremier: no provision estimated yet', () => {
    const { data, today } = seedData('ViveAccueilPremier');
    expect(homeView(data, today)!.estimate).toBe(true);
  });
  it('ViveCourbe and ViveMoisRisque list and explain November 2026', () => {
    for (const id of ['ViveCourbe', 'ViveMoisRisque']) {
      const { data, today } = seedData(id);
      expect(curveModel(data, today, 12)!.risky.map((r) => r.month)).toContain('2026-11');
      expect(riskyMonthModel(data, today, '2026-11')!.atRisk).toBe(true);
    }
  });
});

describe('each "Can I afford it?" state is produced by its amount', () => {
  const verdictOf = (id: string) => {
    const { data, query } = seedData(id);
    const amount = parseQueryAmount(query.query.amount);
    const date = parseQueryDay(query.query.date)!;
    return simulateView(data, { amount, date, mode: 'once' })!;
  };
  it('ViveSimulerOui is "yes", ViveSimulerJuste is "tight", ViveSimulerNon is "no"', () => {
    expect(verdictOf('ViveSimulerOui').verdict).toBe('yes');
    expect(verdictOf('ViveSimulerJuste').verdict).toBe('tight');
    expect(verdictOf('ViveSimulerNon').verdict).toBe('no');
  });
  it('ViveSimulerSansProvision has no provision', () => {
    expect(verdictOf('ViveSimulerSansProvision').provision).toBe('missing');
  });
  it('ViveSimulerEtaler spreads the same amount', () => {
    const { data, query } = seedData('ViveSimulerEtaler');
    const amount = parseQueryAmount(query.query.amount)!;
    const v = simulateView(data, {
      amount,
      date: parseQueryDay(query.query.date)!,
      mode: 'spread',
      installments: 3,
    })!;
    expect(v.verdict).toBe('tight'); // the mockup reads "Oui, mais juste" with its low point at 70 €
  });
});

describe('each checkpoint state is produced by real inputs', () => {
  it('ViveMajSoldeRecent: the date is less than 7 days after the previous balance', () => {
    const { data, query } = seedData('ViveMajSoldeRecent');
    expect(recentGap(data, parseQueryDay(query.query.date)!)).toBe(3);
  });
  it('ViveMajSolde edges: one amount is consistent, the other unusual, on the same day', () => {
    const e = FLOW_MAP.ViveMajSolde!;
    const { data, today } = seedData('ViveMajSolde');
    const amountOf = (key: string) =>
      Number(parseLocation(`#${e.edgeOverrides![key]!.path}`).query.amount);
    expect(
      assessBalance(data, today, amountOf('Valider mon solde (cohérent)→ViveEnregistre')).state,
    ).toBe('consistent');
    expect(
      assessBalance(data, today, amountOf('Valider mon solde (inhabituel)→ViveConfirmer')).state,
    ).toBe('unusual');
  });
  it('ViveConfirmer: the amount in the path is unusual', () => {
    const { data, query } = seedData('ViveConfirmer');
    const a = assessBalance(data, parseQueryDay(query.query.date)!, Number(query.query.amount));
    expect(a.state).toBe('unusual');
    expect(a.expected).toBe(344071);
  });
  it('the fiction data is the one the mockups describe: 33 € a day, last balance 1 200 €', () => {
    expect(fictionalBudget().checkpoints.at(-1)).toMatchObject({
      date: '2026-11-15',
      amount: 120000,
    });
  });
});

/** Same extraction as the navigation test: the FLOWS table of flows.html. */
function loadFlows(): {
  nodes: { id: string; out: { l: string; to: string; k: string; m?: string | false }[] }[];
}[] {
  const html = readFileSync('_maquettes/gigi-maquettes/flows.html', 'utf8');
  const block = /const N=[\s\S]*?const FLOWS = (\[[\s\S]*?\n\]);/.exec(html)!;
  const helpers = "const N=(id,out=[])=>({id,out}); const o=(l,to,k='next',m)=>({l,to,k,m});";
  return vm.runInNewContext(`${helpers}; (${block[1]})`);
}

describe('messages', () => {
  const catalogue: Record<string, string> = { ...commonFr, ...homeCheckpointSimulateFr };
  const texts = Object.values(catalogue).map((v) => v.replace(/\s+/g, ' '));

  it('every button of flows.html on these screens has its label in the messages', () => {
    const labels = new Set<string>();
    for (const flow of loadFlows())
      for (const n of flow.nodes)
        if ((OWNED as readonly string[]).includes(n.id))
          for (const e of n.out) {
            if (e.k === 'missing' || e.m === false) continue;
            // `m` is the text the navigation test clicks when the flow's label is a description ("… (cohérent)").
            labels.add((typeof e.m === 'string' ? e.m : e.l).replace(/\s+/g, ' '));
          }
    // "Novembre 2026" is a month, written by the date formatter, not a message.
    const isMonth = (l: string) => /^[A-ZÉ][a-zéû]+ \d{4}$/.test(l);
    for (const label of labels)
      expect(isMonth(label) || texts.some((t) => t.includes(label)), label).toBe(true);
  });

  it('every message key used in the screens exists, and every message is used', () => {
    const files = readdirSync(GROUP).filter((f) => /\.(svelte|ts)$/.test(f) && f !== 'messages.ts');
    const source = files.map((f) => readFileSync(`${GROUP}/${f}`, 'utf8')).join('\n');
    const used = new Set<string>();
    for (const m of source.matchAll(/'((?:hcs|common|nav)\.[A-Za-z0-9.]+)'/g)) used.add(m[1]!);
    // tp('hcs.ago', n) reads hcs.ago.one / hcs.ago.other; t(`hcs.sim.curveLabel.${verdict}`) reads three keys.
    for (const k of [
      'hcs.ago.one',
      'hcs.ago.other',
      'hcs.sim.curveLabel.yes',
      'hcs.sim.curveLabel.tight',
      'hcs.sim.curveLabel.no',
    ])
      used.add(k);
    for (const key of used) {
      if (key === 'hcs.ago' || key === 'hcs.sim.curveLabel.') continue;
      expect(catalogue[key], `missing message ${key}`).toBeDefined();
    }
    const unused = Object.keys(homeCheckpointSimulateFr).filter((k) => !used.has(k));
    expect(unused).toEqual([]);
  });

  it('keeps the mockups’ wording for the key texts', () => {
    const fr = homeCheckpointSimulateFr;
    expect(fr['hcs.home.remaining']).toBe('Il vous restera');
    expect(fr['hcs.home.overdraft']).toBe('Découvert prévu avant le {income} du {date}');
    expect(fr['hcs.home.staleBalance']).toBe('Dernier solde {ago} : les prévisions s’éloignent.');
    expect(fr['hcs.home.staleBackup']).toBe('Dernière sauvegarde {ago}.');
    expect(fr['hcs.home.estimate.title']).toBe('Estimation sans dépenses non suivies.');
    expect(fr['hcs.sim.basis']).toBe('Calcul basé sur {amount} par jour de dépenses non suivies.');
    expect(fr['hcs.sim.unreliable.title']).toBe('Résultat moins fiable.');
    expect(fr['hcs.checkpoint.negativeHint']).toBe(
      'Un solde négatif est possible : utilisez la touche « − ».',
    );
    expect(fr['hcs.saved.recentTitle']).toBe('Pris en compte avec le suivant');
    expect(fr['hcs.risky.why']).toBe('Pourquoi ce mois est à risque');
  });
});
