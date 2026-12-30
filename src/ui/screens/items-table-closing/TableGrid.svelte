<script lang="ts">
  import type { Currency } from '../../../engine';
  import { Icon } from '../../components';
  import { formatAmount } from '../../format';
  import { formatDay, formatMonthYear } from '../../format-date';
  import { t } from '../../i18n/index.svelte';
  import ItemCell from './ItemCell.svelte';
  import MonthBadge from './MonthBadge.svelte';
  import OpeningButton from './OpeningButton.svelte';
  import TableAmount from './TableAmount.svelte';
  import { columnLabel } from './names';
  import { mt } from './t';
  import { yearBands, type OpeningCell, type TableView } from './table-model';
  import { tableOrder } from './table-order.svelte';
  import {
    adjustmentLines,
    categoryName,
    cellLabel,
    rowLabel,
    showsStarts,
    subLine,
  } from './table-text';

  /** The monthly table of wide screens: the names stay in place on the left, the months scroll beside them. */
  interface Props {
    view: TableView;
    currency: Currency;
    /** Opens the form behind an amount. */
    onopen: (target: string) => void;
    onedit: (cell: OpeningCell) => void;
    /** Says what the line of the day-to-day spending is. */
    onexplain: () => void;
  }
  let { view, currency, onopen, onedit, onexplain }: Props = $props();

  const locale = 'fr-FR';
  const negativeWord = $derived(t('common.negativeWord'));
  const bands = $derived(yearBands(view.columns.map((c) => c.month)));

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
  // Another window of months starts from its first one.
  const first = $derived(view.columns[0]?.month);
  $effect(() => {
    void first;
    if (scroller) scroller.scrollLeft = 0;
  });

  /** The names; on a wide screen every column grows, this one included. */
  const NAME_COL_REM = 9.5;
  let nameWidth = $state(0);
  /**
   * Width of each month column in rem: the usual 5.5 rem, wider when an amount of the column is longer than what fits
   * (a large or negative amount would otherwise run into the neighbouring column).
   */
  const MIN_COL_REM = 5.5;
  const CHAR_REM = 0.63;
  const PADDING_REM = 1;
  /** Room for the check mark or the warning mark beside the amount. */
  const MARK_REM = 1;
  const colWidths = $derived(
    view.columns.map((col, i) => {
      const width = (units: number, marked = false) =>
        formatAmount(units, currency, locale).length * CHAR_REM +
        PADDING_REM +
        (marked ? MARK_REM : 0);
      const left = view.left[i] ?? 0;
      return Math.max(
        MIN_COL_REM,
        ...view.blocks.flatMap((b) =>
          b.rows.map((r) =>
            width(r.values[i] ?? 0, col.cellStatus === 'planned' && r.statuses[i] === 'actual'),
          ),
        ),
        ...[view.charges, view.incomes, view.savings, view.gaps, view.kept].map((values) =>
          width(values[i] ?? 0),
        ),
        width(view.openings[i]?.value ?? 0),
        width(left, left < 0),
      );
    }),
  );
  const tableWidth = $derived(NAME_COL_REM + colWidths.reduce((sum, w) => sum + w, 0));
</script>

