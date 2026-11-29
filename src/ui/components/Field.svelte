<script lang="ts">
  interface Props {
    label: string;
    value: string;
    suffix?: string;
    inputmode?: 'text' | 'decimal' | 'numeric';
    size?: 'md' | 'lg';
    onchange?: (value: string) => void;
  }
  let {
    label,
    value = $bindable(),
    suffix,
    inputmode = 'text',
    size = 'md',
    onchange,
  }: Props = $props();
  const id = $props.id();
  let input: HTMLInputElement | undefined = $state();
</script>

<!-- The whole box is the touch target: tapping anywhere in it focuses the input. -->
<!-- svelte-ignore a11y_click_events_have_key_events, a11y_no_static_element_interactions -->
<div class="field" data-target onclick={() => input?.focus()}>
  <label for={id}>{label}</label>
  <div class="line">
    <input
      {id}
      type="text"
      {inputmode}
      class={size}
      bind:value
      onchange={() => onchange?.(value)}
    />
    {#if suffix}<span class="suffix">{suffix}</span>{/if}
  </div>
</div>

<style>
  .field {
    background: var(--card);
    border: var(--border);
    border-radius: 1rem;
    padding: 0.375rem 0.875rem;
    display: flex;
    flex-direction: column;
    min-height: 3.5rem;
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
    min-height: 1.875rem;
    border: 0;
    outline: 0;
    background: transparent;
    font-family: inherit;
    font-weight: 700;
    color: var(--ink);
    padding: 0;
  }
  .md {
    font-size: 1.0625rem;
  }
  .lg {
    font-size: 1.5rem;
  }
  .suffix {
    font-size: 1.125rem;
    font-weight: 700;
  }
  .field:focus-within {
    outline: 3px solid var(--violet);
    outline-offset: 2px;
  }
</style>
