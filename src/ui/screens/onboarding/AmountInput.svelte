<script lang="ts">
  interface Props {
    label: string;
    /** The typed text ("-1184,50"). */
    value: string;
    symbol: string;
    size?: 'lg' | 'md';
    oninput?: (value: string) => void;
  }
  let { label, value = $bindable(), symbol, size = 'lg', oninput }: Props = $props();
  const id = $props.id();
  let input: HTMLInputElement | undefined = $state();
</script>

<!-- The whole box is the touch target: tapping anywhere in it focuses the input. -->
<!-- svelte-ignore a11y_click_events_have_key_events, a11y_no_static_element_interactions -->
<div class="box {size}" data-target onclick={() => input?.focus()}>
  <label for={id}>{label}</label>
  <div class="line">
    <input
      bind:this={input}
      {id}
      type="text"
      inputmode="decimal"
      autocomplete="off"
      bind:value
      oninput={() => oninput?.(value)}
    />
    <span class="symbol">{symbol}</span>
  </div>
</div>

<style>
  .box {
    background: var(--card);
    color: var(--ink);
    border: var(--border);
    border-radius: 1.375rem;
    box-shadow: var(--shadow-4);
    padding: 0.625rem 1.125rem;
    display: flex;
    flex-direction: column;
    cursor: text;
  }
  label {
    font-size: 0.8125rem;
    font-weight: 500;
    color: var(--text-secondary);
  }
  .line {
    display: flex;
    align-items: baseline;
    gap: 0.375rem;
  }
  input {
    width: 100%;
    min-width: 0;
    border: 0;
    outline: 0;
    background: transparent;
    color: inherit;
    font-family: inherit;
    font-weight: 700;
    padding: 0;
  }
  .lg input {
    font-size: 3rem;
    height: 3.625rem;
  }
  .md input {
    font-size: 2rem;
    height: 2.5rem;
  }
  .symbol {
    font-size: 1.5rem;
    font-weight: 700;
  }
  .md .symbol {
    font-size: 1.25rem;
  }
  .box:focus-within {
    outline: 3px solid var(--focus);
    outline-offset: 2px;
  }
</style>
