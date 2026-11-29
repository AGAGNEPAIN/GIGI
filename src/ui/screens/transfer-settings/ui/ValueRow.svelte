<script lang="ts">
  import { Icon } from '../../../components';
  interface Props {
    label: string;
    value?: string;
    first?: boolean;
    /** The 48 px row of the settings lists (regular value) instead of the 56 px row with a bold value. */
    compact?: boolean;
    /** A button when given; otherwise a plain row (the chevron of the mockups is then only decoration). */
    onclick?: () => void;
  }
  let { label, value, first = false, compact = false, onclick }: Props = $props();
</script>

<!-- A row of a settings card as in the mockups: 56 px high, label then bold value and a chevron. -->
{#snippet content()}
  <span class="label">{label}</span>
  <span class="value">
    {#if value}{value}{/if}<Icon name="chevron" size={16} stroke={2.4} />
  </span>
{/snippet}
{#if onclick}
  <button type="button" class="row" class:first class:compact {onclick}>{@render content()}</button>
{:else}
  <div class="row static" class:first class:compact>{@render content()}</div>
{/if}

<style>
  .row {
    width: 100%;
    min-height: 3.5rem;
    border: 0;
    border-top: 2px solid var(--separator);
    background: transparent;
    color: inherit;
    display: flex;
    align-items: center;
    justify-content: space-between;
    gap: 0.625rem;
    padding: 0 1rem;
    font-family: inherit;
    font-size: 1rem;
    font-weight: 600;
    text-align: left;
    cursor: pointer;
  }
  .static {
    cursor: default;
  }
  .first {
    border-top: 0;
  }
  .value {
    display: flex;
    align-items: center;
    gap: 6px;
    font-weight: 700;
    text-align: right;
  }
  .compact {
    min-height: 3rem;
    gap: 0.5rem;
    font-size: 0.9375rem;
  }
  .compact .value {
    font-weight: 500;
    color: var(--text-secondary);
  }
</style>
