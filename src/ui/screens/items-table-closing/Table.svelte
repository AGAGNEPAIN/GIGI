<script lang="ts">
  import { MediaQuery } from 'svelte/reactivity';
  import {
    addMonths,
    currentMonth as monthLived,
    monthOf,
    type BudgetData,
    type Month,
  } from '../../../engine';
  import { getApp } from '../../app/app.svelte';
  import { router } from '../../app/router.svelte';
  import ScreenFrame from '../../app/ScreenFrame.svelte';
  import { Button, Icon, Segmented } from '../../components';
  import GapSheet from './GapSheet.svelte';
  import MonthList from './MonthList.svelte';
  import OpeningSheet from './OpeningSheet.svelte';
  import TableGrid from './TableGrid.svelte';
  import { monthYearShort } from './names';
  import { mt } from './t';
  import { tableHint } from './table-hint.svelte';
  import {
    WINDOW_MONTHS,
    WINDOW_STEP,
    buildTableView,
    hasSharedCategory,
    isCharge,
    shiftWindowStart,
    windowBounds,
    windowStart,
    type OpeningCell,
  } from './table-model';
  import { tableOrder } from './table-order.svelte';
  import { rememberPlace, takePlace } from './table-place';

  const locale = 'fr-FR';
  const app = getApp();
  /** Twelve months side by side need room: a phone shows one month at a time instead. */
  const wide = new MediaQuery('min-width: 35rem', false);
  const currentMonth = $derived(
    app.data ? monthLived($state.snapshot(app.data) as BudgetData, app.today) : monthOf(app.today),
  );
  /** A budget made while its first pay is waited for is still in the month before. */
  const startMonth = $derived(
    app.data && app.data.budget.startMonth < currentMonth
      ? app.data.budget.startMonth
      : currentMonth,
  );
  const addressOf = (month: Month) => (month === currentMonth ? '/table' : `/table?from=${month}`);

  // The month shown at once after a tap; the address (`?from=`) catches up and takes over again.
  let tapped = $state<Month>();
  let address = router.query.from;
  const place = takePlace();
  if (place !== undefined && address === undefined) {
    tapped = place;
    router.replace(`/table?from=${place}`);
  }
  $effect(() => {
    if (router.query.from === address) return;
    address = router.query.from;
    tapped = undefined;
  });
  /** The first month of the grid, or the month of the list. */
  const from = $derived(tapped ?? windowStart(router.query.from, startMonth, currentMonth));
  const view = $derived(
    app.data
      ? buildTableView(
          $state.snapshot(app.data) as BudgetData,
          app.today,
          wide.current ? WINDOW_MONTHS : 1,
          from,
        )
      : undefined,
  );
  const bounds = $derived(windowBounds(startMonth, currentMonth));
  const canGoBack = $derived(from > bounds.min);
  const canGoForward = $derived(from < bounds.max);
  const isCurrent = $derived(from === currentMonth);
  const rangeText = $derived(
    mt('table.nav.range', {
      from: monthYearShort(`${from}-01`, locale),
      to: monthYearShort(`${addMonths(from, WINDOW_MONTHS - 1)}-01`, locale),
    }),
  );
  /** Whether a check mark is drawn somewhere: a real amount typed ahead, in a month to come. */
  const hasTypedAhead = $derived(
    view?.blocks.some((b) =>
      b.rows.some((r) =>
        r.statuses.some(
          (s, i) =>
            s === 'actual' &&
            view.columns[i]!.cellStatus === 'planned' &&
            (wide.current || r.values[i] !== 0),
        ),
      ),
    ) ?? false,
  );
  const canGroup = $derived(hasSharedCategory(app.data?.items ?? []));
  const currency = $derived(app.data?.budget.currency);
  /** The opening balance being edited. */
  let editing = $state<OpeningCell>();
  let explaining = $state(false);

  /** Shows another month; the address keeps it (`?from=`) so that it can be linked. */
  function goTo(target: Month) {
    if (target === from) return;
    tapped = target;
    router.replace(addressOf(target));
  }
  const move = (months: number) => goTo(shiftWindowStart(from, months, startMonth, currentMonth));
  /** Leaves for a form, which comes back to the month shown here. */
  function open(target: string) {
    rememberPlace(isCurrent ? undefined : from);
    router.go(target);
  }
  function openAmount(target: string) {
    tableHint.learnt();
    open(target);
  }
