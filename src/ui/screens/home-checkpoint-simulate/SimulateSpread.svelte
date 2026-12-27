<script lang="ts">
  import type { Day } from '../../../engine';
  import ScreenFrame from '../../app/ScreenFrame.svelte';
  import { getApp } from '../../app/app.svelte';
  import { router } from '../../app/router.svelte';
  import { Button, Card, Verdict } from '../../components';
  import Amount from '../../components/Amount.svelte';
  import { amountForScreenReader, formatAmount } from '../../format';
  import { formatDay } from '../../format-date';
  import { t } from '../../i18n/index.svelte';
  import BackLink from './BackLink.svelte';
  import { wholeUnits } from './money-text';
  import SimChart from './SimChart.svelte';
  import Suggestions from './Suggestions.svelte';
  import {
    installmentPlan,
    itemLink,
    parseQueryAmount,
    parseQueryDay,
    parseQueryInstallments,
    simulateLink,
    simulateOutcome,
    simulateSuggestions,
    installmentChoices,
  } from './simulate-model';

  const app = getApp();
  const data = $derived(app.data);
  const currency = $derived(data?.budget.currency ?? { code: 'EUR', exponent: 2 });
  const negativeWord = $derived(t('common.negativeWord'));

  const query = router.query;
  const amount = parseQueryAmount(query.amount);
  const date: Day = parseQueryDay(query.date) ?? app.today;
  let installments = $state<number>(parseQueryInstallments(query.installments));

  const input = $derived({ amount, date, mode: 'spread' as const, installments });
  const outcome = $derived(data ? simulateOutcome(data, input) : undefined);
  const view = $derived(outcome?.kind === 'ready' ? outcome.view : undefined);
  const suggestions = $derived(data ? simulateSuggestions(data, input, '/simulate/spread') : []);
  const choices = $derived(installmentChoices(installments));
  const plan = $derived(amount !== undefined ? installmentPlan(amount, installments) : undefined);
  const lowWhole = $derived(view ? wholeUnits(view.low.balance, currency.exponent) : 0);
  const title = $derived(
    view
      ? view.verdict === 'yes'
        ? t('hcs.sim.yes')
        : view.verdict === 'tight'
          ? t('hcs.sim.tight')
          : t('hcs.sim.no')
      : '',
  );
  const curveLabel = $derived(
    view
      ? t('hcs.spread.curveLabel', {
          count: installments,
          amount: amountForScreenReader(lowWhole, currency, negativeWord),
          date: formatDay(view.low.date),
        })
      : '',
  );

  function backToSimulate() {
    router.go(simulateLink({ amount, date, mode: 'once' }));
  }
</script>

<ScreenFrame
  screen="SimulateSpread"
  tab="simulate"
  state={view ? view.verdict : outcome?.kind === 'out-of-range' ? 'out-of-range' : 'empty'}
  gap={0.75}
  top={0.75}
