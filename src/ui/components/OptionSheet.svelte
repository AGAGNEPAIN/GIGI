<script lang="ts" generics="T extends string">
  import Sheet from './Sheet.svelte';
  interface Props {
    open: boolean;
    title: string;
    closeLabel: string;
    options: { value: T; label: string; hint?: string }[];
    value?: T;
    onselect: (value: T) => void;
    onclose: () => void;
  }
  let { open, title, closeLabel, options, value, onselect, onclose }: Props = $props();
</script>

<Sheet {open} {title} {closeLabel} {onclose}>
  <div class="list" role="group" aria-label={title}>
    {#each options as o (o.value)}
      <button
        type="button"
        aria-pressed={value === o.value}
        class:on={value === o.value}
        onclick={() => onselect(o.value)}
      >
        <span>{o.label}</span>
        {#if o.hint}<span class="hint">{o.hint}</span>{/if}
      </button>
    {/each}
  </div>
</Sheet>

<style>
  .list {
    background: var(--card);
    border: var(--border);
    border-radius: 20px;
    overflow: hidden;
  }
  button {
    width: 100%;
    min-height: 3.25rem;
    border: 0;
    border-top: 2px solid var(--separator);
    background: transparent;
    color: inherit;
    display: flex;
    justify-content: space-between;
    align-items: center;
    padding: 0 1rem;
    font-family: inherit;
    font-size: 1rem;
    font-weight: 600;
    cursor: pointer;
    text-align: left;
  }
  button:first-child {
    border-top: 0;
  }
  .on {
    background: var(--yellow);
    color: var(--on-accent);
    font-weight: 700;
  }
  .hint {
    font-size: 0.8125rem;
    font-weight: 500;
    opacity: 0.8;
  }
</style>
