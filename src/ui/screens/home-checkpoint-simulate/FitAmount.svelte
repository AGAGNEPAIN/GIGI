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
    /** Letter spacing in em (the mockups use -0.03 for the hero amount, -0.02 for tiles). */
    tracking?: number;
    /** Line height as a unitless number; the font's normal line height when absent. */
    leading?: number;
    /** The amount rolls up from zero when it first appears. */
    intro?: boolean;
  }
  let {
    units,
    currency,
    negativeWord,
    max,
    decimals = false,
    inline = false,
    tracking = -0.02,
    leading,
    intro = false,
  }: Props = $props();
  // The text shrinks to the width of its box, so a long amount never overflows, also with enlarged text.
  const length = $derived(formatAmount(units, currency, 'fr-FR', { decimals }).length);
</script>

<span
  class="fit"
  class:inline
  style:--n={length}
  style:--max={max}
  style:--ls="{tracking}em"
  style:--lh={leading}
>
  <span class="inner"><Amount {units} {currency} {negativeWord} {decimals} {intro} /></span>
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
    font-weight: 700;
    letter-spacing: var(--ls);
    line-height: var(--lh, normal);
  }
</style>