>
  {#snippet footer()}
    {#if amount !== undefined && view && plan}
      <div class="add">
        <Button size="lg" onclick={() => router.go(itemLink(input))}>{t('hcs.spread.add')}</Button>
      </div>
    {/if}
  {/snippet}
  <div class="top">
    <BackLink label={t('hcs.back.simulate')} onclick={backToSimulate} />
  </div>
  <h1>{t('hcs.spread.title')}</h1>

  {#if amount !== undefined && view && plan}
    <p class="intro">
      {t('hcs.spread.intro', {
        amount: formatAmount(amount, currency),
        date: formatDay(date),
      })}
    </p>

    <div
      class="choices"
      style:grid-template-columns="repeat({choices.length}, minmax(0, 1fr))"
      role="group"
      aria-label={t('hcs.spread.count')}
    >
      {#each choices as n (n)}
        <button
          type="button"
          class:on={installments === n}
          aria-pressed={installments === n}
          onclick={() => (installments = n)}
        >
          <span class="n">{n}</span>
          <span class="unit">{t('hcs.spread.monthsUnit')}</span>
        </button>
      {/each}
    </div>

    <Card radius={22} shadow={0} padding="0 1rem" element="section">
      <div class="plan">
        <span>
          {plan.equal
            ? t('hcs.spread.installments', { count: installments })
            : t('hcs.spread.installmentsApprox', { count: installments })}
        </span>
        <span class="part">
          <Amount units={plan.first} {currency} {negativeWord} />
        </span>
      </div>
    </Card>

    <div class="verdict">
      <Verdict verdict={view.verdict} {title}>
        {t('hcs.sim.lowest')}
        <strong><Amount units={lowWhole} {currency} {negativeWord} /></strong>
        {t('hcs.onDay', { date: formatDay(view.low.date) })}
      </Verdict>
    </div>

    {#if view.moved}
      <p class="basis">{t('hcs.sim.movedTo', { date: formatDay(view.effectiveDate) })}</p>
    {/if}

    <SimChart
      {view}
      {currency}
      label={curveLabel}
      withLabel={t('hcs.sim.legendWithSpread')}
      spread
    />

    {#if view.verdict === 'no' && view.suggestedDate}
      <p class="basis">
        {t('hcs.sim.passesFrom')} <mark>{formatDay(view.suggestedDate)}</mark>
      </p>
    {:else if view.verdict === 'no'}
      <p class="basis">{t('hcs.sim.neverPasses', { date: formatDay(view.horizonEnd) })}</p>
    {/if}

    <Suggestions {suggestions} {currency} />

    {#if view.savingsCut > 0}
      <p class="basis">
        {t('hcs.sim.savingsCut', { amount: formatAmount(view.savingsCut, currency) })}
      </p>
    {/if}
    {#if view.provision !== 'active'}
      <p class="basis">
        <b>{t('hcs.sim.unreliable.title')}</b>
        {view.provision === 'disabled'
          ? t('hcs.sim.unreliable.disabled')
          : t('hcs.sim.unreliable.body')}
      </p>
    {/if}
  {:else if amount !== undefined && outcome?.kind === 'out-of-range'}
    <p class="basis" role="alert">
      {t('hcs.sim.outOfRange', { date: formatDay(outcome.lastDay) })}
    </p>
  {:else if amount !== undefined && data && data.checkpoints.length === 0}
    <p class="basis">{t('hcs.sim.noBalance')}</p>
  {:else}
    <p class="basis">{t('hcs.sim.spreadNeedsAmount')}</p>
  {/if}
</ScreenFrame>

<style>
  .top {
    display: flex;
    align-items: center;
    height: 2.75rem;
  }
  h1 {
    margin: 0;
    font-size: 1.875rem;
    font-weight: 700;
    line-height: 1.08;
    letter-spacing: -0.03em;
  }
  .intro {
    margin: 0;
    font-size: 0.9375rem;
    font-weight: 500;
    line-height: 1.4;
    color: var(--text-secondary);
  }
  .choices {
    display: grid;
    grid-template-columns: repeat(4, minmax(0, 1fr));
    gap: 0.5rem;
  }
  .choices button {
    min-height: 3.5rem;
    border: var(--border);
    border-radius: 16px;
    background: var(--card);
    color: var(--ink);
    font-family: inherit;
    display: flex;
    flex-direction: column;
    align-items: center;
    justify-content: center;
    cursor: pointer;
    padding: 0;
    line-height: 1;
  }
  .choices button.on {
    background: var(--yellow);
    color: var(--on-accent);
    box-shadow: var(--shadow-3);
  }
  .n {
    font-size: 1.375rem;
    font-weight: 700;
  }
  .unit {
    font-size: 0.6875rem;
    font-weight: 600;
  }
  .plan {
    display: flex;
    align-items: center;
    justify-content: space-between;
    gap: 0.5rem;
    min-height: 3.25rem;
    font-size: 0.9375rem;
    font-weight: 600;
  }
  .part {
    font-size: 1.375rem;
    font-weight: 700;
  }
  /* This screen's mockup sets "Oui, mais juste" in 30 px, not the 32 px of the simulation screen. */
  .verdict :global(.tight .title) {
    font-size: 1.875rem;
    letter-spacing: -0.02em;
  }
  .basis {
    margin: 0;
    font-size: 0.8125rem;
    font-weight: 500;
    color: var(--text-secondary);
    padding: 0 2px;
  }
  mark {
    background: var(--yellow);
    color: var(--on-accent);
    font-weight: 700;
    border-radius: 4px;
    padding: 0 4px;
  }
  /* 14 px under the button: the frame's footer adds 12. */
  .add {
    margin-bottom: 2px;
  }
</style>
