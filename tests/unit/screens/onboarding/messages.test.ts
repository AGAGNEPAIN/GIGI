import { readFileSync, readdirSync } from 'node:fs';
import { join } from 'node:path';
import { describe, expect, it } from 'vitest';
import { onboardingFr } from '../../../../src/ui/screens/onboarding/messages';
import { CATEGORY_ORDER } from '../../../../src/ui/screens/onboarding/templates';
import {
  FIXED_TEMPLATES,
  VARIABLE_TEMPLATES,
} from '../../../../src/ui/screens/onboarding/templates';
import { STEP_ORDER } from '../../../../src/ui/screens/onboarding/onboarding-state';

const dir = 'src/ui/screens/onboarding';
const sources = readdirSync(dir)
  .filter((f) => /\.(svelte|ts)$/.test(f) && f !== 'messages.ts')
  .map((f) => readFileSync(join(dir, f), 'utf8'));

describe('onboarding messages', () => {
  it('has every literal key the screens use', () => {
    const used = new Set<string>();
    for (const src of sources)
      for (const m of src.matchAll(/\bt[p]?\(\s*['`](onboarding\.[^'`$]+)['`]/g)) used.add(m[1]!);
    const missing = [...used].filter((k) => !(k in onboardingFr) && !(`${k}.one` in onboardingFr));
    expect(missing).toEqual([]);
    expect(used.size).toBeGreaterThan(80);
  });
  it('has the keys that are built from a name', () => {
    const keys = [
      ...STEP_ORDER.map((s) => `onboarding.stepName.${s}`),
      ...CATEGORY_ORDER.map((c) => `onboarding.category.${c}`),
      ...FIXED_TEMPLATES.flatMap((x) => [x.label]),
      ...VARIABLE_TEMPLATES.flatMap((x) => [x.label, x.category]),
      ...[1, 2, 3].flatMap((n) =>
        ['title', 'mark', 'lead'].map((p) => `onboarding.intro${n}.${p}`),
      ),
      ...['EUR', 'USD', 'GBP', 'CHF', 'CAD', 'JPY'].map((c) => `onboarding.currency.${c}`),
      ...['fr', 'en'].map((l) => `onboarding.language.name.${l}`),
      ...['biometric', 'pin', 'none'].flatMap((c) => [
        `onboarding.lock.${c}`,
        `onboarding.lock.${c}Sub`,
      ]),
      'onboarding.detail.quarterly',
      'onboarding.detail.yearly',
      'onboarding.review.warn.no-income',
      'onboarding.review.warn.no-item',
    ];
    expect(keys.filter((k) => !(k in onboardingFr))).toEqual([]);
  });
  it('uses the typographic apostrophe, never a straight one, in the texts', () => {
    expect(Object.entries(onboardingFr).filter(([, v]) => v.includes("'"))).toEqual([]);
  });
  it('states the mockup wording of the main buttons', () => {
    expect(onboardingFr['onboarding.resume.continue']).toBe('Reprendre à l’étape {n}');
    expect(onboardingFr['onboarding.resume.restart']).toBe('Recommencer de zéro');
    expect(onboardingFr['onboarding.welcome.start']).toBe('Commencer de zéro');
    expect(onboardingFr['onboarding.intro3.start']).toBe('Configurer mon budget');
    expect(onboardingFr['onboarding.review.finish']).toBe('Voir mon budget');
  });
});
