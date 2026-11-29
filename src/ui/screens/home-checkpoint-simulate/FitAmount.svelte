<script lang="ts">
  import type { Currency } from '../../../engine';
  import { Amount } from '../../components';
  import { formatAmount } from '../../format';
  interface Props {
    units: number;
    currency: Currency;
    negativeWord: string;
    /** Largest size, as a CSS length: "4.25rem". */
    max: string;
    decimals?: boolean;
    /** Takes the width of the text at full size (to sit next to a unit such as "par jour") instead of the full line. */
    inline?: boolean;
  }
  let { units, currency, negativeWord, max, decimals = false, inline = false }: Props = $props();
  // The text shrinks to the width of its box, so a long amount never overflows, also with enlarged text.
  const length = $derived(formatAmount(units, currency, 'fr-FR', { decimals }).length);
</script>

<span class="fit" class:inline style:--n={length} style:--max={max}>
  <span class="inner"><Amount {units} {currency} {negativeWord} {decimals} /></span>
</span>

<style>
  .fit {
    display: block;
    container-type: inline-size;
  }
  .fit.inline {
    width: calc(var(--n) * 0.62 * var(--max));
    max-width: 100%;
    flex: 0 1 auto;
  }
  .inner {
    display: block;
    font-size: min(var(--max), calc(100cqw / (var(--n) * 0.64)));
    white-space: nowrap;
  }
</style>
