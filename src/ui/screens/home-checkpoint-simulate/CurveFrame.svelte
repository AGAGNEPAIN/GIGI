<script lang="ts">
  import type { Snippet } from 'svelte';
  import { layoutChart } from '../../chart';
  interface Props {
    /** The main series, so the overlay uses the same scale as the curve inside. */
    values: number[];
    /** Same height as the curve inside. */
    height: number;
    /** Label of the negative zone ("Sous zéro"), shown only when the curve goes below zero. */
    zoneLabel?: string;
    /** Label of the zero line ("0 €"), shown with the zone label. */
    zeroLabel?: string;
    /** Draws a vertical cursor line at this index of the series. */
    cursorIndex?: number;
    children: Snippet;
  }
  let { values, height, zoneLabel, zeroLabel, cursorIndex, children }: Props = $props();
  // Same measure as the curve inside (it fills this box), so the overlay lines up with the drawing.
  let measured = $state(330);
  const width = $derived(Math.max(120, measured));
  const layout = $derived(layoutChart([values], { width, height, padX: 9 }));
</script>

<div class="frame" bind:clientWidth={measured}>
  {@render children()}
  {#if cursorIndex !== undefined && values.length > 0}
    <span
      class="cursor"
      aria-hidden="true"
      style:left="{layout.x(cursorIndex, values.length) - 1}px"
      style:height="{height}px"
    ></span>
  {/if}
  {#if layout.hasNegative}
    {#if zeroLabel}
      <span class="zero" aria-hidden="true" style:top="{layout.zeroY - 17}px">{zeroLabel}</span>
    {/if}
    {#if zoneLabel}
      <span class="zone" aria-hidden="true" style:top="{height - 20}px">{zoneLabel}</span>
    {/if}
  {/if}
</div>

<style>
  .frame {
    position: relative;
  }
  .cursor {
    position: absolute;
    top: 0;
    width: 2px;
    background: var(--violet);
    pointer-events: none;
  }
  .zero,
  .zone {
    position: absolute;
    right: 6px;
    font-size: 0.6875rem;
    font-weight: 700;
    color: var(--ink);
    pointer-events: none;
  }
  .zero {
    right: 4px;
  }
</style>
