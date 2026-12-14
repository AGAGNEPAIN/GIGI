<script lang="ts">
  import { onMount } from 'svelte';
  import type { BudgetData } from '../../../engine';
  import { getApp } from '../../app/app.svelte';
  import { router } from '../../app/router.svelte';
  import ScreenFrame from '../../app/ScreenFrame.svelte';
  import { formatAmount } from '../../format';
  import { burst, cue, pop } from '../../feedback';
  import { formatMonthYear } from '../../format-date';
  import {
    closingView,
    defaultClosingMonth,
    isValidMonth,
    reopenBlock,
    reopenMonthOf,
  } from './closing-model';
  import { monthName, monthNameCapitalised } from './names';
  import { secondSegment } from './route-path';
  import { mt } from './t';

  const app = getApp();
  const locale = 'fr-FR';
  const month = $derived(
    isValidMonth(secondSegment())
      ? secondSegment()
      : defaultClosingMonth(app.today, app.data?.budget.periodStartDay),
  );
  const view = $derived(
    app.data ? closingView($state.snapshot(app.data) as BudgetData, month) : undefined,
  );
  const currency = $derived(app.data?.budget.currency ?? { code: 'EUR', exponent: 2 });
  const laterClosed = $derived(
    app.data ? reopenBlock($state.snapshot(app.data) as BudgetData, month) : undefined,
  );
  let badgeEl: HTMLElement | undefined = $state();
  // A closed month is the big win of the app: fanfare, a badge that pops, confetti all around.
  onMount(() => {
    if (!view?.closed) return;
    cue('fanfare');
    if (!badgeEl) return;
    pop(badgeEl, 0.2);
    setTimeout(() => badgeEl && burst({ from: badgeEl, count: 44, power: 220 }), 160);
    setTimeout(() => badgeEl && burst({ from: badgeEl, count: 24, power: 150 }), 420);
  });
  let leaving = $state(false);
  let failed = $state(false);

  // A month that is not closed has no confirmation to show: go to the closing screen.
  $effect(() => {
    if (view && !view.closed && !leaving) router.replace(`/closing/${month}`);
  });

  async function reopen() {
    const target = month;
    if (laterClosed) return;
    leaving = true;
    failed = false;
    try {
      await app.update((d) => reopenMonthOf(d, target));
      router.go(`/closing/${target}`);
    } catch {
      failed = true;
      leaving = false;
    }
  }
</script>

