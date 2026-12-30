<script lang="ts">
  import { addMonths, monthOf, asOf, type BudgetData } from '../../../engine';
  import { getApp } from '../../app/app.svelte';
  import { router } from '../../app/router.svelte';
  import ScreenFrame from '../../app/ScreenFrame.svelte';
  import { formatAmount } from '../../format';
  import { formatMonthYear } from '../../format-date';
  import {
    closeMonthOf,
    closingBlock,
    closingView,
    defaultClosingMonth,
    isValidMonth,
  } from './closing-model';
  import FormHeader from './FormHeader.svelte';
  import { monthName } from './names';
  import { secondSegment } from './route-path';
  import { mt } from './t';

  const app = getApp();
  const locale = 'fr-FR';
  // The month comes from the route; a malformed one falls back to the month before the current one.
  const month = $derived(
    isValidMonth(secondSegment())
      ? secondSegment()
      : app.data
        ? defaultClosingMonth($state.snapshot(app.data) as BudgetData, app.today)
        : addMonths(monthOf(app.today), -1),
  );
  const view = $derived(
    app.data
      ? closingView(asOf($state.snapshot(app.data) as BudgetData, app.today), month)
      : undefined,
  );
  const currency = $derived(app.data?.budget.currency ?? { code: 'EUR', exponent: 2 });
  const name = $derived(monthName(month, locale));
  const block = $derived(
    app.data ? closingBlock($state.snapshot(app.data) as BudgetData, month, app.today) : undefined,
  );
  const blockText = $derived(
    !block
      ? undefined
      : block.reason === 'previousOpen'
        ? mt('closing.blocked.previousOpen', { month: monthName(block.month, locale) })
        : mt(`closing.blocked.${block.reason}`),
  );
  let busy = $state(false);
  let leaving = $state(false);
  let failed = $state(false);

  // A month that is already closed has nothing to confirm: show its confirmation.
  $effect(() => {
    if (view?.closed && !leaving) router.replace(`/closing/${month}/done`);
  });

  const signed = (units: number, key: string) =>
    formatAmount(units, currency, locale, { signed: key === 'income' });

  async function confirm() {
    const target = month;
    if (block) return;
    busy = true;
    leaving = true;
    failed = false;
    try {
      await app.update((d) => closeMonthOf(d, target, app.today));
      router.go(`/closing/${target}/done`);
    } catch {
      failed = true;
      leaving = false;
    } finally {
      busy = false;
    }
  }
  const rowLabel = (key: string) => mt(`closing.${key}`);
</script>

