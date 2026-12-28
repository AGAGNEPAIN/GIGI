<script lang="ts">
  import type { Snippet } from 'svelte';
  interface Props {
    /** "yellow": the solid yellow box of a computed sentence ("Soit 400 € de loyer..."). */
    tone?: 'plain' | 'yellow';
    children: Snippet;
  }
  /** The explanation box under a question ("Un solde négatif est possible..."), dashed by default. */
  let { tone = 'plain', children }: Props = $props();
</script>

<div class="note" class:yellow={tone === 'yellow'}>{@render children()}</div>

<style>
  .note {
    background: var(--card);
    border: 1.5px dashed var(--border-color);
    border-radius: var(--radius-s);
    padding: 0.75rem 0.875rem;
    font-size: 0.875rem;
    font-weight: 500;
    line-height: 1.4;
    color: var(--ink);
  }
  .yellow {
    background: var(--yellow);
    color: var(--on-accent);
    border: var(--edge);
  }
</style>
