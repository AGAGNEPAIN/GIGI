<script lang="ts">
  import type { Currency } from '../../engine';
  import { amountForScreenReader, formatAmount } from '../format';
  interface Props {
    units: number;
    currency: Currency;
    /** Word read by screen readers for a negative amount ("moins"). */
    negativeWord: string;
    locale?: string;
    decimals?: boolean;
    signed?: boolean;
  }
  let {
    units,
    currency,
    negativeWord,
    locale = 'fr-FR',
    decimals = false,
    signed = false,
  }: Props = $props();
</script>

<!-- The sign is a real character (never colour alone); the visible text is hidden from screen readers in favour of a spoken form. -->
<span class="amount" class:negative={units < 0}>
  <span aria-hidden="true">{formatAmount(units, currency, locale, { decimals, signed })}</span>
  <span class="sr">{amountForScreenReader(units, currency, negativeWord, locale)}</span>
</span>

<style>
  .amount {
    white-space: nowrap;
  }
  .sr {
    position: absolute;
    width: 1px;
    height: 1px;
    overflow: hidden;
    clip-path: inset(50%);
    white-space: nowrap;
  }
</style>
