<script lang="ts">
  import type { Snippet } from 'svelte';
  import { Icon } from '../../components';
  interface Props {
    /** Full spoken name of the cell: "{item}, {month} : {amount}, {status}". */
    label: string;
    /** A real amount typed ahead, in a month to come: a check mark tells it from the forecasts around it. */
    typedAhead: boolean;
    onclick?: () => void;
    children: Snippet;
  }
  let { label, typedAhead, onclick, children }: Props = $props();
</script>

<!-- The button fills its cell (which is `position: relative`), so the touch target is the whole cell. -->
<button type="button" class="cell" aria-label={label} {onclick}>
  {#if typedAhead}<span class="check"><Icon name="check" size={13} stroke={3} /></span>{/if}
  {@render children()}
</button>

<style>
  .cell {
    position: absolute;
    inset: 0;
    display: flex;
    align-items: center;
    justify-content: flex-end;
    gap: 0.125rem;
    padding: 0 0.625rem 0 0;
    background: transparent;
    color: var(--ink);
    font: inherit;
    font-variant-numeric: tabular-nums;
    border: 0;
    cursor: pointer;
    white-space: nowrap;
  }
  .check {
    display: inline-flex;
    color: var(--violet-text);
  }
</style>
