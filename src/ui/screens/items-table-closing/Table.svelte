<script lang="ts">
  import type { BudgetData } from '../../../engine';
  import { getApp } from '../../app/app.svelte';
  import { router } from '../../app/router.svelte';
  import ScreenFrame from '../../app/ScreenFrame.svelte';
  import { Amount, Icon } from '../../components';
  import { formatAmount } from '../../format';
  import { formatDay, formatMonthYear } from '../../format-date';
  import { t } from '../../i18n/index.svelte';
  import { defaultClosingMonth } from './closing-model';
  import ItemCell from './ItemCell.svelte';
  import Main from './Main.svelte';
  import { columnLabel } from './names';
  import { buildTableView, type RowSub, type TableRow } from './table-model';
  import { mt } from './t';

  const app = getApp();
  const view = $derived(
    app.data ? buildTableView($state.snapshot(app.data) as BudgetData, app.today) : undefined,
  );
  const currency = $derived(app.data?.budget.currency);
  const negativeWord = $derived(t('common.negativeWord'));
  const locale = 'fr-FR';
  const colCount = $derived(view?.columns.length ?? 0);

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
  <Main>
    <div class="top">
      <h1>{mt('table.title')}</h1>
      <button
        type="button"
        class="action"
        onclick={() => router.go(`/closing/${defaultClosingMonth(app.today)}`)}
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
        <div class="scroller">
          <table>
            <caption class="sr">{mt('table.caption')}</caption>
            <thead>
              <tr>
                <th scope="col" class="stick head corner">{mt('table.colItem')}</th>
                {#each view.columns as col (col.month)}
                  <th
                    scope="col"
                    class="head month"
                    aria-current={col.isToday ? 'date' : undefined}
                  >
                    <span class="mlabel">
                      {columnLabel(col.month, locale)}<span class="sr">
                        {col.month.slice(0, 4)}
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
                  <th scope="rowgroup" class="stick blocklabel">{mt(`table.block.${block.id}`)}</th>
                  <td colspan={colCount}></td>
                </tr>
                {#each block.rows as row (row.key)}
                  {@const sub = subText(row.sub)}
                  <tr>
                    <th scope="row" class="stick rowlabel">
                      <span class="name">{rowLabel(row)}</span>
                      {#if sub}<span class="sub">{sub}</span>{/if}
                    </th>
                    {#each view.columns as col, i (col.month)}
                      {@const value = row.values[i] ?? 0}
                      <td class="num">
                        {#if row.special === 'untracked'}
                          <span class="plain {col.cellStatus}">
                            <Amount units={value} {currency} {negativeWord} />
                          </span>
                        {:else}
                          <ItemCell
                            status={col.cellStatus}
                            label={cellLabel(row, col.month, value, col.cellStatus)}
                            onclick={() => router.go(row.target!(col.month))}
                          >
                            {#if value === 0}
                              <span aria-hidden="true">–</span><span class="sr">
                                {mt('table.noAmount')}
                              </span>
                            {:else}
                              <Amount units={value} {currency} {negativeWord} />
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
                  <td class="num"><Amount units={total} {currency} {negativeWord} /></td>
                {/each}
              </tr>
              <tr class="rest">
                <th scope="row" class="stick">{mt('table.rest')}</th>
                {#each view.rests as rest, i (view.columns[i]!.month)}
                  <td class="num" class:neg={rest < 0}>
                    <span class="restvalue">
                      {#if rest < 0}<Icon name="warning" size={15} stroke={2.8} />{/if}
                      <Amount units={rest} {currency} {negativeWord} />
                    </span>
                  </td>
                {/each}
              </tr>
            </tfoot>
          </table>
        </div>
      </div>

      <ul class="legend">
        <li>
          <svg width="22" height="6" aria-hidden="true">
            <line x1="0" y1="3" x2="22" y2="3" stroke="currentColor" stroke-width="3"></line>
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
              stroke-dasharray="4 3"
            ></line>
          </svg>{mt('table.legend.planned')}
        </li>
        <li><Icon name="lock" size={14} />{mt('table.legend.closed')}</li>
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
  </Main>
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
    padding: 0;
    font-weight: inherit;
    text-align: left;
  }
  .stick {
    position: sticky;
    left: 0;
    z-index: 1;
    background: var(--card);
    width: 7.625rem;
    min-width: 7.625rem;
    max-width: 7.625rem;
    border-right: 2px solid var(--border-color);
    box-sizing: border-box;
  }
  .head {
    height: 3.625rem;
    border-bottom: 2px solid var(--border-color);
    vertical-align: bottom;
    padding-bottom: 0.5rem;
  }
  .corner {
    padding-left: 0.75rem;
    font-size: 0.75rem;
    font-weight: 600;
    color: var(--text-secondary);
  }
  .month {
    min-width: 5.5rem;
    padding-right: 0.625rem;
    text-align: right;
  }
  .mlabel {
    display: block;
    font-size: 1rem;
    font-weight: 700;
    margin-bottom: 0.1875rem;
  }
  .badge {
    display: inline-flex;
    align-items: center;
    gap: 0.25rem;
    font-size: 0.6875rem;
    font-weight: 700;
    border-radius: 999px;
    padding: 0 0.5rem;
    white-space: nowrap;
  }
  .badge.current {
    background: var(--ink);
    color: var(--bg);
    padding: 0.0625rem 0.5rem;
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
    background: var(--bg);
  }
  .blocklabel {
    background: var(--bg);
    padding: 0.25rem 0.375rem 0.25rem 0.75rem;
    font-size: 0.75rem;
    font-weight: 700;
    letter-spacing: 0.03em;
    text-transform: uppercase;
    color: var(--violet-text);
    vertical-align: bottom;
  }
  .rowlabel {
    padding: 0.125rem 0.375rem 0.125rem 0.75rem;
    border-bottom: 1px solid var(--separator);
    height: 2.75rem;
  }
  .name {
    display: block;
    font-size: 0.875rem;
    line-height: 1.0625rem;
    font-weight: 600;
    overflow-wrap: anywhere;
  }
  .sub {
    display: block;
    font-size: 0.6875rem;
    line-height: 0.875rem;
    font-weight: 500;
    color: var(--text-secondary);
  }
  td.num {
    text-align: right;
    border-bottom: 1px solid var(--separator);
    padding-right: 0.25rem;
  }
  .plain {
    display: inline-block;
    padding: 0 0.625rem;
    font-size: 0.875rem;
    font-weight: 500;
    border-bottom: 2px dashed var(--border-color);
    color: var(--text-secondary);
  }
  .plain.actual,
  .plain.closed {
    border-bottom-style: solid;
    color: inherit;
  }
  tfoot th,
  tfoot td {
    border-top: 2px solid var(--border-color);
    font-weight: 700;
  }
  .total th {
    padding: 0 0.375rem 0 0.75rem;
    height: 2.75rem;
    font-size: 0.875rem;
  }
  .total td {
    padding-right: 0.875rem;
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
    padding-right: 0.875rem;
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
