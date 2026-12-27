<script lang="ts">
  import type { Day } from '../../../engine';
  import ScreenFrame from '../../app/ScreenFrame.svelte';
  import { getApp } from '../../app/app.svelte';
  import { router } from '../../app/router.svelte';
  import { Button, DateSheet, MoneyField, PickerField, Segmented, Verdict } from '../../components';
  import Amount from '../../components/Amount.svelte';
  import { amountForScreenReader, formatAmount } from '../../format';
  import { formatDay } from '../../format-date';
  import { t } from '../../i18n/index.svelte';
  import { amountToEntry, cleanEntry, entryAmount } from './checkpoint-model';
  import { wholeUnits } from './money-text';
  import SimChart from './SimChart.svelte';
  import Suggestions from './Suggestions.svelte';
  import {
    affordableUpTo,
    itemLink,
    QUICK_AMOUNTS,
    parseQueryAmount,
    parseQueryDay,
    parseQueryMode,
    simulateLink,
    simulateOutcome,
    simulateSuggestions,
    type SimMode,
  } from './simulate-model';

  const app = getApp();
  const data = $derived(app.data);
  const currency = $derived(data?.budget.currency ?? { code: 'EUR', exponent: 2 });
  const negativeWord = $derived(t('common.negativeWord'));
  const symbol = $derived(currency.code === 'EUR' ? '€' : currency.code);

  // Starting values come from the query (`amount` in minor units, `date`, `mode`); nothing is ever saved.
  const query = router.query;
  const startAmount = parseQueryAmount(query.amount);
  let text = $state(startAmount === undefined ? '' : amountToEntry(startAmount));
  let date = $state<Day>(parseQueryDay(query.date) ?? app.today);
  let mode = $state<SimMode>(
    parseQueryMode(query.mode) === 'spread' ? 'once' : parseQueryMode(query.mode),
  );
  let sheetOpen = $state(false);
  let needsAmount = $state(false);

  const amount = $derived.by(() => {
    const units = entryAmount(cleanEntry(text));
    return units !== undefined && units > 0 ? units : undefined;
  });
  const input = $derived({ amount, date, mode });
  const outcome = $derived(data ? simulateOutcome(data, input) : undefined);
  const view = $derived(outcome?.kind === 'ready' ? outcome.view : undefined);
  const fitsUpTo = $derived(
    data && data.checkpoints.length > 0 && mode === 'once' ? affordableUpTo(data, date) : undefined,
  );
  const suggestions = $derived(data ? simulateSuggestions(data, input) : []);
  const verdictTitle = $derived(
    view
      ? view.verdict === 'yes'
        ? t('hcs.sim.yes')
        : view.verdict === 'tight'
          ? t('hcs.sim.tight')
          : t('hcs.sim.no')
      : '',
  );
  const lowWhole = $derived(view ? wholeUnits(view.low.balance, currency.exponent) : 0);

  const curveLabel = $derived.by(() => {
    if (!view) return '';
    const from = view.withPurchase[0]?.date ?? date;
    const to = view.withPurchase.at(-1)?.date ?? date;
    return t(`hcs.sim.curveLabel.${view.verdict}`, {
      from: formatDay(from),
      to: formatDay(to),
      amount: amountForScreenReader(lowWhole, currency, negativeWord),
      date: formatDay(view.low.date),
    });
  });

  function changeMode(next: SimMode) {
    if (next !== 'spread') {
      needsAmount = false;
      return;
    }
    // "Étalé" opens the dedicated screen; it needs an amount to spread.
    mode = 'once';
    if (amount === undefined) needsAmount = true;
    else router.go(simulateLink({ amount, date, mode: 'once' }, '/simulate/spread'));
  }
</script>

<ScreenFrame
  screen="Simulate"
  tab="simulate"
  state={view ? view.verdict : outcome?.kind === 'out-of-range' ? 'out-of-range' : 'empty'}
  gap={0.75}
