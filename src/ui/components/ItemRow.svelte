<script lang="ts">
  import type { Snippet } from 'svelte';
  interface Props {
    label: string;
    /** "le 5", "variable". */
    sub?: string;
    first?: boolean;
    /** Shown as a small badge when the item is shared. */
    sharedLabel?: string;
    onclick?: () => void;
    amount: Snippet;
  }
  let { label, sub, first = false, sharedLabel, onclick, amount }: Props = $props();
</script>

<button type="button" class:first {onclick}>
  <span class="main">
    <span class="label">{label}</span>
    {#if sub}<span class="sub">{sub}</span>{/if}
  </span>
  {#if sharedLabel}<span class="shared">{sharedLabel}</span>{/if}
  <span class="amount">{@render amount()}</span>
</button>

<style>
  button {
    width: 100%;
    min-height: 3.5rem;
    border: 0;
    border-top: 2px solid var(--separator);
    background: transparent;
    color: inherit;
    display: flex;
    align-items: center;
    gap: 0.625rem;
    padding: 0 1rem;
    font-family: inherit;
    cursor: pointer;
    text-align: left;
  }
  .first {
    border-top: 0;
  }
  .main {
    flex: 1;
    display: flex;
    flex-direction: column;
  }
  .label {
    font-size: 1rem;
    font-weight: 600;
  }
  .sub {
    font-size: 0.8125rem;
    font-weight: 500;
    color: var(--text-secondary);
  }
  .shared {
    border: 2px solid var(--border-color);
    border-radius: 999px;
    padding: 1px 8px;
    font-size: 0.75rem;
    font-weight: 700;
    background: var(--surface-2);
  }
  .amount {
    font-size: 1rem;
    font-weight: 700;
  }
</style>
