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
  The table rows are 40 px tall, like the mockup's, but the touch target must be 44 px: the button is taken out of the
  flow and fills its cell plus 2 px above and below (the cell is `position: relative`), so neighbouring targets touch
  without leaving a gap.
-->
<button type="button" class="cell {status}" aria-label={label} {onclick}>
  <span class="amount">{@render children()}</span>
  {#if status !== 'closed'}<span class="bar" aria-hidden="true"></span>{/if}
</button>

<style>
  .cell {
    position: absolute;
    inset: -2px 0;
    display: flex;
    flex-direction: column;
    align-items: flex-end;
    justify-content: flex-start;
    padding: 9px 10px 0 0;
    background: transparent;
    color: var(--ink);
    font-family: inherit;
    font-variant-numeric: tabular-nums;
    font-size: 0.9375rem;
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
    margin: 3px 0 0 auto;
    border-top: 3px solid var(--violet);
  }
  .planned .bar {
    border-top: 3px dotted var(--text-secondary);
  }
  .closed {
    font-weight: 700;
    background: var(--surface-2);
    border: 2px solid var(--border-color);
    border-radius: 0.625rem;
    padding: 7px 8px 0 0;
  }
</style>
