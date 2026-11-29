<script lang="ts">
  interface Props {
    label: string;
    value: string;
    /** Dashed border and muted value: an optional field that is not set ("Sans fin"). */
    empty?: boolean;
    onclick?: () => void;
  }
  let { label, value, empty = false, onclick }: Props = $props();
</script>

<button type="button" class="picker" class:empty {onclick}>
  <span class="label">{label}</span>
  <span class="value">{value}</span>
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
    font-size: 1.0625rem;
    font-weight: 700;
    line-height: 1.875rem;
  }
  .empty .value {
    font-weight: 600;
    color: var(--text-secondary);
  }
</style>
