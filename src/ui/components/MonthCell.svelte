<script lang="ts">
  import type { Snippet } from 'svelte';
  interface Props {
    /** planned: dashed; actual: solid; closed: solid with a lock mark (text, not colour, tells them apart). */
    status: 'planned' | 'actual' | 'closed';
    /** Spoken status ("Prévu", "Réel", "Clôturé"): the line style alone is not available to screen readers. */
    statusLabel: string;
    negative?: boolean;
    onclick?: () => void;
    children: Snippet;
  }
  let { status, statusLabel, negative = false, onclick, children }: Props = $props();
</script>

<button type="button" class="cell {status}" class:negative {onclick}>
  {@render children()}<span class="sr">, {statusLabel}</span>
</button>

<style>
  .cell {
    min-height: 2.75rem;
    min-width: 2.75rem;
    padding: 0 0.625rem;
    background: transparent;
    color: inherit;
    font-family: inherit;
    font-size: 0.875rem;
    font-weight: 600;
    border: 2px solid transparent;
    border-radius: 0.625rem;
    cursor: pointer;
    white-space: nowrap;
    text-align: right;
  }
  .planned {
    border-bottom: 1.5px dashed var(--border-color);
    border-radius: 0;
    color: var(--text-secondary);
    font-weight: 500;
  }
  .actual {
    border-bottom: 2px solid var(--border-color);
    border-radius: 0;
  }
  .closed {
    background: var(--surface-2);
    border-color: var(--border-color);
  }
  .sr {
    position: absolute;
    width: 1px;
    height: 1px;
    overflow: hidden;
    clip-path: inset(50%);
    white-space: nowrap;
  }
  .cell {
    position: relative;
  }
  .negative {
    font-weight: 700;
  }
</style>
