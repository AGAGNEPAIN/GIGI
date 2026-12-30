<script lang="ts">
  import type { Currency } from '../../../engine';
  import { formatAmount } from '../../format';
  import { formatDay } from '../../format-date';
  import { t, tp } from '../../i18n/index.svelte';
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
    /** Draws the time left before the next pay. */
    timeline?: boolean;
  }
  let {
    living,
    currency,
    max = '3.25rem',
    heading = 'h2',
    intro = false,
    timeline = false,
  }: Props = $props();
  const short = $derived(living.left < 0);
  const until = $derived.by(() => {
    const income = living.nextIncome;
    if (!income) return t(short ? 'hcs.living.shortUntilNone' : 'hcs.living.untilNone');
    if (living.now.late)
      return t(short ? 'hcs.living.shortWaiting' : 'hcs.living.waiting', {
        income: t(incomeWordKey(income.type)),
      });
    const key = income.varies
      ? short
        ? 'hcs.living.shortUntilLatest'
        : 'hcs.living.untilLatest'
      : short
        ? 'hcs.living.shortUntil'
        : 'hcs.living.until';
    return t(key, {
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
  {#if timeline && living.remaining !== undefined}
    <div class="track" aria-hidden="true">
      <div class="fill" style:width="{living.remaining * 100}%"></div>
    </div>
  {/if}
  {#if living.nextIncome && !living.now.late && (living.perDay > 0 || timeline)}
    <p class="day">
      {#if living.perDay > 0}
        <span>{t('hcs.living.perDay', { amount: formatAmount(living.perDay, currency) })}</span>
      {/if}
      {#if timeline}
        <span class="days">
          {tp('hcs.living.days', living.now.days)}
        </span>
      {/if}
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
    display: flex;
    flex-wrap: wrap;
    justify-content: space-between;
    gap: 0 0.75rem;
    font-weight: 700;
  }
  .days {
    font-weight: 500;
  }
  .track {
    box-sizing: border-box;
    height: 0.875rem;
    margin: 0.5rem 0 0.25rem;
    padding: 2px;
    border: 2px solid var(--on-accent);
    border-radius: 999px;
  }
  .fill {
    height: 100%;
    min-width: 0.375rem;
    border-radius: 999px;
    background: var(--on-accent);
  }
</style>
