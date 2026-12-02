<script lang="ts">
  import { untrack } from 'svelte';
  import type { Currency } from '../../../../engine';
  import { applyKey, entryToMinorUnits } from '../../../amount-entry';
  import { Button, Keypad, MoneyField, Sheet } from '../../../components';
  import { m } from '../msg';
  import { amountToText, currencySymbol } from './amount-text';

  interface Props {
    open: boolean;
    title: string;
    hint?: string;
    /** Current amount in minor units. */
    value: number;
    currency: Currency;
    /** Whether the minus key may produce a negative amount (the minimum balance can be below zero). */
    allowNegative?: boolean;
    onsave: (units: number) => void;
    /** When given, a secondary button removes the amount. */
    removeLabel?: string;
    onremove?: () => void;
    onclose: () => void;
  }
  let {
    open,
    title,
    hint,
    value,
    currency,
    allowNegative = false,
    onsave,
    removeLabel,
    onremove,
    onclose,
  }: Props = $props();

  let text = $state('');
  // The text is set when the sheet opens only: a change of the data while it is open must not erase the typing.
  let wasOpen = false;
  $effect(() => {
    const isOpen = open;
    if (isOpen && !wasOpen) text = untrack(() => amountToText(value, currency.exponent));
    wasOpen = isOpen;
  });
  const units = $derived(entryToMinorUnits(text, currency.exponent));
  const valid = $derived(units !== undefined && (allowNegative || units >= 0));
</script>

<Sheet {open} {title} closeLabel={m('common.close')} {onclose}>
  {#if hint}<p class="hint">{hint}</p>{/if}
  <MoneyField
    label={title}
    variant="compact"
    keypad
    currencySymbol={currencySymbol(currency)}
    bind:value={text}
  />
  <Keypad
    minusLabel={m('amount.minus')}
    backspaceLabel={m('amount.backspace')}
    decimalLabel={m('amount.decimal')}
    onpress={(key) => (text = applyKey(text, key, currency.exponent))}
  />
  <Button disabled={!valid} onclick={() => valid && onsave(units!)}>{m('common.save')}</Button>
  {#if onremove && removeLabel}
    <Button variant="secondary" onclick={onremove}>{removeLabel}</Button>
  {/if}
</Sheet>

<style>
  .hint {
    margin: 0;
    font-size: 0.875rem;
    font-weight: 500;
    color: var(--text-secondary);
  }
</style>
