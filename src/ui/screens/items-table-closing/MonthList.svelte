<script lang="ts">
  import { addMonths, type Currency, type Month } from '../../../engine';
  import { Icon } from '../../components';
  import { formatMonthYear } from '../../format-date';
  import { t } from '../../i18n/index.svelte';
  import MonthBadge from './MonthBadge.svelte';
  import OpeningButton from './OpeningButton.svelte';
  import TableAmount from './TableAmount.svelte';
  import { columnLabel } from './names';
  import { mt } from './t';
  import type { BlockId, OpeningCell, TableView } from './table-model';
  import { tableOrder } from './table-order.svelte';
  import {
    adjustmentLines,
    categoryName,
    cellLabel,
    rowLabel,
    showsStarts,
    spanText,
    subLine,
  } from './table-text';

  /** The monthly table of phones: one month at a time, each amount on the line of its name. */
  interface Props {
    /** The table of one single month. */
    view: TableView;
    currency: Currency;
    currentMonth: Month;
    /** The months that can be chosen. */
    bounds: { min: Month; max: Month };
    onmonth: (month: Month) => void;
    /** Opens the form behind an amount. */
    onopen: (target: string) => void;
    onedit: (cell: OpeningCell) => void;
    /** Says what the line of the day-to-day spending is. */
    onexplain: () => void;
  }
  let { view, currency, currentMonth, bounds, onmonth, onopen, onedit, onexplain }: Props =
    $props();

  const locale = 'fr-FR';
  const negativeWord = $derived(t('common.negativeWord'));
  const column = $derived(view.columns[0]!);
  const month = $derived(column.month);
  const opening = $derived(view.openings[0]!);
  const left = $derived(view.left[0] ?? 0);
  const adjustments = $derived(adjustmentLines(view).map((l) => ({ ...l, value: l.values[0]! })));
  const totals = $derived<Record<BlockId, number>>({
    fixed: view.charges[0] ?? 0,
    savings: view.savings[0] ?? 0,
    income: view.incomes[0] ?? 0,
  });
  const blocks = $derived(
    view.blocks
      .map((b) => ({ ...b, rows: b.rows.filter((r) => (r.values[0] ?? 0) !== 0) }))
      .filter((b) => b.rows.length > 0),
  );
  /** What has no amount this month stays one tap away, under the list. */
  const without = $derived([
    ...view.blocks.flatMap((b) =>
      b.rows
        .filter((r) => (r.values[0] ?? 0) === 0)
        .map((r) => ({ key: r.key, label: rowLabel(r), target: r.target(month) })),
    ),
    ...view.unlisted.map((i) => ({
      key: `unlisted|${i.id}`,
      label: i.label,
      target: `/items/${encodeURIComponent(i.id)}`,
    })),
  ]);
  const months = $derived.by(() => {
    const all: Month[] = [];
    for (let m = bounds.min; m <= bounds.max; m = addMonths(m, 1)) all.push(m);
    return all;
  });

  let strip = $state<HTMLElement>();
  let shown = false;
  // The chosen month is brought to the middle of the strip: at once when the screen opens, then smoothly.
  $effect(() => {
    const chip = strip?.querySelector<HTMLElement>(`[data-month="${month}"]`);
    if (!strip || !chip) return;
    const still = !shown || matchMedia('(prefers-reduced-motion: reduce)').matches;
    shown = true;
    strip.scrollTo({
      left: chip.offsetLeft - (strip.clientWidth - chip.offsetWidth) / 2,
      behavior: still ? 'instant' : 'smooth',
    });
  });
</script>