</script>

<ScreenFrame screen="Table" tab="table">
  <div class="top">
    <h1>{mt('table.title')}</h1>
    <button
      type="button"
      class="action"
      onclick={() => router.go(`/closing/${addMonths(currentMonth, -1)}`)}
    >
      <Icon name="lock" size={18} />{mt('table.close')}
    </button>
    <button
      type="button"
      class="action primary"
      aria-label={mt('table.addItem')}
      onclick={() => open('/items/new')}
    >
      <Icon name="plus" size={20} stroke={3} />{mt('table.addItemLabel')}
    </button>
  </div>

  {#if view && currency}
    {#if tableHint.visible}
      <p class="hint">{mt(wide.current ? 'table.hint' : 'table.hintRow')}</p>
    {/if}
    {#if canGroup}
      <div class="order">
        <Segmented
          label={mt('table.order.label')}
          options={[
            { value: 'category', label: mt('table.order.category') },
            { value: 'date', label: mt('table.order.date') },
          ]}
          value={tableOrder.current}
          onchange={(order) => tableOrder.set(order)}
        />
      </div>
    {/if}
    {#if wide.current}
      <TableGrid
        {view}
        {currency}
        onopen={openAmount}
        onedit={(cell) => (editing = cell)}
        onexplain={() => (explaining = true)}
      />
      <div class="nav" role="group" aria-label={mt('table.nav.label')}>
        <button
          type="button"
          class="step"
          aria-label={mt('table.nav.previous')}
          aria-disabled={canGoBack ? undefined : 'true'}
          onclick={() => canGoBack && move(-WINDOW_STEP)}
        >
          <span class="flip"><Icon name="chevron" size={20} stroke={2.6} /></span>
        </button>
        <span class="range" data-testid="table-range">{rangeText}</span>
        {#if !isCurrent}
          <button type="button" class="today" onclick={() => goTo(currentMonth)}>
            {mt('table.nav.today')}
          </button>
        {/if}
        <button
          type="button"
          class="step"
          aria-label={mt('table.nav.next')}
          aria-disabled={canGoForward ? undefined : 'true'}
          onclick={() => canGoForward && move(WINDOW_STEP)}
        >
          <Icon name="chevron" size={20} stroke={2.6} />
        </button>
      </div>
    {:else}
      <MonthList
        {view}
        {currency}
        {currentMonth}
        {bounds}
        onmonth={goTo}
        onopen={openAmount}
        onedit={(cell) => (editing = cell)}
        onexplain={() => (explaining = true)}
      />
    {/if}
    {#if hasTypedAhead}
      <p class="legend">
        <span><Icon name="check" size={14} stroke={3} /></span>{mt('table.legend.typedAhead')}
      </p>
    {/if}
    {#if wide.current && view.unlisted.length > 0}
      <section class="unlisted" aria-labelledby="unlisted-title">
        <h2 id="unlisted-title">{mt('table.unlisted')}</h2>
        <p>{mt('table.unlistedHint')}</p>
        <ul>
          {#each view.unlisted as item (item.id)}
            <li>
              <button type="button" onclick={() => open(`/items/${encodeURIComponent(item.id)}`)}>
                {item.label}
                <Icon name="chevron" size={16} stroke={2.4} />
              </button>
            </li>
          {/each}
        </ul>
      </section>
    {/if}
    {#if app.data?.items.some(isCharge)}
      <div class="manage">
        <Button variant="link" size="sm" onclick={() => open('/settings/categories?back=table')}>
          {mt('categories.manage')}
        </Button>
      </div>
    {/if}
    <GapSheet
      open={explaining}
      {view}
      {currency}
      onclose={() => (explaining = false)}
      onbalance={() => open('/checkpoint')}
    />
    <OpeningSheet cell={editing} onclose={() => (editing = undefined)} />
  {/if}
</ScreenFrame>

<style>
  .top {
    display: flex;
    align-items: center;
    gap: 0.625rem;
    flex-wrap: wrap;
  }
  h1 {
    margin: 0 auto 0 0;
    font-size: 1.75rem;
    line-height: 2.25rem;
    letter-spacing: -0.02em;
  }
  .action {
    min-height: 2.75rem;
    border: var(--edge);
    border-radius: 0.875rem;
    background: var(--card);
    color: var(--ink);
    display: inline-flex;
    align-items: center;
    gap: 0.375rem;
    padding: 0 0.75rem;
    font-family: inherit;
    font-size: 0.875rem;
    font-weight: 700;
    cursor: pointer;
  }
  .action.primary {
    border: var(--outline);
    box-shadow: var(--shadow);
    background: var(--violet);
    color: var(--on-violet);
    font-size: 0.9375rem;
    padding: 0 0.875rem 0 0.625rem;
  }
  .manage {
    display: flex;
    justify-content: center;
    padding-bottom: 0.75rem;
  }
  .order {
    max-width: 24rem;
  }
  .nav {
    display: flex;
    align-items: center;
    gap: 0.5rem;
    flex-wrap: wrap;
    padding: 0.625rem 0 0.25rem;
  }
  .range {
    flex: 1;
    min-width: 0;
    text-align: center;
    font-size: 0.8125rem;
    font-weight: 700;
    color: var(--text-secondary);
  }
  .step,
  .today {
    min-width: 2.75rem;
    min-height: 2.75rem;
    border: var(--edge);
    border-radius: 0.875rem;
    background: var(--card);
    color: var(--ink);
    display: inline-flex;
    align-items: center;
    justify-content: center;
    font-family: inherit;
    font-size: 0.875rem;
    font-weight: 700;
    padding: 0 0.75rem;
    cursor: pointer;
  }
  .step {
    padding: 0;
  }
  .step[aria-disabled='true'] {
    opacity: 0.4;
    cursor: default;
  }
  .flip {
    display: inline-flex;
    transform: scaleX(-1);
  }
  .hint {
    margin: 0;
    font-size: 0.8125rem;
    font-weight: 500;
    color: var(--text-secondary);
  }
  .unlisted {
    display: flex;
    flex-direction: column;
    gap: 0.375rem;
    padding-bottom: 0.75rem;
  }
  .unlisted h2 {
    margin: 0;
    font-size: 1rem;
    font-weight: 700;
  }
  .unlisted p {
    margin: 0;
    font-size: 0.75rem;
    font-weight: 500;
    color: var(--text-secondary);
  }
  .unlisted ul {
    margin: 0;
    padding: 0;
    list-style: none;
    display: flex;
    flex-direction: column;
    gap: 0.5rem;
  }
  .unlisted button {
    width: 100%;
    min-height: 2.75rem;
    display: flex;
    align-items: center;
    justify-content: space-between;
    gap: 0.5rem;
    padding: 0 0.875rem;
    border: var(--edge);
    border-radius: 0.875rem;
    background: var(--card);
    color: var(--ink);
    font-family: inherit;
    font-size: 0.9375rem;
    font-weight: 600;
    text-align: left;
    cursor: pointer;
  }
  .legend {
    margin: 0;
    padding-bottom: 0.5rem;
    display: flex;
    align-items: center;
    gap: 0.375rem;
    font-size: 0.75rem;
    font-weight: 600;
    color: var(--text-secondary);
  }
  .legend span {
    display: inline-flex;
    color: var(--violet-text);
  }
</style>
