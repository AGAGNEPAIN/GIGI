<script lang="ts">
  import type { Currency, Month } from '../../../engine';
  import { t } from '../../i18n/index.svelte';
  import TableAmount from './TableAmount.svelte';
  import { mt } from './t';
  import type { OpeningCell } from './table-model';
  import { openingLabel } from './table-text';

  /** The balance a month starts with, in a box that shows it can be typed. */
  interface Props {
    cell: OpeningCell;
    month: Month;
    currency: Currency;
    onclick: () => void;
  }
  let { cell, month, currency, onclick }: Props = $props();
</script>

<button type="button" aria-label={openingLabel(cell, month, currency)} {onclick}>
  <TableAmount units={cell.value ?? 0} {currency} negativeWord={t('common.negativeWord')} />
  <span class="state">{mt(`table.opening.${cell.state}`)}</span>
</button>

<style>
  button {
    display: inline-flex;
    flex-direction: column;
    align-items: flex-end;
    justify-content: center;
    box-sizing: border-box;
    min-height: 2.75rem;
    padding: 0 0.5rem;
    background: var(--surface-2);
    color: var(--ink);
    border: var(--border);
    border-radius: 0.625rem;
    font: inherit;
    font-variant-numeric: tabular-nums;
    line-height: 1.125rem;
    cursor: pointer;
  }
  .state {
    font-size: 0.75rem;
    font-weight: 500;
    color: var(--text-secondary);
  }
</style>
