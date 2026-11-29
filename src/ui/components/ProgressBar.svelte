<script lang="ts">
  interface Props {
    label: string;
    value: number;
    max: number;
  }
  let { label, value, max }: Props = $props();
</script>

<div
  class="track"
  role="progressbar"
  aria-valuemin={0}
  aria-valuemax={max}
  aria-valuenow={value}
  aria-label={label}
>
  <div class="fill" style:width="{max > 0 ? Math.min(100, (value / max) * 100) : 0}%"></div>
</div>

<style>
  .track {
    height: 0.75rem;
    border: 2px solid var(--border-color);
    border-radius: 999px;
    background: var(--card);
    overflow: hidden;
  }
  .fill {
    height: 100%;
    background: var(--violet);
    border-right: 2px solid var(--border-color);
  }
</style>