<ScreenFrame screen="Closing" top={0.75} gap={0.875}>
  <FormHeader
    backLabel={mt('closing.back')}
    title={mt('closing.ended')}
    chevron
    onback={() => router.go('/table')}
  >
    {#snippet trailing()}<span class="pill">{mt('closing.ended')}</span>{/snippet}
  </FormHeader>
  <div class="intro">
    <h1>{mt('closing.heading', { month: name })}</h1>
    <div class="sub">{mt('closing.intro')}</div>
  </div>

  {#if view}
    <div class="card">
      <table>
        <colgroup><col /><col class="planned" /><col class="actual" /></colgroup>
        <thead>
          <tr>
            <th scope="col" class="first">{formatMonthYear(month, locale)}</th>
            <th scope="col" class="num">{mt('closing.planned')}</th>
            <th scope="col" class="num">{mt('closing.actual')}</th>
          </tr>
        </thead>
        <tbody>
          {#each view.rows as row (row.key)}
            <tr class:final={row.key === 'living'}>
              <th scope="row" class="first">{rowLabel(row.key)}</th>
              <td class="num">
                {row.planned === undefined ? '' : signed(row.planned, row.key)}
              </td>
              <td
                class="num"
                class:changed={row.planned !== undefined && row.actual !== row.planned}
                class:long={row.key === 'living' && signed(row.actual, row.key).length > 7}
              >
                {signed(row.actual, row.key)}
              </td>
            </tr>
          {/each}
        </tbody>
      </table>
    </div>

    {#if view.daily === undefined}<div class="unknown">{mt('closing.unknown')}</div>{/if}
    <div class="warning">{mt('closing.warning')}</div>
    {#if blockText}<div class="error" role="status">{blockText}</div>{/if}
    {#if failed}<div class="error" role="alert">{mt('closing.error')}</div>{/if}
  {/if}

  {#snippet footer()}
    <div class="bar">
      <button
        type="button"
        class="primary"
        disabled={busy || block !== undefined}
        onclick={confirm}
      >
        <svg
          width="20"
          height="20"
          viewBox="0 0 24 24"
          fill="none"
          stroke="currentColor"
          stroke-width="2.4"
          stroke-linecap="round"
          stroke-linejoin="round"
          aria-hidden="true"
        >
          <rect x="5" y="11" width="14" height="9" rx="2" /><path d="M8 11V8a4 4 0 018 0v3" />
        </svg>{mt('closing.confirm', { month: name })}
      </button>
      <button type="button" class="later" onclick={() => router.go('/table')}>
        {mt('closing.later')}
      </button>
    </div>
  {/snippet}
</ScreenFrame>

<style>
  /* The dark mockup's table header is #2A2645 (no token has that value in both themes). */
  @media (prefers-color-scheme: dark) {
    .card {
      --head-bg: #2a2645;
    }
    :global(:root[data-theme='light']) .card {
      --head-bg: var(--bg);
    }
  }
  :global(:root[data-theme='dark']) .card {
    --head-bg: #2a2645;
  }
  .intro {
    display: flex;
    flex-direction: column;
    gap: 0.375rem;
  }
  h1 {
    margin: 0;
    font-size: 2rem;
    line-height: 1.08;
    letter-spacing: -0.03em;
  }
  .sub {
    font-size: 0.9375rem;
    font-weight: 500;
    line-height: 1.4;
    color: var(--text-secondary);
  }
  .card {
    background: var(--card);
    border: var(--edge);
    border-radius: 1.375rem;
    overflow: hidden;
  }
  table {
    width: 100%;
    border-collapse: separate;
    border-spacing: 0;
    table-layout: fixed;
  }
  col.planned {
    width: 84px;
  }
  col.actual {
    width: 108px;
  }
  th,
  td {
    padding: 0;
    font-size: 0.9375rem;
    text-align: left;
  }
  th.first {
    padding-left: 1rem;
  }
  td.num:last-child,
  th.num:last-child {
    padding-right: 1rem;
  }
  tbody tr {
    height: 3rem;
  }
  tbody th,
  tbody td {
    border-top: 2px solid var(--separator);
  }
  thead tr {
    background: var(--head-bg, var(--bg));
    height: 2.25rem;
  }
  thead th {
    font-size: 0.75rem;
    font-weight: 600;
    color: var(--text-secondary);
  }
  .first {
    font-weight: 600;
  }
  .num {
    text-align: right;
    white-space: nowrap;
  }
  tbody td.num {
    font-weight: 500;
    color: var(--text-secondary);
  }
  tbody td.num:last-child {
    font-size: 1rem;
    font-weight: 700;
    color: var(--ink);
  }
  thead .num {
    font-weight: 600;
  }
  td.changed {
    text-decoration: underline;
    text-decoration-thickness: 2px;
    text-underline-offset: 4px;
  }
  tr.final {
    background: var(--yellow);
    color: var(--on-accent);
    height: 3.875rem;
  }
  tr.final th,
  tr.final td {
    border-top-color: var(--separator);
  }
  tr.final .first {
    font-size: 1rem;
    font-weight: 700;
  }
  tr.final td.num {
    font-weight: 600;
    color: var(--on-accent);
  }
  tr.final td.num:last-child {
    font-size: 1.375rem;
    font-weight: 700;
  }
  /* A long amount ("2 810,05 €") would overflow its 92 px column at 22 px: it shrinks instead, to 16 px so that
     it keeps about 10 px from the planned amount (17 px left 4 px). */
  tr.final td.num.long:last-child {
    font-size: 1rem;
  }
  .pill {
    display: flex;
    align-items: center;
    gap: 6px;
    background: var(--card);
    border: var(--edge);
    border-radius: 999px;
    padding: 4px 12px;
    font-size: 0.8125rem;
    font-weight: 600;
  }
  .unknown {
    background: var(--card);
    border: var(--edge);
    border-radius: 1rem;
    padding: 0.625rem 0.875rem;
    font-size: 0.875rem;
    font-weight: 500;
    line-height: 1.35;
  }
  .warning {
    background: var(--card);
    border: 1.5px dashed var(--border-color);
    border-radius: 1rem;
    padding: 0.75rem 0.875rem;
    font-size: 0.875rem;
    font-weight: 500;
    line-height: 1.4;
  }
  .error {
    background: var(--coral);
    color: var(--on-accent);
    border: var(--edge);
    border-radius: 1rem;
    padding: 0.625rem 0.875rem;
    font-size: 0.875rem;
    font-weight: 600;
  }
  .bar {
    margin: -0.75rem -1.125rem;
    padding: 0.875rem 1.125rem 1.75rem;
    background: var(--card);
    border-top: 1px solid var(--separator);
    display: flex;
    flex-direction: column;
    gap: 0.625rem;
  }
  .primary {
    min-height: 3.375rem;
    border: var(--outline);
    border-radius: 1rem;
    background: var(--violet);
    color: var(--on-violet);
    box-shadow: var(--shadow);
    font-family: inherit;
    font-size: 1.0625rem;
    font-weight: 700;
    cursor: pointer;
    display: flex;
    align-items: center;
    justify-content: center;
    gap: 0.625rem;
  }
  .primary:disabled {
    opacity: 0.5;
    cursor: not-allowed;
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
