<script lang="ts">
  import type { Snippet } from 'svelte';
  /** The dashed explanation box under a question ("Un solde négatif est possible..."). */
  let { children }: { children: Snippet } = $props();
</script>

<div class="note">{@render children()}</div>

<style>
  .note {
    background: var(--card);
    border: 2.5px dashed var(--border-color);
    border-radius: var(--radius-s);
    padding: 0.75rem 0.875rem;
    font-size: 0.875rem;
    font-weight: 500;
    line-height: 1.4;
    color: var(--ink);
  }
</style>
