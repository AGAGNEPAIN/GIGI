<script lang="ts">
  import type { Snippet } from 'svelte';
  interface Props {
    label: string;
    sub?: string;
    children: Snippet;
  }
  let { label, sub, children }: Props = $props();
</script>

<div class="tile">
  <div class="label">{label}</div>
  <div class="value">{@render children()}</div>
  {#if sub}<div class="label">{sub}</div>{/if}
</div>

<style>
  .tile {
    background: var(--card);
    border: var(--border);
    border-radius: 20px;
    box-shadow: var(--shadow-4);
    padding: 0.75rem 0.875rem;
    min-width: 0;
  }
  .label {
    font-size: 0.8125rem;
    font-weight: 500;
    color: var(--text-secondary);
  }
  .value {
    font-size: 1.75rem;
    font-weight: 700;
    letter-spacing: -0.02em;
  }
</style>
