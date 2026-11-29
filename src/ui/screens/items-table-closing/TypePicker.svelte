<script lang="ts">
  import type { ItemType } from '../../../engine';

  /** The four item types as a segmented control; the selected one is tinted per type, as in the mockups. */
  interface Props {
    label: string;
    options: { value: ItemType; label: string }[];
    value: ItemType;
    onchange: (value: ItemType) => void;
  }
  let { label, options, value, onchange }: Props = $props();
</script>

<div role="group" aria-label={label} class="seg">
  {#each options as o (o.value)}
    <button
      type="button"
      aria-pressed={value === o.value}
      class="on-{o.value}"
      class:on={value === o.value}
      onclick={() => onchange(o.value)}
    >
      {o.label}
    </button>
  {/each}
</div>

<style>
  .seg {
    display: grid;
    grid-template-columns: repeat(4, minmax(0, 1fr));
    gap: 5px;
    background: var(--card);
    border: var(--border);
    border-radius: 1rem;
    padding: 5px;
  }
  button {
    min-height: 2.75rem;
    border: 2px solid transparent;
    border-radius: 11px;
    background: transparent;
    color: var(--ink);
    font-family: inherit;
    font-size: 0.8125rem;
    font-weight: 600;
    cursor: pointer;
    padding: 0;
  }
  button.on {
    color: var(--on-accent);
    border-color: var(--border-color);
    font-weight: 700;
  }
  .on.on-recurring {
    background: var(--yellow);
  }
  .on.on-one-off {
    background: var(--coral-light);
  }
  .on.on-variable {
    background: var(--violet-light);
  }
  .on.on-savings {
    background: var(--mint);
  }
</style>
