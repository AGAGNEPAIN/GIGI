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

<!--
  The button is taken out of the flow and fills its cell (which is `position: relative`), so the touch target is the
  whole cell. The label of the row is drawn over the top of the cells: `--label-space` keeps the amount under it.
-->
<button type="button" class="cell {status}" aria-label={label} {onclick}>
  <span class="amount">{@render children()}</span>
  {#if status !== 'closed'}<span class="bar" aria-hidden="true"></span>{/if}
</button>

<style>
  .cell {
    position: absolute;
    inset: 0;
    display: flex;
    flex-direction: column;
    align-items: flex-end;
    justify-content: flex-start;
    padding: var(--label-space, 0) 0.625rem 0 0;
    background: transparent;
    color: var(--ink);
    font-family: inherit;
    font-variant-numeric: tabular-nums;
    font-size: 1rem;
    line-height: 1.25rem;
    font-weight: 500;
    border: 0;
    cursor: pointer;
    white-space: nowrap;
    text-align: right;
  }
  .actual {
    font-weight: 700;
  }
  /* The line under the amount: solid violet for a real amount, dotted for a planned one. */
  .bar {
    display: block;
    width: 26px;
    height: 0;
    margin: 2px 0 0 auto;
    border-top: 3px solid var(--violet);
  }
  .planned .bar {
    border-top: 3px dotted var(--text-secondary);
  }
  .closed {
    font-weight: 700;
    background: var(--surface-2);
  }
</style>
