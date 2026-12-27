<script lang="ts" module>
  export interface SumRow {
    label: string;
    /** A second line under the label. */
    sub?: string;
    units: number;
    /** Written with a "+". */
    signed?: boolean;
    strong?: boolean;
  }
</script>

<script lang="ts">
  import type { Currency } from '../../../engine';
  import Amount from '../../components/Amount.svelte';
  import { t } from '../../i18n/index.svelte';

  /** Labels on the left, amounts on the right, one line between each. */
  interface Props {
    rows: SumRow[];
    currency: Currency;
    /** Shows the cents. */
    decimals?: boolean;
  }
  let { rows, currency, decimals = false }: Props = $props();
</script>

<dl>
  {#each rows as row, i (i)}
    <div class:strong={row.strong}>
      <dt>
        {row.label}
        {#if row.sub}<span class="sub">{row.sub}</span>{/if}
      </dt>
      <dd>
        <Amount
          units={row.units}
          {currency}
          negativeWord={t('common.negativeWord')}
          signed={row.signed ?? false}
          {decimals}
        />
      </dd>
    </div>
  {/each}
</dl>

<style>
  dl {
    margin: 0;
    font-size: 0.9375rem;
  }
  dl > div {
    display: flex;
    justify-content: space-between;
    align-items: baseline;
    gap: 0.75rem;
    padding: 0.4375rem 0;
    border-top: 2px solid var(--separator);
  }
  dl > div:first-child {
    border-top: 0;
  }
  dt {
    min-width: 0;
    overflow-wrap: anywhere;
    font-weight: 500;
    color: var(--text-secondary);
  }
  .sub {
    display: block;
    font-size: 0.8125rem;
  }
  dd {
    margin: 0;
    flex: none;
    font-weight: 700;
  }
  .strong dt {
    font-weight: 700;
    color: var(--ink);
  }
</style>
