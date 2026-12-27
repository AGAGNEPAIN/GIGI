<script lang="ts">
  import type { BudgetData } from '../../../engine';
  import { getApp } from '../../app/app.svelte';
  import { router } from '../../app/router.svelte';
  import ScreenFrame from '../../app/ScreenFrame.svelte';
  import { Icon } from '../../components';
  import { amountForScreenReader, formatAmount } from '../../format';
  import { formatDay, formatMonthYear } from '../../format-date';
  import { t } from '../../i18n/index.svelte';
  import { defaultClosingMonth } from './closing-model';
  import ItemCell from './ItemCell.svelte';
  import OpeningSheet from './OpeningSheet.svelte';
  import TableAmount from './TableAmount.svelte';
  import { columnLabel, monthYearShort } from './names';
  import {
    WINDOW_MONTHS,
    WINDOW_STEP,
    buildTableView,
    shiftWindowStart,
    windowBounds,
    windowStart,
    yearBands,
    type OpeningCell,
    type RowSub,
    type TableRow,
  } from './table-model';
  import { tick } from 'svelte';
  import { addMonths, periodOf, type Month } from '../../../engine';
  import { mt } from './t';

  const locale = 'fr-FR';
  const app = getApp();
  const startDay = $derived(app.data?.budget.periodStartDay ?? 1);
  const startMonth = $derived(app.data?.budget.startMonth ?? periodOf(app.today, startDay));
  const currentMonth = $derived(periodOf(app.today, startDay));
  // The window shown at once after a tap; the address (`?from=`) catches up and takes over again.
  let tapped = $state<Month>();
  $effect(() => {
    void router.query.from;
    tapped = undefined;
  });
  const from = $derived(tapped ?? windowStart(router.query.from, startMonth, app.today, startDay));
  const view = $derived(
    app.data
      ? buildTableView($state.snapshot(app.data) as BudgetData, app.today, WINDOW_MONTHS, from)
      : undefined,
  );
  const bounds = $derived(windowBounds(startMonth, app.today, startDay));
  const canGoBack = $derived(from > bounds.min);
  const canGoForward = $derived(from < bounds.max);
  const isCurrent = $derived(from === currentMonth);
  const bands = $derived(view ? yearBands(view.columns.map((c) => c.month)) : []);
  const rangeText = $derived(
    mt('table.nav.range', {
      from: monthYearShort(`${from}-01`, locale),
      to: monthYearShort(`${addMonths(from, WINDOW_MONTHS - 1)}-01`, locale),
    }),
  );
  let scroller = $state<HTMLElement>();
  let head = $state<HTMLElement>();
  /** The header has scrolled out of the screen: a bar repeats the months at the top. */
  let headGone = $state(false);
  let scrollX = $state(0);
  $effect(() => {
    if (!head) return;
    const seen = new IntersectionObserver(([entry]) => {
      headGone =
        entry !== undefined &&
        !entry.isIntersecting &&
        entry.boundingClientRect.top < (entry.rootBounds?.top ?? 0);
    });
    seen.observe(head);
    return () => seen.disconnect();
  });
  /** The opening balance being edited. */
  let editing = $state<OpeningCell>();

  /** Moves the window; the address keeps it (`?from=`) so that it can be linked. A limit button does nothing. */
  async function goTo(target: string | undefined) {
    if (target === undefined || target === from) return;
    tapped = target as Month;
    router.replace(target === currentMonth ? '/table' : `/table?from=${target}`);
    await tick();
    if (scroller) scroller.scrollLeft = 0;
  }
  const move = (months: number) =>
    goTo(shiftWindowStart(from, months, startMonth, app.today, startDay));
  const currency = $derived(app.data?.budget.currency);
  const negativeWord = $derived(t('common.negativeWord'));
  const colCount = $derived(view?.columns.length ?? 0);

  /**
   * Width of each month column in rem: the usual 5.5 rem, wider when an amount of the column is longer than what fits
   * (a large or negative amount would otherwise run into the neighbouring column).
   */
  const MIN_COL_REM = 5.5;
  const CHAR_REM = 0.63;
  const PADDING_REM = 1;
  /** The labels are drawn over their row: their column is only a margin. */
  const LABEL_COL_REM = 0.25;
  const colWidths = $derived.by(() => {
    if (!view || !currency) return [];
    return view.columns.map((_, i) => {
      const amounts = [
        ...view.blocks.flatMap((b) => b.rows.map((r) => r.values[i] ?? 0)),
        view.totals[i] ?? 0,
        view.openings[i]?.value ?? 0,
        view.incomes[i] ?? 0,
        view.savings[i] ?? 0,
        view.closings[i] ?? 0,
      ];
      const longest = Math.max(...amounts.map((v) => formatAmount(v, currency, locale).length));
      return Math.max(MIN_COL_REM, longest * CHAR_REM + PADDING_REM);
    });
  });
  const tableWidth = $derived(LABEL_COL_REM + colWidths.reduce((sum, w) => sum + w, 0));

  function subText(sub: RowSub): string | undefined {
    switch (sub.kind) {
      case 'day':
        return mt('table.day', { day: sub.day });
      case 'date':
        return formatDay(sub.date, locale);
      case 'variable':
        return mt('table.variable');
      case 'estimate':
        return mt('table.estimate');
      case 'reimbursement':
        return mt('table.shared');
      default:
        return undefined;
    }
  }
  const rowLabel = (r: TableRow): string =>
    r.special === 'untracked'
      ? mt('table.untracked')
      : r.special === 'reimbursement'
        ? mt('table.reimbursement', { label: r.of ?? '' })
        : (r.label ?? '');

  const statusLabel = (s: 'planned' | 'actual' | 'closed') => mt(`table.status.${s}`);
  const cellLabel = (
    r: TableRow,
    month: string,
    value: number,
    s: 'planned' | 'actual' | 'closed',
  ) =>
    mt('table.cell', {
      item: rowLabel(r),
      month: formatMonthYear(month, locale),
      amount: value === 0 ? mt('table.noAmount') : formatAmount(value, currency!, locale),
      status: statusLabel(s),
    });
