<script lang="ts">
  import { groupDigits, stripGrouping } from '../../../amount-entry';
  interface Props {
    label: string;
    value: string;
    /** Currency symbol after the amount: the field then reads and shows the digits grouped by thousands. */
    suffix?: string;
    onchange?: (value: string) => void;
  }
  let { label, value = $bindable(), suffix, onchange }: Props = $props();
  const id = $props.id();
  let input: HTMLInputElement | undefined = $state();
  // An amount is kept as raw text ("2400") and shown grouped ("2 400") like the mockups.
  const shown = $derived(suffix === undefined ? value : groupDigits(stripGrouping(value ?? '')));
  function typed(event: Event & { currentTarget: HTMLInputElement }) {
    const el = event.currentTarget;
    if (suffix === undefined) {
      value = el.value;
      return;
    }
    const caret = el.selectionStart ?? el.value.length;
    const significant = stripGrouping(el.value.slice(0, caret)).length;
    value = stripGrouping(el.value);
    const display = groupDigits(value);
    el.value = display;
    // Keep the caret after the same characters (the grouping spaces moved).
    let seen = 0;
    let pos = 0;
    while (pos < display.length && seen < significant) {
      if (stripGrouping(display[pos] ?? '') !== '') seen += 1;
      pos += 1;
    }
    el.setSelectionRange(pos, pos);
  }
</script>

<!-- The text field of the form screens. The whole box is the touch target: tapping it focuses the input. -->
<!-- svelte-ignore a11y_click_events_have_key_events, a11y_no_static_element_interactions -->
<div class="field" data-target onclick={() => input?.focus()}>
  <label for={id}>{label}</label>
  <div class="line">
    <input
      {id}
      bind:this={input}
      type="text"
      inputmode={suffix === undefined ? 'text' : 'decimal'}
      autocomplete="off"
      value={shown}
      oninput={typed}
      onchange={() => onchange?.(value)}
    />
    {#if suffix}<span class="suffix">{suffix}</span>{/if}
  </div>
</div>

<style>
  .field {
    background: var(--card);
    border: var(--border);
    border-radius: 1.125rem;
    padding: 0.375rem 0.875rem;
    display: flex;
    flex-direction: column;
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
    height: 2.25rem;
    border: 0;
    outline: 0;
    background: transparent;
    font-family: inherit;
    font-size: 1.375rem;
    font-weight: 700;
    color: var(--ink);
    padding: 0;
  }
  .suffix {
    font-size: 1.125rem;
    font-weight: 700;
  }
  .field:focus-within {
    outline: 3px solid var(--focus);
    outline-offset: 2px;
  }
</style>
