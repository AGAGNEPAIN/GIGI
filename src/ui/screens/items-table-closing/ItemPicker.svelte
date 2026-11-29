<script lang="ts">
  /** A picker box of the item form (category, periodicity, start, end): label above, value below. */
  interface Props {
    label: string;
    value: string;
    /** Dashed border and muted value: an optional field that is not set ("Sans fin"). */
    empty?: boolean;
    /** Value size in px: 17 for category and periodicity, 16 for dates. */
    size?: 16 | 17;
    /** Value line height in px (30 for most boxes, 32 next to an amount box). */
    line?: 30 | 32;
    onclick?: () => void;
  }
  let { label, value, empty = false, size = 17, line = 30, onclick }: Props = $props();
</script>

<button type="button" class="picker" class:empty {onclick}>
  <span class="label">{label}</span>
  <span class="value" style:font-size="{size / 16}rem" style:line-height="{line / 16}rem">
    {value}
  </span>
</button>

<style>
  .picker {
    background: var(--card);
    border: var(--border);
    border-radius: 1rem;
    padding: 0.375rem 0.875rem;
    display: flex;
    flex-direction: column;
    align-items: flex-start;
    text-align: left;
    cursor: pointer;
    color: var(--ink);
    font-family: inherit;
    min-height: 3.5rem;
    width: 100%;
  }
  .empty {
    border-style: dashed;
  }
  .label {
    font-size: 0.75rem;
    font-weight: 500;
    color: var(--text-secondary);
  }
  .value {
    font-weight: 700;
  }
  .empty .value {
    font-weight: 600;
    color: var(--text-secondary);
  }
</style>
