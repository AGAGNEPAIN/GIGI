<script lang="ts">
  import type { Currency, Day, ExpectedPay } from '../../../engine';
  import { Icon } from '../../components';
  import Amount from '../../components/Amount.svelte';
  import { formatDay } from '../../format-date';
  import { t } from '../../i18n/index.svelte';
  import { incomeWordKey } from './income';
  import type { Upcoming } from './living-model';
  import { operationLabel } from './OperationRows.svelte';

  /** The next operations, one per line (day, label, amount), then the count and total of those that follow. */
  interface Props {
    upcoming: Upcoming;
    today: Day;
    currency: Currency;
    /** Says that the pay at the end of the list has arrived. */
    onpay?: (pay: ExpectedPay) => void;
  }
  let { upcoming, today, currency, onpay }: Props = $props();
  /** Whole amounts drop their cents, the others keep them. */
  const cents = (units: number) => units % 10 ** currency.exponent !== 0;
</script>

{#snippet money(units: number)}
  <Amount
    {units}
    {currency}
    negativeWord={t('common.negativeWord')}
    signed
    decimals={cents(units)}
  />
{/snippet}

<ul>
  {#each upcoming.next as o, i (i)}
    <li>
      <span class="day">
        {o.waits
          ? t('hcs.home.upcoming.waits')
          : o.date === today
            ? t('hcs.home.upcoming.today')
            : formatDay(o.date)}
      </span>
      <span class="label">{operationLabel(o)}</span>
      <span class="amount">{@render money(o.amount)}</span>
    </li>
  {/each}
  {#if upcoming.others.count > 0}
    <li class="others">
      <span class="label">
        {t('hcs.home.upcoming.others', { count: upcoming.others.count })}
      </span>
      <span class="amount">{@render money(upcoming.others.total)}</span>
    </li>
  {/if}
  {#if upcoming.pay}
    {@const pay = upcoming.pay}
    {@const day = t('hcs.home.upcoming.withPay', { income: t(incomeWordKey(pay.type)) })}
    <li class="pay">
      <button type="button" onclick={() => onpay?.(pay)}>
        <span class="day">{day}</span>
        <span class="label">{pay.label}</span>
        <span class="amount">{@render money(pay.amount)}</span>
        <Icon name="chevron" size={14} stroke={2.6} />
      </button>
    </li>
    {#if pay.paidWith.length > 0}
      <li>
        <span class="day">{day}</span>
        <span class="label">
          {pay.paidWith.length === 1
            ? pay.paidWith[0]!.label
            : t('hcs.home.upcoming.payments', { count: pay.paidWith.length })}
        </span>
        <span class="amount">
          {@render money(0 - pay.paidWith.reduce((sum, p) => sum + p.amount, 0))}
        </span>
      </li>
    {/if}
  {/if}
</ul>

<style>
  ul {
    list-style: none;
    margin: 0;
    padding: 0;
    font-size: 0.9375rem;
  }
  li {
    display: flex;
    align-items: baseline;
    gap: 0.75rem;
    padding: 0.4375rem 0;
    border-top: 2px solid var(--separator);
  }
  li:first-child {
    border-top: 0;
  }
  .day {
    flex: none;
    min-width: 4.75rem;
    font-size: 0.8125rem;
    font-weight: 500;
    color: var(--text-secondary);
  }
  .label {
    flex: 1;
    min-width: 0;
    overflow-wrap: anywhere;
    font-weight: 500;
  }
  .amount {
    flex: none;
    font-weight: 700;
  }
  .pay {
    padding: 0;
  }
  .pay button {
    width: 100%;
    min-height: var(--min-target);
    display: flex;
    align-items: center;
    gap: 0.75rem;
    padding: 0;
    border: 0;
    background: transparent;
    color: var(--ink);
    font: inherit;
    text-align: left;
    cursor: pointer;
  }
  .pay :global(svg) {
    flex: none;
    margin-left: -0.375rem;
  }
  .others {
    color: var(--text-secondary);
  }
</style>
