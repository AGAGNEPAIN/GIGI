<script lang="ts" generics="T extends string">
  interface Props {
    label: string;
    options: { value: T; label: string }[];
    value: T;
    onchange?: (value: T) => void;
  }
  let { label, options, value = $bindable(), onchange }: Props = $props();
  function select(v: T) {
    value = v;
    onchange?.(v);
  }
</script>

<div
  role="group"
  data-no-press
  aria-label={label}
  class="seg"
  style:grid-template-columns="repeat({options.length}, minmax(0, 1fr))"
>
  {#each options as o (o.value)}
    <button
      type="button"
      aria-pressed={value === o.value}
      class:on={value === o.value}
      onclick={() => select(o.value)}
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
    min-height: 2.75rem;
    border: 2px solid transparent;
    border-radius: 11px;
    background: transparent;
    color: var(--ink);
    font-family: inherit;
    font-size: 0.8125rem;
    font-weight: 600;
    cursor: pointer;
    padding: 0 0.25rem;
  }
  button.on {
    background: var(--yellow);
    color: var(--on-accent);
    border-color: var(--border-color);
    font-weight: 700;
  }
  @media (prefers-reduced-motion: no-preference) {
    button.on {
      animation: seg-pop 300ms cubic-bezier(0.3, 1.5, 0.5, 1);
    }
    @keyframes seg-pop {
      from {
        transform: scale(0.88);
      }
      55% {
        transform: scale(1.06);
      }
    }
  }
</style>
