<script lang="ts">
  interface Props {
    label: string;
    value: number;
    max: number;
  }
  let { label, value, max }: Props = $props();
  const safeMax = $derived(Number.isFinite(max) && max > 0 ? max : 1);
  const safeValue = $derived(Number.isFinite(value) ? Math.min(safeMax, Math.max(0, value)) : 0);
  const percent = $derived((safeValue / safeMax) * 100);
</script>

<div
  class="track"
  role="progressbar"
  aria-valuemin={0}
  aria-valuemax={max}
  aria-valuenow={value}
  aria-label={label}
>
  <div class="fill" class:empty={percent === 0} style:width="{percent}%"></div>
</div>

<style>
  .track {
    height: 0.75rem;
    border: 2px solid var(--border-color);
    border-radius: 999px;
    background: var(--card);
    overflow: hidden;
  }
  .empty {
    border-right: 0;
  }
  @media (prefers-reduced-motion: no-preference) {
    .fill {
      animation: fill-in 500ms cubic-bezier(0.2, 0.7, 0.2, 1);
    }
    @keyframes fill-in {
      from {
        width: 0;
      }
    }
  }
  .fill {
    height: 100%;
    background: var(--violet);
    border-right: 2px solid var(--border-color);
  }
</style>
