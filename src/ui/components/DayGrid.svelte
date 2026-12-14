<script lang="ts">
  interface Props {
    label: string;
    value: number;
    onchange?: (day: number) => void;
  }
  let { label, value = $bindable(), onchange }: Props = $props();
  const days = Array.from({ length: 31 }, (_, i) => i + 1);
  function select(d: number) {
    value = d;
    onchange?.(d);
  }
</script>

<div role="group" aria-label={label} class="grid" data-no-press>
  {#each days as d (d)}
    <button
      type="button"
      aria-pressed={value === d}
      class:on={value === d}
      onclick={() => select(d)}
    >
      {d}
    </button>
  {/each}
</div>

<style>
  .grid {
    display: grid;
    grid-template-columns: repeat(auto-fill, minmax(2.75rem, 1fr));
    gap: 6px;
  }
  button {
    min-height: 2.75rem;
    border: 2px solid var(--border-color);
    border-radius: 0.75rem;
    background: var(--card);
    color: var(--ink);
    font-family: inherit;
    font-size: 1rem;
    font-weight: 600;
    cursor: pointer;
    padding: 0;
  }
  button.on {
    background: var(--violet);
    color: var(--on-violet);
    font-weight: 700;
  }
</style>
