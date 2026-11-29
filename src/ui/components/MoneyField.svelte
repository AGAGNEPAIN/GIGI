<script lang="ts">
  interface Props {
    label: string;
    value: string;
    currencySymbol: string;
    /** Large yellow card (checkpoint screen) or compact white field (forms). */
    variant?: 'hero' | 'compact';
    /** True when an on-screen keypad drives the field: the system keyboard must not open on top of it. */
    keypad?: boolean;
    onchange?: (value: string) => void;
  }
  let {
    label,
    value = $bindable(),
    currencySymbol,
    variant = 'hero',
    keypad = false,
    onchange,
  }: Props = $props();
  const id = $props.id();
  let input: HTMLInputElement | undefined = $state();
</script>

<!-- The whole box is the touch target: tapping anywhere in it focuses the input. -->
<!-- svelte-ignore a11y_click_events_have_key_events, a11y_no_static_element_interactions -->
<div class="money {variant}" data-target onclick={() => input?.focus()}>
  <label for={id}>{label}</label>
  <div class="line">
    <input
      {id}
      type="text"
      inputmode={keypad ? 'none' : 'decimal'}
      autocomplete="off"
      bind:value
      onchange={() => onchange?.(value)}
    />
    <span class="symbol">{currencySymbol}</span>
  </div>
</div>

<style>
  .money {
    border: var(--border);
    display: flex;
    flex-direction: column;
    gap: 2px;
    color: var(--on-accent);
  }
  .hero {
    background: var(--yellow);
    border-radius: 26px;
    box-shadow: var(--shadow-5);
    padding: 0.875rem 1.25rem 1rem;
  }
  .compact {
    background: var(--card);
    color: var(--ink);
    border-radius: 18px;
    padding: 0.375rem 0.875rem;
  }
  label {
    font-size: 0.8125rem;
    font-weight: 600;
  }
  .compact label {
    font-size: 0.75rem;
    font-weight: 500;
    color: var(--text-secondary);
  }
  .line {
    display: flex;
    align-items: baseline;
    gap: 0.5rem;
  }
  input {
    flex: 1;
    min-width: 0;
    border: 0;
    outline: 0;
    background: transparent;
    font-family: inherit;
    font-weight: 700;
    letter-spacing: -0.03em;
    color: inherit;
    padding: 0;
  }
  .hero input {
    font-size: 3.375rem;
    height: 4.125rem;
  }
  .compact input {
    font-size: 1.875rem;
    height: 2.375rem;
  }
  .symbol {
    font-weight: 700;
  }
  .hero .symbol {
    font-size: 2rem;
  }
  .compact .symbol {
    font-size: 1.25rem;
  }
  .money:focus-within {
    outline: 3px solid var(--focus);
    outline-offset: 2px;
  }
</style>