</script>

{#snippet sums(key: 'plusIncome' | 'minusTotal' | 'minusSavings', values: number[])}
  <tr class="total">
    <th scope="row" class="stick"><span class="label">{mt(`table.${key}`)}</span></th>
    {#each values as value, i (view!.columns[i]!.month)}
      <td class="num"><TableAmount units={value} currency={currency!} {negativeWord} /></td>
    {/each}
  </tr>
{/snippet}

<ScreenFrame screen="Table" tab="table">
  <div class="top">
    <h1>{mt('table.title')}</h1>
    <button
      type="button"
      class="action"
      onclick={() =>
        router.go(`/closing/${defaultClosingMonth(app.today, app.data?.budget.periodStartDay)}`)}
    >
      <Icon name="lock" size={18} />{mt('table.close')}
    </button>
    <button
      type="button"
      class="action primary"
      aria-label={mt('table.addItem')}
      onclick={() => router.go('/items/new')}
    >
      <Icon name="plus" size={20} stroke={3} />{mt('table.addItemLabel')}
    </button>
  </div>

  {#if view && currency}
    <div class="card">
      <div class="months" class:shown={headGone} aria-hidden="true">
        <div class="track" style:transform="translateX({-scrollX}px)">
          {#each view.columns as col, i (col.month)}
            <span class:now={col.isToday} style:width="{colWidths[i]}rem">
              {columnLabel(col.month, locale)}
            </span>
          {/each}
        </div>
      </div>
      <div
        class="scroller"
        bind:this={scroller}
        onscroll={(e) => (scrollX = e.currentTarget.scrollLeft)}
      >
        <table style:width="{tableWidth}rem">
          <caption class="sr">{mt('table.caption')}</caption>
          <colgroup>
            <col class="firstcol" />
            {#each view.columns as col, i (col.month)}<col
                class="monthcol"
                style:width="{colWidths[i]}rem"
              />{/each}
          </colgroup>
          <thead>
            <tr class="years" aria-hidden="true">
              <td class="stick yearcorner"></td>
              {#each bands as band (band.year)}
                <td colspan={band.span} class="year" data-year={band.year}>
                  <span class="yearlabel">{band.year}</span>
                </td>
              {/each}
            </tr>
            <tr bind:this={head}>
              <th scope="col" class="stick head"><span class="sr">{mt('table.colItem')}</span></th>
              {#each view.columns as col (col.month)}
                <th
                  scope="col"
                  class="head month"
                  class:closedhead={col.cellStatus === 'closed'}
                  aria-current={col.isToday ? 'date' : undefined}
                >
                  <span class="mlabel">
                    <span aria-hidden="true">{columnLabel(col.month, locale)}</span><span
                      class="sr"
                    >
                      {formatMonthYear(col.month, locale)}
                    </span>
                  </span>
                  {#if col.cellStatus === 'closed'}
                    <span class="badge closed">
                      <Icon name="lock" size={11} stroke={2.6} />{mt('table.badge.closed')}
                    </span>
                  {:else if col.isToday}
                    <span class="badge current">{mt('table.badge.current')}</span>
                  {:else if col.cellStatus === 'planned'}
                    <span class="badge planned">{mt('table.badge.planned')}</span>
                  {:else}
                    <span class="badge actual">{mt('table.badge.actual')}</span>
                  {/if}
                </th>
              {/each}
            </tr>
          </thead>
          {#each view.blocks as block (block.id)}
            <tbody>
              <tr class="block">
                <th scope="rowgroup" class="stick blocklabel">
                  <span class="label">{mt(`table.block.${block.id}`)}</span>
                </th>
                <td colspan={colCount}></td>
              </tr>
              {#each block.rows as row (row.key)}
                {@const sub = subText(row.sub)}
                <tr class="item">
                  <th scope="row" class="stick rowlabel">
                    <span class="label">
                      <span class="name" title={rowLabel(row)}>{rowLabel(row)}</span>
                      {#if sub}<span class="sub">{sub}</span>{/if}
                    </span>
                  </th>
                  {#each view.columns as col, i (col.month)}
                    {@const value = row.values[i] ?? 0}
                    {@const status = row.statuses[i] ?? col.cellStatus}
                    <td class="num">
                      {#if row.special === 'untracked'}
                        <div class="plain {status}">
                          <TableAmount units={value} {currency} {negativeWord} />
                          {#if status !== 'closed'}<span class="bar" aria-hidden="true"></span>{/if}
                        </div>
                      {:else}
                        <ItemCell
                          {status}
                          label={cellLabel(row, col.month, value, status)}
                          onclick={() => router.go(row.target!(col.month))}
                        >
                          {#if value === 0}
                            <span aria-hidden="true">–</span><span class="sr">
                              {mt('table.noAmount')}
                            </span>
                          {:else}
                            <TableAmount units={value} {currency} {negativeWord} />
                          {/if}
                        </ItemCell>
                      {/if}
                    </td>
                  {/each}
                </tr>
              {/each}
            </tbody>
          {/each}
          <tfoot>
            <tr class="opening">
              <th scope="row" class="stick"><span class="label">{mt('table.opening')}</span></th>
              {#each view.openings as opening, i (view.columns[i]!.month)}
                <td class="num">
                  {#if opening.editable}
                    <button
                      type="button"
                      class="edit"
                      aria-label={mt('table.openingCell', {
                        month: formatMonthYear(view.columns[i]!.month, locale),
                        amount: amountForScreenReader(
                          opening.value,
                          currency,
                          negativeWord,
                          locale,
                        ),
                        state: mt(`table.opening.${opening.state}`),
                      })}
                      onclick={() => (editing = opening)}
                    >
                      <TableAmount units={opening.value} {currency} {negativeWord} />
                      <span class="sub">{mt(`table.opening.${opening.state}`)}</span>
                    </button>
                  {:else}
                    <TableAmount units={opening.value} {currency} {negativeWord} />
                  {/if}
                </td>
              {/each}
            </tr>
            {@render sums('plusIncome', view.incomes)}
            {@render sums('minusTotal', view.totals)}
            {#if view.savings.some((v) => v !== 0)}
              {@render sums('minusSavings', view.savings)}
            {/if}
            <tr class="rest">
              <th scope="row" class="stick"><span class="label">{mt('table.closing')}</span></th>
              {#each view.closings as rest, i (view.columns[i]!.month)}
                <td class="num" class:neg={rest < 0}>
                  <span class="restvalue">
                    {#if rest < 0}<Icon name="warning" size={15} stroke={2.8} />{/if}
                    <TableAmount units={rest} {currency} {negativeWord} />
                  </span>
                </td>
              {/each}
            </tr>
          </tfoot>
        </table>
      </div>
    </div>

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
    <ul class="legend">
      <li>
        <svg width="22" height="6" aria-hidden="true">
          <line x1="0" y1="3" x2="22" y2="3" stroke="var(--violet)" stroke-width="3"></line>
        </svg>{mt('table.legend.actual')}
      </li>
      <li>
        <svg width="22" height="6" aria-hidden="true">
          <line
            x1="0"
            y1="3"
            x2="22"
            y2="3"
            stroke="currentColor"
            stroke-width="3"
            stroke-dasharray="1.5 3"
          ></line>
        </svg>{mt('table.legend.planned')}
      </li>
      <li><Icon name="lock" size={14} stroke={2.2} />{mt('table.legend.closed')}</li>
      {#if view.blocks.some((b) => b.id === 'savings')}
        <li>{mt('table.savingsNote')}</li>
        {#if view.savingsLowered}<li>{mt('table.savingsLowered')}</li>{/if}
      {/if}
    </ul>

    {#if view.unlisted.length > 0}
      <section class="unlisted" aria-labelledby="unlisted-title">
        <h2 id="unlisted-title">{mt('table.unlisted')}</h2>
        <p>{mt('table.unlistedHint')}</p>
        <ul>
          {#each view.unlisted as item (item.id)}
            <li>
              <button
                type="button"
                onclick={() => router.go(`/items/${encodeURIComponent(item.id)}`)}
              >
                {item.label}
                <Icon name="chevron" size={16} stroke={2.4} />
              </button>
            </li>
          {/each}
        </ul>
      </section>
    {/if}
    <OpeningSheet cell={editing} onclose={() => (editing = undefined)} />
  {/if}
</ScreenFrame>

<style>
  /* The block bands: the page colour in light, #2A2645 in the dark mockup (no token has that value in both themes). */
  .card {
    --band: var(--bg);
  }
  @media (prefers-color-scheme: dark) {
    .card {
      --band: #2a2645;
    }
    :global(:root[data-theme='light']) .card {
      --band: var(--bg);
    }
  }
  :global(:root[data-theme='dark']) .card {
    --band: #2a2645;
  }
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
    border: var(--border);
    border-radius: 0.875rem;
    background: var(--card);
    color: var(--ink);
    box-shadow: var(--shadow-3);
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
    background: var(--violet);
    color: var(--on-violet);
    font-size: 0.9375rem;
    padding: 0 0.875rem 0 0.625rem;
  }
  .card {
    margin: 0 -0.375rem;
    min-width: 0;
    background: var(--card);
    border: var(--border);
    border-radius: 1.375rem;
    box-shadow: var(--shadow-5);
    /* Not `hidden`: the bar of the months sticks to the top of the page, not to the card. */
    overflow: clip;
  }
  /* The months, repeated at the top of the screen once the header has scrolled away. It takes no room. */
  .months {
    position: sticky;
    /* Up to the very top: the page keeps its own padding (1.375rem) above what sticks. */
    top: -1.375rem;
    z-index: 3;
    height: 0;
    visibility: hidden;
  }
  .months.shown {
    visibility: visible;
  }
  .track {
    display: flex;
    box-sizing: border-box;
    width: max-content;
    height: 2.25rem;
    padding-left: 0.25rem;
    background: var(--card);
    border-bottom: 2px solid var(--border-color);
  }
  .track span {
    flex: none;
    box-sizing: border-box;
    padding-right: 0.625rem;
    line-height: 2.125rem;
    font-size: 0.9375rem;
    font-weight: 700;
    text-align: right;
    color: var(--text-secondary);
  }
  .track .now {
    color: var(--ink);
  }
  .scroller {
    position: relative;
    container-type: inline-size;
    overflow-x: auto;
  }
  table {
    border-collapse: separate;
    border-spacing: 0;
    table-layout: fixed;
  }
  col.firstcol {
    width: 0.25rem;
  }
  col.monthcol {
    width: 5.5rem;
  }
  .sr {
    position: absolute;
    width: 1px;
    height: 1px;
    overflow: hidden;
    clip-path: inset(50%);
    white-space: nowrap;
  }
  th,
  td {
    padding: 0;
    font-weight: inherit;
    text-align: left;
  }
  /*
   * The label of a row is written on a line of its own, over the top of the cells, and stays in place while the months
   * scroll under it: a long name is readable and the amounts get the whole width. The label lets taps through.
   */
  .stick {
    position: sticky;
    left: 0;
    z-index: 1;
    box-sizing: border-box;
    pointer-events: none;
  }
  .label {
    position: absolute;
    top: 0.5rem;
    left: 0.75rem;
    display: flex;
    align-items: baseline;
    gap: 0.5rem;
    width: calc(100cqi - 1.5rem);
    line-height: 1.25rem;
    white-space: nowrap;
  }
  .head {
    height: 3.625rem;
    border-bottom: 2px solid var(--border-color);
    vertical-align: bottom;
    padding-bottom: 0.5rem;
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
    border: var(--border);
    border-radius: 0.875rem;
    background: var(--card);
    color: var(--ink);
    box-shadow: var(--shadow-3);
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
    box-shadow: none;
    cursor: default;
  }
  .flip {
    display: inline-flex;
    transform: scaleX(-1);
  }
  /* The year labels sit in a row of no height at the top of the header, so the table keeps the mockup's layout. The
     label stays at the left edge of its months while the table scrolls. */
  .yearcorner,
  .year {
    height: 0;
    padding: 0;
    border: 0;
    line-height: 0;
  }
  .yearlabel {
    display: block;
    position: sticky;
    left: 0.25rem;
    z-index: 2;
    width: max-content;
    height: 0;
    padding-left: 0.5rem;
    transform: translateY(0.0625rem);
    font-size: 0.6875rem;
    line-height: 0.75rem;
    font-weight: 700;
    letter-spacing: 0.04em;
    color: var(--text-secondary);
  }
  .closedhead {
    background: var(--surface-2);
  }
  .month {
    padding-right: 0.625rem;
    text-align: right;
  }
  .mlabel {
    display: block;
    font-size: 1rem;
    font-weight: 700;
    margin-bottom: 3px;
  }
  .badge {
    display: flex;
    align-items: center;
    gap: 0.25rem;
    width: fit-content;
    margin-left: auto;
    font-size: 0.6875rem;
    font-weight: 700;
    border-radius: 999px;
    padding: 0 0.5rem;
    white-space: nowrap;
  }
  .badge.current {
    background: var(--ink);
    color: var(--bg);
    padding: 1px 0.5rem;
  }
  .badge.planned {
    border: 1.5px dashed var(--text-secondary);
    color: var(--text-secondary);
    font-weight: 600;
  }
  .badge.actual {
    border: 1.5px solid var(--border-color);
  }
  .badge.closed {
    border: 1.5px solid var(--border-color);
    background: var(--surface-2);
  }
  .block th,
  .block td {
    height: 2rem;
    background: var(--band);
  }
  .blocklabel {
    font-size: 0.8125rem;
    font-weight: 700;
    letter-spacing: 0.03em;
    text-transform: uppercase;
    color: var(--violet-text);
  }
  .blocklabel .label {
    top: 0.375rem;
  }
  .name {
    min-width: 0;
    overflow: hidden;
    text-overflow: ellipsis;
    font-size: 0.9375rem;
    font-weight: 600;
  }
  .sub {
    flex: none;
    font-size: 0.75rem;
    font-weight: 500;
    color: var(--text-secondary);
  }
  td.num {
    --label-space: 1.875rem;
    position: relative;
    vertical-align: top;
    box-sizing: border-box;
    height: 3.875rem;
    text-align: right;
  }
  .item th,
  .item td {
    border-bottom: 1px solid var(--separator);
  }
  .plain {
    padding: var(--label-space) 0.625rem 0 0;
    font-size: 1rem;
    line-height: 1.25rem;
    font-weight: 500;
  }
  .plain.actual,
  .plain.closed {
    font-weight: 700;
  }
  .bar {
    display: block;
    width: 26px;
    height: 0;
    margin: 2px 0 0 auto;
    border-top: 3px solid var(--violet);
  }
  .plain.planned .bar {
    border-top: 3px dotted var(--text-secondary);
  }
  tfoot td.num {
    padding: var(--label-space) 0.625rem 0 0;
    line-height: 1.25rem;
    font-size: 1rem;
    font-weight: 700;
  }
  tfoot .label {
    font-size: 0.9375rem;
    font-weight: 600;
  }
  /* A thick rule opens the calculation and another one its result; the lines between them are thin. */
  .opening th,
  .opening td,
  .rest th,
  .rest td {
    border-top: 2px solid var(--border-color);
  }
  .opening td.num {
    --label-space: 2.375rem;
    height: 5rem;
  }
  .total th,
  .total td {
    border-top: 1px solid var(--separator);
  }
  /* The box shows that the amount can be typed. */
  .edit {
    position: absolute;
    inset: 1.875rem 3px 4px;
    display: flex;
    flex-direction: column;
    align-items: flex-end;
    justify-content: center;
    padding: 0 calc(0.625rem - 5px) 0 0;
    background: var(--surface-2);
    color: var(--ink);
    border: 2px solid var(--border-color);
    border-radius: 0.625rem;
    font: inherit;
    font-variant-numeric: tabular-nums;
    line-height: 1.125rem;
    cursor: pointer;
  }
  .rest th,
  .rest td {
    background: var(--yellow);
    color: var(--on-accent);
  }
  .rest .label {
    font-weight: 700;
  }
  .rest td.num {
    height: 4.25rem;
    font-size: 1.0625rem;
  }
  .rest td.neg {
    background: var(--coral);
  }
  .restvalue {
    display: inline-flex;
    align-items: center;
    gap: 0.25rem;
    white-space: nowrap;
  }
  .legend {
    margin: 0;
    padding: 0.125rem 0 0.75rem;
    list-style: none;
    display: flex;
    flex-wrap: wrap;
    gap: 0.5rem 1rem;
    font-size: 0.75rem;
    font-weight: 600;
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
    border: var(--border);
    border-radius: 0.875rem;
    background: var(--card);
    color: var(--ink);
    font-family: inherit;
    font-size: 0.9375rem;
    font-weight: 600;
    text-align: left;
    cursor: pointer;
  }
  .legend li {
    display: inline-flex;
    align-items: center;
    gap: 0.375rem;
  }
</style>
