<script lang="ts" generics="T extends string">
  interface Props {
    label: string;
    options: { value: T; label: string }[];
    value: T;
    onchange?: (value: T) => void;
  }
  let { label, options, value, onchange }: Props = $props();
</script>

<div
  role="group"
  aria-label={label}
  class="seg"
  style:grid-template-columns="repeat({options.length}, minmax(0, 1fr))"
>
  {#each options as o (o.value)}
    <button
      type="button"
      aria-pressed={value === o.value}
      class:on={value === o.value}
      onclick={() => onchange?.(o.value)}
    >
      {o.label}
    </button>
  {/each}
</div>

<style>
  .seg {
    display: grid;
    gap: 5px;
    background: var(--card);
    border: var(--border);
    border-radius: 1rem;
    padding: 5px;
  }
  button {
    height: 2.75rem;
    border: 2px solid transparent;
    border-radius: 11px;
    background: transparent;
    color: var(--ink);
    font-family: inherit;
    font-size: 0.875rem;
    font-weight: 600;
    cursor: pointer;
    padding: 0;
  }
  button.on {
    background: var(--yellow);
    color: #14121f;
    border-color: var(--border-color);
    font-weight: 700;
  }
</style>
