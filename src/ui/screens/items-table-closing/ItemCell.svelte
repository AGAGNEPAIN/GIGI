<script lang="ts">
  import type { Snippet } from 'svelte';
  interface Props {
    status: 'planned' | 'actual' | 'closed';
    /** Full spoken name of the cell: "{item}, {month} : {amount}, {status}". */
    label: string;
    onclick?: () => void;
    children: Snippet;
  }
  let { status, label, onclick, children }: Props = $props();
</script>

<!-- Same look as the library's MonthCell, with a complete accessible name (item, month, amount, status). -->
<button type="button" class="cell {status}" aria-label={label} {onclick}>
  {@render children()}
</button>

<style>
  .cell {
    position: relative;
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
    border-bottom: 2px dashed var(--border-color);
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
</style>
