<script lang="ts">
  import type { Currency } from '../../../engine';
  import { Button, Sheet } from '../../components';
  import { t } from '../../i18n/index.svelte';
  import { dayAndMonthLong } from './names';
  import { mt } from './t';
  import TableAmount from './TableAmount.svelte';
  import type { TableView } from './table-model';

  /** What the line of the day-to-day spending is, and how it is worked out from the last entered balance. */
  interface Props {
    open: boolean;
    view: TableView;
    currency: Currency;
    onclose: () => void;
    /** Goes to the screen where the balance is entered. */
    onbalance: () => void;
  }
  let { open, view, currency, onclose, onbalance }: Props = $props();
  const negativeWord = $derived(t('common.negativeWord'));
  const gap = $derived(view.gaps.find((x) => x !== 0) ?? 0);
  const kind = $derived(gap > 0 ? 'extra' : 'spent');
  const balance = $derived(view.balance);
</script>

<Sheet {open} title={mt(`gap.${kind}.title`)} closeLabel={mt('form.closeSheet')} {onclose}>
  <div class="stack">
    <p>{mt(`gap.${kind}.what`)}</p>
    {#if balance}
      {@const date = dayAndMonthLong(balance.date, 'fr-FR')}
      <dl>
        <div>
          <dt>{mt('gap.expected', { date })}</dt>
          <dd><TableAmount units={balance.amount - gap} {currency} {negativeWord} /></dd>
        </div>
        <div>
          <dt>{mt('gap.balance', { date })}</dt>
          <dd><TableAmount units={balance.amount} {currency} {negativeWord} /></dd>
        </div>
        <div class="result">
          <dt>{mt(`gap.${kind}.result`)}</dt>
          <dd><TableAmount units={Math.abs(gap)} {currency} {negativeWord} /></dd>
        </div>
      </dl>
    {/if}
    <p>{mt(`gap.${kind}.todo`)}</p>
    <Button onclick={onbalance}>{mt('gap.update')}</Button>
  </div>
</Sheet>

<style>
  .stack {
    display: flex;
    flex-direction: column;
    gap: 0.875rem;
  }
  p {
    margin: 0;
    font-size: 0.9375rem;
    font-weight: 500;
    line-height: 1.45;
  }
  dl {
    margin: 0;
  }
  dl > div {
    display: flex;
    align-items: center;
    justify-content: space-between;
    gap: 0.875rem;
    padding: 0.625rem 0;
    border-bottom: 1px solid var(--separator);
    font-size: 0.9375rem;
    font-weight: 600;
  }
  dl > .result {
    border-bottom: 0;
    font-weight: 700;
  }
  dt {
    min-width: 0;
  }
  dd {
    flex: none;
    margin: 0;
    font-weight: 700;
    font-variant-numeric: tabular-nums;
  }
</style>
