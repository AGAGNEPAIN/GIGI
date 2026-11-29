<script lang="ts">
  import type { Currency } from '../../../engine';
  import { amountForScreenReader, formatAmount } from '../../format';

  /**
   * An amount of the monthly table. Same as the shared Amount, except that thousands are grouped with a narrow
   * no-break space (U+202F), which is what the table mockup draws ("2 400 €"); the space before the currency stays
   * an ordinary no-break space.
   */
  interface Props {
    units: number;
    currency: Currency;
    /** Word read by screen readers for a negative amount ("moins"). */
    negativeWord: string;
    locale?: string;
  }
  let { units, currency, negativeWord, locale = 'fr-FR' }: Props = $props();
  const NNBSP = String.fromCharCode(0x202f);
  const text = $derived(
    formatAmount(units, currency, locale).replace(/(\d)\u00a0(?=\d)/g, `$1${NNBSP}`),
  );
</script>

<span class="amount" class:negative={units < 0}>
  <span aria-hidden="true">{text}</span>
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
