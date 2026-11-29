<script lang="ts">
  import type { Snippet } from 'svelte';
  import { Icon } from '../../../components';
  interface Props {
    title: string;
    sub?: string;
    /** Right-hand text (an amount) before the chevron. */
    trailing?: string;
    first?: boolean;
    onclick: () => void;
    /** A control after the text (a switch): the row is then the two-part row of the events list, without chevron. */
    extra?: Snippet;
  }
  let { title, sub, trailing, first = false, onclick, extra }: Props = $props();
</script>

{#if extra}
  <div class="split" class:first>
    <button type="button" class="open" {onclick}>
      {title}
      {#if sub}<span class="sub">{sub}</span>{/if}
    </button>
    {@render extra()}
  </div>
{:else}
  <button type="button" class="row" class:first {onclick}>
    <span class="text">
      <span class="title">{title}</span>
      {#if sub}<span class="sub">{sub}</span>{/if}
    </span>
    <span class="end">
      {#if trailing}{trailing}{/if}<Icon name="chevron" size={16} stroke={2.4} />
    </span>
  </button>
{/if}

<style>
  .row {
    width: 100%;
    min-height: 4.25rem;
    border: 0;
    border-top: 2px solid var(--separator);
    background: transparent;
    color: inherit;
    display: flex;
    align-items: center;
    justify-content: space-between;
    gap: 0.5rem;
    padding: 0 1rem;
    font-family: inherit;
    text-align: left;
    cursor: pointer;
  }
  .row.first,
  .split.first {
    border-top: 0;
  }
  .text {
    min-width: 0;
    display: flex;
    flex-direction: column;
    gap: 2px;
  }
  .title {
    font-size: 1rem;
    font-weight: 700;
    overflow-wrap: anywhere;
  }
  .sub {
    display: block;
    font-size: 0.8125rem;
    font-weight: 500;
    color: var(--text-secondary);
  }
  .end {
    flex: none;
    display: flex;
    align-items: center;
    gap: 6px;
    font-size: 1.0625rem;
    font-weight: 700;
    white-space: nowrap;
  }
  .split {
    display: flex;
    align-items: center;
    gap: 0.75rem;
    min-height: 5.5rem;
    padding: 0.5rem 1rem;
    border-top: 2px solid var(--separator);
  }
  /* The mockup adds the separator to the height of the row. */
  .split:not(.first) {
    min-height: 5.625rem;
  }
  .open {
    flex: 1;
    min-width: 0;
    min-height: var(--min-target);
    border: 0;
    background: transparent;
    color: inherit;
    font-family: inherit;
    text-align: left;
    cursor: pointer;
    padding: 0;
    font-size: 1rem;
    font-weight: 700;
    line-height: 1.25;
    overflow-wrap: anywhere;
  }
</style>