>
  {#snippet footer()}
    {#if view}
      <Button variant="secondary" size="md" onclick={() => router.go(itemLink(input))}>
        {t('hcs.sim.addItem')}
      </Button>
    {/if}
  {/snippet}
  <h1>{t('hcs.sim.title')}</h1>

  <div class="frequency">
    <Segmented
      label={t('hcs.sim.frequency')}
      options={[
        { value: 'once', label: t('hcs.sim.once') },
        { value: 'recurring', label: t('hcs.sim.monthly') },
        { value: 'spread', label: t('hcs.sim.spread') },
      ]}
      bind:value={mode}
      onchange={changeMode}
    />
  </div>

  <div class="form">
    <MoneyField
      label={t('hcs.sim.amount')}
      currencySymbol={symbol}
      variant="compact"
      bind:value={text}
      onchange={() => (needsAmount = false)}
    />
    <PickerField
      label={t('hcs.sim.date')}
      value={formatDay(date)}
      onclick={() => (sheetOpen = true)}
    />
  </div>

  {#if needsAmount}<p class="hint" role="alert">{t('hcs.sim.spreadNeedsAmount')}</p>{/if}

  {#if view?.moved}
    <p class="hint">{t('hcs.sim.movedTo', { date: formatDay(view.effectiveDate) })}</p>
  {/if}

  {#if view}
    <Verdict verdict={view.verdict} title={verdictTitle}>
      {t('hcs.sim.lowest')}
      <strong><Amount units={lowWhole} {currency} {negativeWord} /></strong>
      {t('hcs.onDay', { date: formatDay(view.low.date) })}
    </Verdict>

    <SimChart {view} {currency} label={curveLabel} withLabel={t('hcs.sim.legendWith')} />

    {#if view.verdict === 'yes'}
      <p class="card">
        {t('hcs.sim.comfort1')}
        <mark>{t('hcs.sim.comfort2')}</mark>
        {t('hcs.sim.comfort3')}
      </p>
    {:else}
      <div class="card row">
        <p>
          {#if view.verdict === 'tight'}
            {t('hcs.sim.tightHint')}
          {:else if view.suggestedDate}
            {t('hcs.sim.passesFrom')} <mark>{formatDay(view.suggestedDate)}</mark>
          {:else}
            {t('hcs.sim.neverPasses', { date: formatDay(view.horizonEnd) })}
          {/if}
        </p>
        {#if mode === 'once' && amount !== undefined}
          <button
            type="button"
            class="spread"
            onclick={() =>
              router.go(simulateLink({ amount, date, mode: 'once' }, '/simulate/spread'))}
          >
            {t('hcs.sim.spreadButton')}
          </button>
        {/if}
      </div>
      <Suggestions {suggestions} {currency} />
    {/if}

    {#if view.savingsCut > 0}
      <p class="basis">
        {t('hcs.sim.savingsCut', { amount: formatAmount(view.savingsCut, currency) })}
      </p>
    {/if}
    {#if view.provision === 'active'}
      <p class="basis">
        {t(view.provisionSource === 'chosen' ? 'hcs.sim.basisChosen' : 'hcs.sim.basis', {
          amount: formatAmount(view.dailyRate, currency),
        })}
      </p>
    {:else}
      <div class="warning">
        <span class="bang" aria-hidden="true">!</span>
        <p>
          <b>{t('hcs.sim.unreliable.title')}</b>
          {view.provision === 'disabled'
            ? t('hcs.sim.unreliable.disabled')
            : t('hcs.sim.unreliable.body')}
        </p>
      </div>
    {/if}
  {:else if outcome?.kind === 'out-of-range'}
    <p class="card" role="alert">
      {t('hcs.sim.outOfRange', { date: formatDay(outcome.lastDay) })}
    </p>
  {:else if data && data.checkpoints.length === 0}
    <p class="basis">{t('hcs.sim.noBalance')}</p>
  {:else}
    <section class="help" aria-labelledby="sim-help">
      <h2 id="sim-help">{t('hcs.sim.help.title')}</h2>
      <p>{t('hcs.sim.help.body')}</p>
      {#if mode === 'once'}
        <p class="fit">
          {#if fitsUpTo !== undefined}
            {t(date === app.today ? 'hcs.sim.maxToday' : 'hcs.sim.maxOn', {
              amount: formatAmount(wholeUnits(fitsUpTo, currency.exponent), currency),
              date: formatDay(date),
            })}
          {:else}
            {t('hcs.sim.maxNone')}
          {/if}
        </p>
      {/if}
    </section>
    <div class="quick" role="group" aria-label={t('hcs.sim.quick')}>
      {#each QUICK_AMOUNTS as n (n)}
        <button type="button" onclick={() => (text = String(n))}>
          {formatAmount(n * 10 ** currency.exponent, currency)}
        </button>
      {/each}
    </div>
  {/if}
</ScreenFrame>

<DateSheet
  open={sheetOpen}
  title={t('hcs.sim.dateTitle')}
  closeLabel={t('common.close')}
  value={date}
  previousMonthLabel={t('hcs.checkpoint.previousMonth')}
  nextMonthLabel={t('hcs.checkpoint.nextMonth')}
  onselect={(day) => {
    date = day;
    sheetOpen = false;
  }}
  onclose={() => (sheetOpen = false)}
/>

<style>
  h1 {
    margin: 0;
    font-size: 1.625rem;
    font-weight: 700;
    line-height: 34px;
    letter-spacing: -0.02em;
  }
  /* The mockup's segmented control uses 14 px labels. */
  .frequency :global(button) {
    font-size: 0.875rem;
  }
  .form {
    display: grid;
    grid-template-columns: minmax(0, 1.1fr) minmax(0, 1fr);
    gap: 0.625rem;
  }
  /* The mockup's two fields: no gap under the label, and the date value on a 38 px line like the amount. */
  .form :global(.money) {
    gap: 0;
  }
  .form :global(.picker) {
    border-radius: 18px;
  }
  .form :global(.picker .value) {
    line-height: 2.375rem;
  }
  .hint {
    margin: 0;
    font-size: 0.8125rem;
    font-weight: 700;
    color: var(--ink);
    padding: 0 2px;
  }
  .card {
    margin: 0;
    background: var(--card);
    border: var(--border);
    border-radius: 18px;
    padding: 0.75rem 1rem;
    font-size: 0.9375rem;
    line-height: 1.35;
  }
  .card.row {
    display: flex;
    align-items: center;
    justify-content: space-between;
    gap: 0.5rem;
    padding: 0.5rem 0.5rem 0.5rem 1rem;
    line-height: 1.3;
  }
  .card.row p {
    margin: 0;
  }
  mark {
    background: var(--yellow);
    color: var(--on-accent);
    font-weight: 700;
    border-radius: 4px;
    padding: 0 4px;
  }
  p.card mark {
    background: var(--mint);
  }
  .spread {
    min-height: var(--min-target);
    border: 2px solid var(--border-color);
    border-radius: 12px;
    background: var(--card);
    color: var(--ink);
    font-family: inherit;
    font-size: 0.875rem;
    font-weight: 700;
    padding: 0 0.75rem;
    cursor: pointer;
    flex: none;
  }
  .help {
    background: var(--card);
    border: var(--border);
    border-radius: 18px;
    padding: 0.75rem 1rem;
  }
  .help h2 {
    margin: 0 0 0.25rem;
    font-size: 0.9375rem;
    font-weight: 700;
  }
  .help p {
    margin: 0;
    font-size: 0.8125rem;
    font-weight: 500;
    line-height: 1.4;
    color: var(--text-secondary);
  }
  .help p.fit {
    margin-top: 0.5rem;
    font-size: 0.9375rem;
    font-weight: 700;
    color: var(--ink);
  }
  .quick {
    display: grid;
    grid-template-columns: repeat(3, minmax(0, 1fr));
    gap: 0.5rem;
  }
  .quick button {
    min-height: var(--min-target);
    border: 2px solid var(--border-color);
    border-radius: 12px;
    background: var(--card);
    color: var(--ink);
    font-family: inherit;
    font-size: 1rem;
    font-weight: 700;
    cursor: pointer;
    box-shadow: var(--shadow-3);
  }
  .basis {
    margin: 0;
    font-size: 0.8125rem;
    font-weight: 500;
    line-height: 1.4;
    color: var(--text-secondary);
    padding: 0 2px;
  }
  .warning {
    display: flex;
    gap: 0.625rem;
    align-items: flex-start;
    background: var(--yellow);
    color: var(--on-accent);
    border: var(--border);
    border-radius: 16px;
    padding: 0.625rem 0.875rem;
    font-size: 0.875rem;
    font-weight: 500;
    line-height: 1.35;
  }
  .warning p {
    margin: 0;
  }
  .bang {
    flex: none;
    width: 1.375rem;
    height: 1.375rem;
    border-radius: 50%;
    background: #14121f;
    color: var(--yellow);
    display: flex;
    align-items: center;
    justify-content: center;
    font-size: 0.875rem;
    font-weight: 700;
  }
</style>
