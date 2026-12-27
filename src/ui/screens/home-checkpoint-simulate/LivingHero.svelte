<script lang="ts">
  import type { Currency } from '../../../engine';
  import { formatAmount } from '../../format';
  import { formatDay } from '../../format-date';
  import { t } from '../../i18n/index.svelte';
  import FitAmount from './FitAmount.svelte';
  import { incomeWordKey } from './income';
  import type { LivingView } from './living-model';

  /** "Il vous reste 1 090 € pour vivre jusqu'au salaire du 29 janv., 33 € par jour": the figure of the whole app. */
  interface Props {
    living: LivingView;
    currency: Currency;
    max?: string;
    heading?: 'h1' | 'h2';
    intro?: boolean;
  }
  let { living, currency, max = '3.25rem', heading = 'h2', intro = false }: Props = $props();
  const short = $derived(living.left < 0);
  const until = $derived.by(() => {
    const income = living.nextIncome;
    if (!income) return t(short ? 'hcs.living.shortUntilNone' : 'hcs.living.untilNone');
    return t(short ? 'hcs.living.shortUntil' : 'hcs.living.until', {
      income: t(incomeWordKey(income.type)),
      date: formatDay(income.date),
    });
  });
</script>

<div class="hero">
  <svelte:element this={heading} class="label">
    {t(short ? 'hcs.living.short' : 'hcs.living.left')}
  </svelte:element>
  <FitAmount
    units={Math.abs(living.left)}
    {currency}
    negativeWord={t('common.negativeWord')}
    {max}
    tracking={-0.03}
    leading={1.05}
    {intro}
  />
  <p>{until}</p>
  {#if living.perDay > 0 && living.nextIncome}
    <p class="day">
      {t('hcs.living.perDay', { amount: formatAmount(living.perDay, currency) })}
    </p>
  {/if}
</div>

<style>
  .hero {
    display: flex;
    flex-direction: column;
    gap: 2px;
    min-width: 0;
  }
  .label {
    margin: 0;
    font-size: 1rem;
    font-weight: 700;
  }
  p {
    margin: 0;
    font-size: 0.9375rem;
    font-weight: 500;
    line-height: 1.35;
  }
  .day {
    font-weight: 700;
  }
</style>
