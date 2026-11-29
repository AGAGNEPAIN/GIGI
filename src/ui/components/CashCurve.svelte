<script lang="ts">
  import { areaPath, layoutChart, linePath } from '../chart';

  export interface CurveSeries {
    values: number[];
    /** main: solid dark line; compare: dashed violet line (for "without the purchase"). */
    variant: 'main' | 'compare';
  }
  export interface CurveMarker {
    /** Index into the series values. */
    index: number;
    tone: 'yellow' | 'coral';
    /** Optional text next to the marker (e.g. "− 280 €"). */
    text?: string;
  }
  interface Props {
    series: CurveSeries[];
    /** Required: a spoken description of the curve (the picture alone is not accessible). */
    label: string;
    xLabels?: string[];
    markers?: CurveMarker[];
    area?: boolean;
    height?: number;
  }
  let { series, label, xLabels = [], markers = [], area = false, height = 100 }: Props = $props();

  // The drawing is measured, not stretched: circles, text and strokes keep their shape at any card width.
  let measured = $state(330);
  const width = $derived(Math.max(120, measured));
  const layout = $derived(
    layoutChart(
      series.map((s) => s.values),
      { width, height, padX: 9 },
    ),
  );
  const main = $derived(series.find((s) => s.variant === 'main') ?? series[0]);
</script>

<div class="curve" bind:clientWidth={measured}>
  <svg viewBox="0 0 {width} {height}" {width} {height} role="img" aria-label={label}>
    {#if layout.hasNegative}
      <rect
        x="0"
        y={layout.zeroY}
        {width}
        height={height - layout.zeroY}
        fill="var(--negative-zone)"
      />
    {/if}
    {#if area && main}
      <path d={areaPath(main.values, layout)} fill="var(--curve-fill)" />
    {/if}
    <line
      x1="0"
      y1={layout.zeroY}
      x2={width}
      y2={layout.zeroY}
      stroke="var(--ink)"
      stroke-width="1.5"
      stroke-dasharray="4 4"
    />
    {#each series as s, i (i)}
      <path
        d={linePath(s.values, layout)}
        fill="none"
        stroke={s.variant === 'main' ? 'var(--ink)' : 'var(--compare)'}
        stroke-width={s.variant === 'main' ? 3 : 2.5}
        stroke-dasharray={s.variant === 'main' ? undefined : '6 4'}
        stroke-linejoin="round"
      />
    {/each}
    {#each markers as m, i (i)}
      {#if main}
        {@const x = layout.x(m.index, main.values.length)}
        {@const y = layout.y(main.values[m.index] ?? 0)}
        <circle
          cx={x}
          cy={y}
          r="7"
          fill={m.tone === 'coral' ? 'var(--coral)' : 'var(--yellow)'}
          stroke="var(--ink)"
          stroke-width="2.5"
        />
        {#if m.text}
          <text
            x={x - 12 < 44 ? x + 12 : x - 12}
            y={Math.min(height - 3, y + 14)}
            text-anchor={x - 12 < 44 ? 'start' : 'end'}
            font-size="12"
            font-weight="700"
            fill="var(--ink)"
          >
            {m.text}
          </text>
        {/if}
      {/if}
    {/each}
  </svg>
  {#if xLabels.length}
    <div class="axis" aria-hidden="true">
      {#each xLabels as l, i (i)}<span>{l}</span>{/each}
    </div>
  {/if}
</div>

<style>
  svg {
    display: block;
    width: 100%;
  }
  .axis {
    display: flex;
    justify-content: space-between;
    font-size: 0.6875rem;
    font-weight: 500;
    color: var(--text-secondary);
    padding-top: 3px;
  }
</style>
