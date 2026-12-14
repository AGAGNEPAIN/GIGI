<script lang="ts">
  import type { BudgetData } from '../../../engine';
  import { getApp } from '../../app/app.svelte';
  import { router } from '../../app/router.svelte';
  import ScreenFrame from '../../app/ScreenFrame.svelte';
  import { Icon } from '../../components';
  import { formatAmount } from '../../format';
  import { formatDay, formatMonthYear } from '../../format-date';
  import { t } from '../../i18n/index.svelte';
  import { defaultClosingMonth } from './closing-model';
  import ItemCell from './ItemCell.svelte';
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
  const CHAR_REM = 0.62;
  const PADDING_REM = 0.75;
  const colWidths = $derived.by(() => {
    if (!view || !currency) return [];
    return view.columns.map((_, i) => {
      const amounts = [
        ...view.blocks.flatMap((b) => b.rows.map((r) => r.values[i] ?? 0)),
        view.totals[i] ?? 0,
        view.rests[i] ?? 0,
      ];
      const longest = Math.max(...amounts.map((v) => formatAmount(v, currency, locale).length));
      return Math.max(MIN_COL_REM, longest * CHAR_REM + PADDING_REM);
    });
  });
  const tableWidth = $derived(7.75 + colWidths.reduce((sum, w) => sum + w, 0));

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
      <div class="scroller" bind:this={scroller}>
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
            <tr>
              <th scope="col" class="stick head corner">{mt('table.colItem')}</th>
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
                  <span>{mt(`table.block.${block.id}`)}</span>
                </th>
                <td colspan={colCount}></td>
              </tr>
              {#each block.rows as row (row.key)}
                {@const sub = subText(row.sub)}
                <tr>
                  <th scope="row" class="stick rowlabel">
                    <span class="name" title={rowLabel(row)}>{rowLabel(row)}</span>
                    {#if sub}<span class="sub">{sub}</span>{/if}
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
            <tr class="total">
              <th scope="row" class="stick">{mt('table.total')}</th>
              {#each view.totals as total, i (view.columns[i]!.month)}
                <td class="num"><TableAmount units={total} {currency} {negativeWord} /></td>
              {/each}
            </tr>
            <tr class="rest">
              <th scope="row" class="stick">{mt('table.rest')}</th>
              {#each view.rests as rest, i (view.columns[i]!.month)}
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
    overflow: hidden;
  }
  .scroller {
    position: relative;
    overflow-x: auto;
  }
  table {
    border-collapse: separate;
    border-spacing: 0;
    table-layout: fixed;
  }
  col.firstcol {
    width: 7.75rem;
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
  /* The first column: 122 px of content and a 2 px rule, as in the mockup. */
  .stick {
    position: sticky;
    left: 0;
    z-index: 1;
    background: var(--card);
    border-right: 2px solid var(--border-color);
    box-sizing: border-box;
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
  .yearcorner {
    background: var(--card);
  }
  .yearlabel {
    display: block;
    position: sticky;
    left: 8.25rem;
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
  .corner {
    padding-bottom: 0.625rem;
    padding-left: 0.75rem;
    font-size: 0.75rem;
    font-weight: 600;
    color: var(--text-secondary);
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
  /* The block title sits on the bottom edge of its 32 px band; a long one makes the band taller, never overlaps a row. */
  .blocklabel {
    vertical-align: bottom;
    padding: 0 0.375rem 4px 0.75rem;
    background: var(--band);
    font-size: 0.75rem;
    font-weight: 700;
    letter-spacing: 0.03em;
    text-transform: uppercase;
    color: var(--violet-text);
  }
  .blocklabel span {
    display: block;
    line-height: 0.9375rem;
  }
  .rowlabel {
    box-sizing: border-box;
    height: 2.5rem;
    padding: 0 0.375rem 0 0.75rem;
    border-bottom: 1px solid var(--separator);
  }
  .name {
    margin-right: -0.375rem;
    font-size: 0.875rem;
    line-height: 1.0625rem;
    font-weight: 600;
    overflow-wrap: anywhere;
    /* A long label shows on two lines at most, so that rows stay of a similar height; the full text is the tooltip. */
    display: -webkit-box;
    -webkit-line-clamp: 2;
    line-clamp: 2;
    -webkit-box-orient: vertical;
    overflow: hidden;
  }
  .sub {
    display: block;
    font-size: 0.6875rem;
    line-height: 0.875rem;
    font-weight: 500;
    color: var(--text-secondary);
  }
  td.num {
    position: relative;
    vertical-align: top;
    box-sizing: border-box;
    height: 2.5rem;
    text-align: right;
    border-bottom: 1px solid var(--separator);
  }
  .plain {
    padding: 7px 10px 0 0;
    font-size: 0.9375rem;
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
    margin: 3px 0 0 auto;
    border-top: 3px solid var(--violet);
  }
  .plain.planned .bar {
    border-top: 3px dotted var(--text-secondary);
  }
  tfoot th,
  tfoot td,
  tfoot td.num {
    vertical-align: middle;
    border-top: 2px solid var(--border-color);
    font-weight: 700;
  }
  .total th {
    padding: 0 0.375rem 0 0.75rem;
    height: 2.75rem;
    font-size: 0.875rem;
  }
  .total td {
    padding-right: 0.625rem;
    font-size: 0.9375rem;
  }
  .rest th,
  .rest td {
    background: var(--yellow);
    color: var(--on-accent);
  }
  .rest th {
    padding: 0 0.375rem 0 0.75rem;
    height: 3.25rem;
    font-size: 0.875rem;
  }
  .rest td {
    padding-right: 0.625rem;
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
