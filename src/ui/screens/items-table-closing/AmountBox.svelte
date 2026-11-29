<script lang="ts">
  import { groupDigits, stripGrouping } from '../../amount-entry';

  /**
   * An amount field of the item form: a white box, a small label, a 24 px bold amount and the currency symbol
   * (the mockups' form fields; the shared MoneyField "compact" variant is larger).
   */
  interface Props {
    label: string;
    value: string;
    currencySymbol: string;
  }
  let { label, value = $bindable(), currencySymbol }: Props = $props();
  const id = $props.id();
  let input: HTMLInputElement | undefined = $state();

  const shown = $derived(groupDigits(stripGrouping(value ?? '')));

  function typed(event: Event & { currentTarget: HTMLInputElement }) {
    const el = event.currentTarget;
    const caret = el.selectionStart ?? el.value.length;
    const significant = stripGrouping(el.value.slice(0, caret)).length;
    value = stripGrouping(el.value);
    const display = groupDigits(value);
    el.value = display;
    let seen = 0;
    let pos = 0;
    while (pos < display.length && seen < significant) {
      if (stripGrouping(display[pos] ?? '') !== '') seen += 1;
      pos += 1;
    }
    el.setSelectionRange(pos, pos);
  }
</script>

<!-- The whole box is the touch target: tapping anywhere in it focuses the input. -->
<!-- svelte-ignore a11y_click_events_have_key_events, a11y_no_static_element_interactions -->
<div class="box" data-target onclick={() => input?.focus()}>
  <label for={id}>{label}</label>
  <div class="line">
    <input
      bind:this={input}
      {id}
      type="text"
      inputmode="decimal"
      autocomplete="off"
      value={shown}
      oninput={typed}
    />
    <span class="symbol">{currencySymbol}</span>
  </div>
</div>

<style>
  .box {
    background: var(--card);
    border: var(--border);
    border-radius: 1rem;
    padding: 0.375rem 0.875rem;
    display: flex;
    flex-direction: column;
    color: var(--ink);
  }
  label {
    font-size: 0.75rem;
    font-weight: 500;
    color: var(--text-secondary);
  }
  .line {
    display: flex;
    align-items: baseline;
    gap: 0.25rem;
  }
  input {
    width: 100%;
    min-width: 0;
    border: 0;
    outline: 0;
    background: transparent;
    font-family: inherit;
    font-size: 1.5rem;
    font-weight: 700;
    color: inherit;
    padding: 0;
    height: 2rem;
  }
  .symbol {
    font-size: 1.125rem;
    font-weight: 700;
  }
  .box:focus-within {
    outline: 3px solid var(--focus);
    outline-offset: 2px;
  }
</style>
