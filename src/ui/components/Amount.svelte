<script lang="ts">
  import { untrack } from 'svelte';
  import type { Currency } from '../../engine';
  import { amountForScreenReader, formatAmount } from '../format';
  import { motionAllowed } from '../feedback';
  interface Props {
    units: number;
    currency: Currency;
    /** Word read by screen readers for a negative amount ("moins"). */
    negativeWord: string;
    locale?: string;
    decimals?: boolean;
    signed?: boolean;
    /** Rolls up from zero when it first appears (a headline figure). */
    intro?: boolean;
  }
  let {
    units,
    currency,
    negativeWord,
    locale = 'fr-FR',
    decimals = false,
    signed = false,
    intro = false,
  }: Props = $props();

  // A changed amount rolls from the old value to the new one (the spoken form below always has the final value).
  let shown = $state(untrack(() => (intro ? 0 : units)));
  let frame = 0;
  $effect(() => {
    const to = units;
    const from = untrack(() => shown);
    cancelAnimationFrame(frame);
    if (from === to || !motionAllowed()) {
      shown = to;
      return;
    }
    const start = performance.now();
    const duration = Math.min(700, 280 + Math.abs(to - from) / 400);
    const step = (now: number) => {
      const k = Math.min(1, (now - start) / duration);
      const eased = 1 - Math.pow(1 - k, 3);
      shown = Math.round(from + (to - from) * eased);
      if (k < 1) frame = requestAnimationFrame(step);
    };
    frame = requestAnimationFrame(step);
    return () => cancelAnimationFrame(frame);
  });
</script>

<!-- The sign is a real character (never colour alone); the visible text is hidden from screen readers in favour of a spoken form. -->
<span class="amount" class:negative={units < 0}>
  <span aria-hidden="true">{formatAmount(shown, currency, locale, { decimals, signed })}</span>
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