<div class="strip" role="group" aria-label={mt('table.nav.label')} bind:this={strip}>
  {#each months as m, i (m)}
    <button type="button" data-month={m} aria-pressed={m === month} onclick={() => onmonth(m)}>
      <span class="sr">{formatMonthYear(m, locale)}</span>
      <span aria-hidden="true">
        {columnLabel(m, locale)}
        {#if i === 0 || m.endsWith('-01')}<small>{m.slice(0, 4)}</small>{/if}
      </span>
    </button>
  {/each}
</div>

<div class="card" data-testid="month-list">
  <div class="heading">
    <h2>{formatMonthYear(month, locale)}</h2>
    <MonthBadge {column} />
    {#if !column.isToday}
      <button type="button" class="today" onclick={() => onmonth(currentMonth)}>
        {mt('table.nav.today')}
      </button>
    {/if}
  </div>
  {#if showsStarts(view)}
    <p class="span" data-testid="month-span">{spanText(column, view.startsWithPay)}</p>
  {/if}
  {#each blocks as block (block.id)}
    <section aria-labelledby="block-{block.id}">
      <div class="band">
        <h3 id="block-{block.id}">{mt(`table.block.${block.id}`)}</h3>
        <TableAmount units={totals[block.id]} {currency} {negativeWord} />
      </div>
      <ul>
        {#each tableOrder.entriesOf(block) as entry (entry.key)}
          {#if entry.kind === 'category'}
            <li>
              <button
                type="button"
                class="row category"
                aria-expanded={entry.open}
                onclick={() => tableOrder.toggle(entry.category)}
              >
                <span class="what">
                  <span class="name">
                    {categoryName(entry.category)}<span class="chevron">
                      <Icon name="chevron" size={14} stroke={3} />
                    </span>
                  </span>
                  <span class="sub">{mt('table.category.count', { count: entry.count })}</span>
                </span>
                <span class="value">
                  <TableAmount units={entry.values[0] ?? 0} {currency} {negativeWord} />
                </span>
              </button>
            </li>
          {:else}
            {@const row = entry.row}
            {@const value = row.values[0] ?? 0}
            {@const status = row.statuses[0] ?? column.cellStatus}
            {@const sub = subLine(row, entry.category)}
            <li>
              <button
                type="button"
                class="row"
                class:child={entry.child}
                onclick={() => onopen(row.target(month))}
              >
                <span class="sr">
                  {cellLabel(row, month, value, status, currency)}{entry.category === undefined
                    ? ''
                    : `, ${categoryName(entry.category)}`}
                </span>
                <span class="what" aria-hidden="true">
                  <span class="name">{rowLabel(row)}</span>
                  {#if sub}<span class="sub">{sub}</span>{/if}
                </span>
                <span class="value" aria-hidden="true">
                  {#if column.cellStatus === 'planned' && status === 'actual'}
                    <span class="check"><Icon name="check" size={15} stroke={3} /></span>
                  {/if}
                  <TableAmount units={value} {currency} {negativeWord} />
                </span>
              </button>
            </li>
          {/if}
        {/each}
      </ul>
    </section>
  {/each}
  {#if opening.value !== undefined}
    <div class="opening">
      <span class="name">{mt('table.opening')}</span>
      {#if opening.editable}
        <OpeningButton cell={opening} {month} {currency} onclick={() => onedit(opening)} />
      {:else}
        <span class="value"><TableAmount units={opening.value} {currency} {negativeWord} /></span>
      {/if}
    </div>
  {/if}
  {#each adjustments as line (line.key)}
    {#snippet content()}
      <span class="what">
        <span class="name">{mt(`table.${line.key}`)}</span>
        <span class="sub">
          {line.sub}
          {#if line.explained}· <b>{mt('table.gap.explain')}</b>{/if}
        </span>
      </span>
      <span class="value"><TableAmount units={line.value} {currency} {negativeWord} /></span>
    {/snippet}
    {#if line.explained}
      <button
        type="button"
        class="row adjustment"
        data-testid="month-{line.key}"
        onclick={onexplain}
      >
        {@render content()}
      </button>
    {:else}
      <div class="opening adjustment" data-testid="month-{line.key}">{@render content()}</div>
    {/if}
  {/each}
  <div class="rest" class:neg={left < 0} data-testid="month-left">
    <span>{mt('table.left')}</span>
    <span class="value">
      {#if left < 0}<Icon name="warning" size={18} stroke={2.8} />{/if}
      <TableAmount units={left} {currency} {negativeWord} />
    </span>
  </div>
</div>

{#if without.length > 0}
  <details>
    <summary>
      <span>
        {mt(without.length === 1 ? 'table.without.one' : 'table.without.many', {
          count: without.length,
        })}
      </span>
      <span class="chevron"><Icon name="chevron" size={16} stroke={2.4} /></span>
    </summary>
    <ul>
      {#each without as item (item.key)}
        <li>
          <button type="button" class="row" onclick={() => onopen(item.target)}>
            <span class="name">{item.label}</span>
            <Icon name="chevron" size={16} stroke={2.4} />
          </button>
        </li>
      {/each}
    </ul>
  </details>
{/if}

<style>
  .strip,
  .card {
    /* From one edge of the screen to the other: the page's own side padding is taken back. */
    margin: 0 -1.125rem;
  }
  .strip {
    position: relative;
    flex: none;
    display: flex;
    gap: 0.5rem;
    padding: 0.25rem 1.125rem;
    overflow-x: auto;
    scrollbar-width: none;
  }
  .strip button {
    position: relative;
    flex: none;
    min-width: 3.5rem;
    min-height: 2.75rem;
    display: inline-flex;
    align-items: center;
    justify-content: center;
    gap: 0.3125rem;
    padding: 0 0.875rem;
    border: var(--edge);
    border-radius: 1.375rem;
    background: var(--card);
    color: var(--ink);
    font-family: inherit;
    font-size: 0.9375rem;
    font-weight: 600;
    white-space: nowrap;
    cursor: pointer;
  }
  .strip button[aria-pressed='true'] {
    background: var(--yellow);
    color: var(--on-accent);
    border: 1.5px solid var(--on-accent);
    font-weight: 700;
  }
  .sr {
    position: absolute;
    width: 1px;
    height: 1px;
    overflow: hidden;
    clip-path: inset(50%);
    white-space: nowrap;
  }
  small {
    font-size: 0.75rem;
    font-weight: 600;
  }
  .card {
    background: var(--card);
  }
  .heading {
    display: flex;
    align-items: baseline;
    flex-wrap: wrap;
    gap: 0.25rem 0.625rem;
    padding: 0.875rem 1.125rem 0.75rem;
  }
  h2 {
    margin: 0;
    font-size: 1.25rem;
    line-height: 1.5rem;
    font-weight: 700;
  }
  .span {
    margin: -0.375rem 0 0;
    padding: 0 1.125rem 0.75rem;
    font-size: 0.8125rem;
    line-height: 1.125rem;
    font-weight: 600;
    color: var(--text-secondary);
  }
  .today {
    min-height: 2.75rem;
    margin: -0.625rem -0.5rem -0.625rem auto;
    padding: 0 0.5rem;
    border: 0;
    background: transparent;
    color: var(--violet-text);
    font-family: inherit;
    font-size: 0.875rem;
    font-weight: 700;
    cursor: pointer;
  }
  .band {
    display: flex;
    align-items: center;
    justify-content: space-between;
    gap: 0.75rem;
    min-height: 2.125rem;
    padding: 0 1.125rem;
    background: var(--band);
    color: var(--violet-text);
    font-size: 0.875rem;
    font-weight: 700;
  }
  h3 {
    margin: 0;
    font-size: 0.8125rem;
    letter-spacing: 0.03em;
    text-transform: uppercase;
  }
  ul {
    margin: 0;
    padding: 0;
    list-style: none;
  }
  li + li {
    border-top: 1px solid var(--separator);
  }
  .row,
  .opening,
  .rest {
    box-sizing: border-box;
    width: 100%;
    display: flex;
    align-items: center;
    justify-content: space-between;
    gap: 0.875rem;
    padding: 0.5rem 1.125rem;
  }
  .row {
    position: relative;
    min-height: 3.25rem;
    border: 0;
    background: transparent;
    color: var(--ink);
    font-family: inherit;
    text-align: left;
    cursor: pointer;
  }
  /* The total of a category; the rows under it are set back from it, and lighter. */
  .category .name {
    font-weight: 700;
  }
  .category .chevron {
    margin-left: 0.25rem;
    vertical-align: -0.125rem;
    color: var(--violet-text);
    transform: none;
  }
  .category[aria-expanded='true'] .chevron {
    transform: rotate(90deg);
  }
  .child {
    padding-left: 1.75rem;
  }
  .child .name,
  .child .value {
    font-weight: 500;
  }
  .what {
    min-width: 0;
    display: flex;
    flex-direction: column;
  }
  .name {
    min-width: 0;
    overflow-wrap: anywhere;
    font-size: 0.9375rem;
    line-height: 1.25rem;
    font-weight: 600;
  }
  .sub {
    font-size: 0.75rem;
    line-height: 1rem;
    font-weight: 500;
    color: var(--text-secondary);
  }
  .value {
    flex: none;
    display: inline-flex;
    align-items: center;
    gap: 0.25rem;
    font-size: 1rem;
    font-weight: 700;
    font-variant-numeric: tabular-nums;
  }
  .check {
    display: inline-flex;
    color: var(--violet-text);
  }
  .opening {
    min-height: 3.5rem;
    border-top: 2px solid var(--separator);
    font-weight: 700;
  }
  .adjustment {
    min-height: 3.5rem;
    border-top: 1px solid var(--separator);
  }
  .sub b {
    font-weight: 700;
    color: var(--violet-text);
  }
  .rest {
    min-height: 3.5rem;
    background: var(--yellow);
    color: var(--on-accent);
    font-size: 1.0625rem;
    font-weight: 700;
  }
  .rest .value {
    font-size: 1.25rem;
  }
  .rest.neg {
    background: var(--coral);
  }
  details {
    border-radius: 0.875rem;
    background: var(--card);
    margin-bottom: 0.75rem;
  }
  summary {
    min-height: 2.75rem;
    display: flex;
    align-items: center;
    justify-content: space-between;
    gap: 0.5rem;
    padding: 0 0.875rem;
    list-style: none;
    font-size: 0.875rem;
    font-weight: 600;
    cursor: pointer;
  }
  summary::-webkit-details-marker {
    display: none;
  }
  .chevron {
    display: inline-flex;
    transform: rotate(90deg);
  }
  details[open] .chevron {
    transform: rotate(-90deg);
  }
  details .row {
    min-height: 2.75rem;
    padding: 0.375rem 0.875rem;
  }
  details ul {
    border-top: 1px solid var(--separator);
  }
</style>