<ScreenFrame screen="ClosingDone" top={3.5} gap={0}>
  <div class="page">
    <div class="hero">
      <div class="badge" bind:this={badgeEl}>
        <svg
          width="44"
          height="44"
          viewBox="0 0 24 24"
          fill="none"
          stroke="currentColor"
          stroke-width="3.2"
          stroke-linecap="round"
          stroke-linejoin="round"
          aria-hidden="true"
        >
          <path d="M5 12.5l4.5 4.5L19 7.5" />
        </svg>
      </div>
      <div class="texts">
        <h1>
          {mt('done.titleLead', { month: monthNameCapitalised(month, locale) })}
          <span class="mark">{mt('done.titleEnd')}</span>
        </h1>
        <div class="body">{mt('done.body')}</div>
      </div>
    </div>

    {#if view}
      <div class="card">
        <div class="row">
          <span>{mt('done.final')}</span>
          <strong>{formatAmount(view.actual.closingBalance, currency, locale)}</strong>
        </div>
        {#if view.untrackedPerDay > 0}
          <div class="row">
            <span>{mt('done.untracked')}</span>
            <strong>
              {mt('done.perDay', { amount: formatAmount(view.untrackedPerDay, currency, locale) })}
            </strong>
          </div>
        {/if}
        {#if view.living}
          <div class="row living" class:over={view.living.over > 0} data-testid="closing-living">
            <span>
              {mt('done.living', {
                spent: formatAmount(view.living.spent, currency, locale),
                budget: formatAmount(view.living.budget, currency, locale),
              })}
            </span>
            {#if view.living.over > 0}
              <strong>
                {mt('done.livingOver', {
                  amount: formatAmount(view.living.over, currency, locale),
                })}
              </strong>
            {/if}
          </div>
        {/if}
        <div class="row">
          <span>{mt('done.gap')}</span>
          <strong>{formatAmount(view.gap, currency, locale, { signed: true })}</strong>
        </div>
      </div>
      <div class="chip">
        <svg
          width="18"
          height="18"
          viewBox="0 0 24 24"
          fill="none"
          stroke="currentColor"
          stroke-width="2.4"
          stroke-linecap="round"
          stroke-linejoin="round"
          aria-hidden="true"
        >
          <rect x="5" y="11" width="14" height="9" rx="2" /><path d="M8 11V8a4 4 0 018 0v3" />
        </svg>{mt('done.chip', { month: formatMonthYear(month, locale) })}
      </div>
    {/if}
    {#if laterClosed}
      <div class="error" role="status">
        {mt('done.blocked', { month: monthName(laterClosed, locale) })}
      </div>
    {/if}
    {#if failed}<div class="error" role="alert">{mt('done.error')}</div>{/if}
  </div>

  {#snippet footer()}
    <div class="bar">
      <button type="button" class="primary" onclick={() => router.go('/table')}>
        {mt('done.back')}
      </button>
      <button
        type="button"
        class="later"
        disabled={leaving || laterClosed !== undefined}
        onclick={reopen}
      >
        {mt('done.reopen')}
      </button>
    </div>
  {/snippet}
</ScreenFrame>

<style>
  /* The mockup's side margin is 22 px (the screen frame gives 18). */
  .page {
    display: flex;
    flex-direction: column;
    gap: 1.375rem;
    padding: 0 0.25rem;
  }
  .hero {
    display: flex;
    flex-direction: column;
    gap: 1.125rem;
  }
  .badge {
    box-sizing: content-box;
    width: 5.25rem;
    height: 5.25rem;
    border-radius: 50%;
    background: var(--mint);
    color: var(--on-accent);
    border: var(--border);
    box-shadow: var(--shadow-4);
    display: grid;
    place-items: center;
  }
  .texts {
    display: flex;
    flex-direction: column;
    gap: 0.5rem;
  }
  h1 {
    margin: 0;
    font-size: 2.25rem;
    line-height: 1.06;
    letter-spacing: -0.03em;
  }
  .mark {
    background: var(--yellow);
    color: var(--on-accent);
    padding: 0 0.375rem;
    border-radius: 0.5rem;
  }
  .body {
    font-size: 1rem;
    font-weight: 500;
    line-height: 1.45;
    color: var(--text-secondary);
  }
  .card {
    background: var(--card);
    border: var(--border);
    border-radius: 1.375rem;
    box-shadow: var(--shadow-4);
    overflow: hidden;
  }
  .row {
    display: flex;
    justify-content: space-between;
    align-items: center;
    gap: 0.75rem;
    min-height: 3rem;
    padding: 0 1rem;
    font-size: 0.9375rem;
    font-weight: 600;
  }
  .row + .row {
    box-sizing: content-box;
    border-top: 2px solid var(--separator);
  }
  strong {
    font-weight: 700;
  }
  /* Over the envelope: coral, and said in words too (colour is never the only signal). */
  .row.living.over {
    background: var(--coral-light);
    color: var(--on-accent);
  }
  .chip {
    align-self: flex-start;
    display: inline-flex;
    align-items: center;
    gap: 0.5rem;
    background: var(--card);
    border: 2px solid var(--border-color);
    border-radius: 999px;
    padding: 0.375rem 0.875rem 0.375rem 0.625rem;
    font-size: 0.8125rem;
    font-weight: 700;
  }
  .error {
    background: var(--coral);
    color: var(--on-accent);
    border: var(--border);
    border-radius: 1rem;
    padding: 0.625rem 0.875rem;
    font-size: 0.875rem;
    font-weight: 600;
  }
  .bar {
    margin: -0.75rem -1.125rem;
    padding: 0.875rem 1.125rem 1.75rem;
    background: var(--card);
    border-top: var(--border);
    display: flex;
    flex-direction: column;
    gap: 0.625rem;
  }
  .primary {
    min-height: 3.375rem;
    border: var(--border);
    border-radius: 1rem;
    background: var(--violet);
    color: var(--on-violet);
    box-shadow: var(--shadow-4);
    font-family: inherit;
    font-size: 1.0625rem;
    font-weight: 700;
    cursor: pointer;
  }
  .later {
    min-height: 2.75rem;
    border: 0;
    background: transparent;
    color: var(--violet-text);
    font-family: inherit;
    font-size: 1rem;
    font-weight: 700;
    cursor: pointer;
  }
</style>