{#snippet sums(key: 'plusIncome' | 'minusCharges' | 'minusSavings', values: number[])}
  <tr class="total">
    <th scope="row" class="stick">{mt(`table.${key}`)}</th>
    {#each values as value, i (view.columns[i]!.month)}
      <td class="num" class:now={view.columns[i]!.isToday}>
        <TableAmount units={value} {currency} {negativeWord} />
      </td>
    {/each}
  </tr>
{/snippet}

<div class="card">
  <div class="months" class:shown={headGone} aria-hidden="true">
    <div class="track" style:transform="translateX({-scrollX}px)">
      <i style:flex="{NAME_COL_REM} 0 {NAME_COL_REM}rem" style:transform="translateX({scrollX}px)"
      ></i>
      {#each view.columns as col, i (col.month)}
        <span class:now={col.isToday} style:flex="{colWidths[i]} 0 {colWidths[i]}rem">
          {columnLabel(col.month, locale)}
        </span>
      {/each}
    </div>
  </div>
  <div
    class="scroller"
    bind:this={scroller}
    style:scroll-padding-left="{nameWidth}px"
    onscroll={(e) => (scrollX = e.currentTarget.scrollLeft)}
  >
    <table style:width="{tableWidth}rem">
      <caption class="sr">{mt('table.caption')}</caption>
      <colgroup>
        <col style:width="{NAME_COL_REM}rem" />
        {#each view.columns as col, i (col.month)}<col style:width="{colWidths[i]}rem" />{/each}
      </colgroup>
      <thead>
        <tr class="years" aria-hidden="true">
          <td class="yearcorner"></td>
          {#each bands as band (band.year)}
            <td colspan={band.span} class="year" data-year={band.year}>
              <span class="yearlabel" style:left="{nameWidth}px">{band.year}</span>
            </td>
          {/each}
        </tr>
        <tr bind:this={head}>
          <th scope="col" class="stick head" bind:offsetWidth={nameWidth}>
            <span class="sr">{mt('table.colItem')}</span>
          </th>
          {#each view.columns as col (col.month)}
            <th
              scope="col"
              class="head month"
              class:now={col.isToday}
              class:closed={col.cellStatus === 'closed'}
              aria-current={col.isToday ? 'date' : undefined}
            >
              <span class="mlabel">
                <span aria-hidden="true">{columnLabel(col.month, locale)}</span><span class="sr">
                  {formatMonthYear(col.month, locale)}
                </span>
              </span>
              <MonthBadge column={col} />
            </th>
          {/each}
        </tr>
        {#if showsStarts(view)}
          <tr class="starts">
            <th scope="row" class="stick">{mt('table.start')}</th>
            {#each view.columns as col (col.month)}
              {@const date = formatDay(col.start.date, locale)}
              <td class:now={col.isToday} class:closed={col.cellStatus === 'closed'}>
                {#if col.start.estimated}
                  <span aria-hidden="true">{mt('table.start.aboutShort', { date })}</span>
                  <span class="sr">{mt('table.start.about', { date })}</span>
                {:else}
                  <span class="day">{date}</span>
                {/if}
              </td>
            {/each}
          </tr>
        {/if}
      </thead>
      {#each view.blocks as block (block.id)}
        <tbody>
          <tr class="block">
            <th scope="rowgroup" class="stick">{mt(`table.block.${block.id}`)}</th>
            <td colspan={view.columns.length}></td>
          </tr>
          {#each tableOrder.entriesOf(block) as entry (entry.key)}
            {#if entry.kind === 'category'}
              <tr class="category">
                <th scope="row" class="stick">
                  <button
                    type="button"
                    aria-expanded={entry.open}
                    onclick={() => tableOrder.toggle(entry.category)}
                  >
                    <span>
                      <span class="name">
                        {categoryName(entry.category)}<span class="chevron">
                          <Icon name="chevron" size={14} stroke={3} />
                        </span>
                      </span>
                      <span class="sub">{mt('table.category.count', { count: entry.count })}</span>
                    </span>
                  </button>
                </th>
                {#each entry.values as value, i (view.columns[i]!.month)}
                  <td
                    class="num"
                    class:now={view.columns[i]!.isToday}
                    class:closed={view.columns[i]!.cellStatus === 'closed'}
                  >
                    <TableAmount units={value} {currency} {negativeWord} />
                  </td>
                {/each}
              </tr>
            {:else}
              {@const row = entry.row}
              {@const sub = subLine(row, entry.category)}
              <tr class="item" class:child={entry.child}>
                <th scope="row" class="stick rowlabel">
                  <span class="name" title={rowLabel(row)}>{rowLabel(row)}</span>
                  {#if sub}<span class="sub">{sub}</span>{/if}
                </th>
                {#each view.columns as col, i (col.month)}
                  {@const value = row.values[i] ?? 0}
                  {@const status = row.statuses[i] ?? col.cellStatus}
                  <td class="num" class:now={col.isToday} class:closed={status === 'closed'}>
                    <ItemCell
                      typedAhead={col.cellStatus === 'planned' && status === 'actual'}
                      label={cellLabel(row, col.month, value, status, currency)}
                      onclick={() => onopen(row.target(col.month))}
                    >
                      {#if value === 0}
                        <span class="none">–</span>
                      {:else}
                        <TableAmount units={value} {currency} {negativeWord} />
                      {/if}
                    </ItemCell>
                  </td>
                {/each}
              </tr>
            {/if}
          {/each}
        </tbody>
      {/each}
      <tfoot>
        <tr class="opening">
          <th scope="row" class="stick">{mt('table.opening')}</th>
          {#each view.openings as opening, i (view.columns[i]!.month)}
            {@const col = view.columns[i]!}
            <td class="num" class:now={col.isToday} class:typed={opening.editable}>
              {#if opening.value === undefined}
                <span class="none" aria-hidden="true">–</span>
                <span class="sr">{mt('table.noAmount')}</span>
              {:else if opening.editable}
                <OpeningButton
                  cell={opening}
                  month={col.month}
                  {currency}
                  onclick={() => onedit(opening)}
                />
              {:else}
                <TableAmount units={opening.value} {currency} {negativeWord} />
              {/if}
            </td>
          {/each}
        </tr>
        {@render sums('plusIncome', view.incomes)}
        {@render sums('minusCharges', view.charges)}
        {#if view.savings.some((v) => v !== 0)}
          {@render sums('minusSavings', view.savings)}
        {/if}
        {#each adjustmentLines(view) as line (line.key)}
          <tr class="total adjustment">
            <th scope="row" class="stick">
              <span class="name">{mt(`table.${line.key}`)}</span>
              <span class="sub">{line.sub}</span>
              {#if line.explained}
                <button type="button" class="explain" onclick={onexplain}>
                  {mt('table.gap.explain')}
                </button>
              {/if}
            </th>
            {#each line.values as value, i (view.columns[i]!.month)}
              <td class="num" class:now={view.columns[i]!.isToday}>
                {#if value === 0}
                  <span class="none" aria-hidden="true">–</span>
                  <span class="sr">{mt('table.noAmount')}</span>
                {:else}
                  <TableAmount units={value} {currency} {negativeWord} />
                {/if}
              </td>
            {/each}
          </tr>
        {/each}
        <tr class="rest">
          <th scope="row" class="stick">{mt('table.left')}</th>
          {#each view.left as rest, i (view.columns[i]!.month)}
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

<style>
  .card {
    /* From one edge of the screen to the other: the page's own side padding is taken back. */
    margin: 0 -1.125rem;
    min-width: 0;
    background: var(--card);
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
    min-width: 100%;
    height: 2.25rem;
    background: var(--card);
    border-bottom: 1px solid var(--separator);
  }
  .track > * {
    flex-shrink: 0;
    box-sizing: border-box;
  }
  /* The corner above the names: it moves against the bar, so it stays in place and hides the months behind it. */
  .track i {
    z-index: 1;
    background: var(--card);
    border-right: 1px solid var(--separator);
  }
  .track span {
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
    overflow-x: auto;
  }
  table {
    border-collapse: separate;
    border-spacing: 0;
    table-layout: fixed;
    /* On a wide screen the columns share the room that is left (the bar of the months does the same). */
    min-width: 100%;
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
    box-sizing: border-box;
    padding: 0;
    font-weight: inherit;
    text-align: left;
  }
  .now {
    background: var(--now);
  }
  .closed {
    background: var(--surface-2);
  }
  /* The names stay in place while the months scroll under them. */
  .stick {
    position: sticky;
    left: 0;
    z-index: 1;
    padding: 0.5rem 0.5rem 0.5rem 1.125rem;
    background: var(--card);
    border-right: 1px solid var(--separator);
    font-size: 0.9375rem;
    line-height: 1.1875rem;
    font-weight: 600;
  }
  .head {
    height: 4.125rem;
    border-bottom: 1px solid var(--separator);
    vertical-align: bottom;
    padding-bottom: 0.5rem;
  }
  /* The year labels sit in a row of no height at the top of the header. The label stays at the left edge of its months
     while the table scrolls. */
  .yearcorner,
  .year {
    height: 0;
    padding: 0;
    line-height: 0;
  }
  .yearlabel {
    display: block;
    position: sticky;
    width: max-content;
    height: 0;
    padding-left: 0.75rem;
    transform: translateY(0.0625rem);
    font-size: 0.6875rem;
    line-height: 0.75rem;
    font-weight: 700;
    letter-spacing: 0.04em;
    color: var(--text-secondary);
  }
  /* The day each month starts on; the one being lived has a flag of its own. */
  .starts > * {
    height: 2.25rem;
    padding-right: 0.625rem;
    border-bottom: 1px solid var(--separator);
    font-size: 0.75rem;
    font-weight: 600;
    text-align: right;
    white-space: nowrap;
    color: var(--text-secondary);
  }
  .starts .stick {
    text-align: left;
  }
  .starts .now .day {
    margin-right: -0.375rem;
    padding: 0.1875rem 0.375rem;
    border-radius: 0.5rem;
    background: var(--yellow);
    color: var(--on-accent);
    font-weight: 700;
  }
  .month {
    padding-right: 0.625rem;
    text-align: right;
  }
  .mlabel {
    display: block;
    font-size: 1rem;
    font-weight: 700;
  }
  .block th,
  .block td {
    height: 2rem;
    padding-top: 0;
    padding-bottom: 0;
    background: var(--band);
  }
  .block th {
    border-right-color: transparent;
    font-size: 0.8125rem;
    font-weight: 700;
    letter-spacing: 0.03em;
    text-transform: uppercase;
    white-space: nowrap;
    color: var(--violet-text);
  }
  /* Two lines at most, then an ellipsis; the whole name is in the title and in the name of each amount. */
  .name {
    display: -webkit-box;
    -webkit-box-orient: vertical;
    -webkit-line-clamp: 2;
    line-clamp: 2;
    overflow: hidden;
    overflow-wrap: anywhere;
  }
  .sub {
    display: block;
    font-size: 0.75rem;
    line-height: 1rem;
    font-weight: 500;
    color: var(--text-secondary);
  }
  /* The total of a category; the rows under it are set back from it. */
  .category .stick {
    position: sticky;
    padding: 0;
    height: 3.25rem;
  }
  .category button {
    position: absolute;
    inset: 0;
    display: flex;
    align-items: center;
    gap: 0.25rem;
    padding: 0 0.5rem 0 1.125rem;
    border: 0;
    background: transparent;
    color: var(--ink);
    font: inherit;
    font-weight: 700;
    text-align: left;
    cursor: pointer;
  }
  .chevron {
    display: inline-flex;
    margin-left: 0.25rem;
    vertical-align: -0.125rem;
    color: var(--violet-text);
  }
  [aria-expanded='true'] .chevron {
    transform: rotate(90deg);
  }
  .child .stick {
    padding-left: 1.75rem;
  }
  .child .name {
    font-weight: 500;
  }
  .num {
    position: relative;
    height: 3.25rem;
    padding-right: 0.625rem;
    vertical-align: middle;
    text-align: right;
    font-size: 1rem;
    font-weight: 500;
    white-space: nowrap;
  }
  .num.now,
  .category .num,
  tfoot .num {
    font-weight: 700;
  }
  .none {
    color: var(--text-secondary);
    font-weight: 500;
  }
  .item > *,
  .category > *,
  .opening > *,
  .total > * {
    border-bottom: 1px solid var(--separator);
  }
  tbody tr:last-child > * {
    border-bottom: 0;
  }
  /* A thick rule opens the calculation; the lines inside it are thin. */
  .opening > * {
    border-top: 2px solid var(--separator);
  }
  .opening .typed {
    padding: 0.25rem 0.1875rem;
  }
  .opening .typed :global(button) {
    width: 100%;
  }
  .total .num {
    height: 2.75rem;
  }
  .explain {
    min-height: 2.75rem;
    margin-bottom: -0.5rem;
    padding: 0;
    border: 0;
    background: transparent;
    color: var(--violet-text);
    font-family: inherit;
    font-size: 0.8125rem;
    font-weight: 700;
    cursor: pointer;
  }
  .rest > * {
    background: var(--yellow);
    color: var(--on-accent);
  }
  .rest .stick {
    border-right-color: transparent;
    font-weight: 700;
  }
  .rest .num {
    height: 3.5rem;
    font-size: 1.0625rem;
  }
  .rest .neg {
    background: var(--coral);
  }
  .restvalue {
    display: inline-flex;
    align-items: center;
    gap: 0.25rem;
  }
</style>
