<script lang="ts">
  import type { Snippet } from 'svelte';
  import { Icon } from '../../../components';
  interface Props {
    title: string;
    sub?: string;
    /** Right-hand text (an amount) before the chevron. */
    trailing?: string;
    first?: boolean;
    /** The arrow after the text (hidden when a switch follows). */
    chevron?: boolean;
    onclick: () => void;
    extra?: Snippet;
  }
  let { title, sub, trailing, first = false, chevron = true, onclick, extra }: Props = $props();
</script>

<div class="row" class:first>
  <button type="button" class="main" {onclick}>
    <span class="text">
      <span class="title">{title}</span>
      {#if sub}<span class="sub">{sub}</span>{/if}
    </span>
    {#if trailing}<span class="trailing">{trailing}</span>{/if}
    {#if chevron}<Icon name="chevron" size={16} stroke={2.4} />{/if}
  </button>
  {#if extra}{@render extra()}{/if}
</div>

<style>
  .row {
    display: flex;
    align-items: center;
    border-top: 2px solid var(--separator);
    padding-right: 0.5rem;
  }
  .first {
    border-top: 0;
  }
  .main {
    flex: 1;
    min-width: 0;
    min-height: 4.25rem;
    border: 0;
    background: transparent;
    color: inherit;
    display: flex;
    align-items: center;
    gap: 0.5rem;
    padding: 0 0.5rem 0 1rem;
    font-family: inherit;
    text-align: left;
    cursor: pointer;
  }
  .text {
    flex: 1;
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
    font-size: 0.8125rem;
    font-weight: 500;
    color: var(--text-secondary);
  }
  .trailing {
    font-size: 1.0625rem;
    font-weight: 700;
    white-space: nowrap;
  }
</style>
