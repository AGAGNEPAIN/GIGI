<script lang="ts">
  import { areaPath } from '../../chart';

  export interface TraceSeries {
    values: number[];
    /** main: solid dark line; compare: dashed violet; estimate: dashed dark (an estimate, no real balance yet). */
    style: 'main' | 'compare' | 'estimate';
    /** Stroke width; defaults to the mockup's (3, 2.5 for compare). */
    strokeWidth?: number;
  }
  export interface TraceMarker {
    /** Index into the main series values. */
    index: number;
    tone: 'yellow' | 'coral' | 'mint';
    radius?: number;
    /** Text next to the marker (e.g. "− 280 €"). */
    text?: string;
    /** Side of the marker the text sits on; chosen from the room left when omitted. */
    side?: 'left' | 'right';
    /** Baseline of the text below the marker centre, in px (5 puts it level with the marker). */
    textDy?: number;
    /** Distance between the marker centre and the text, in px (12 on the left, 13 on the right by default). */
    textGap?: number;
  }
  interface Props {
    series: TraceSeries[];
    /** Required: a spoken description of the picture. */
    label: string;
    height: number;
    /** y of the zero line, in px from the top. The scale is linear, with the highest point at `top`. */
    zeroY: number;
    /** Space kept above the highest point. */
    top?: number;
    /** Space kept under the lowest point. */
    bottom?: number;
    /** Pink "below zero" rectangle under the zero line. */
    zone?: boolean;
    /** Fills the main series down to the zero line. */
    area?: boolean;
    markers?: TraceMarker[];
    /** Text at the bottom right of the pink zone and its baseline (px from the top). */
    zoneLabel?: { text: string; size: 11 | 12; y: number };
    /** Text above the zero line, at the right ("0 €"). */
    zeroLabel?: { text: string; y: number };
    /** Vertical violet line across the drawing at this index of the main series. */
    cursorIndex?: number;
    /** White box with text, next to the cursor marker. */
    tooltip?: { index: number; text: string };
    xLabels?: string[];
    /** Padding above the labels under the drawing, in px. */
    axisGap?: number;
    /** Height of the picture on screen when it is not `height`: the drawing is then squeezed, as in the mockups. */
    displayHeight?: number;
  }
  let {
    series,
    label,
    height,
    zeroY,
    top = 8,
    bottom = 4,
    zone = false,
    area = false,
    markers = [],
    zoneLabel,
    zeroLabel,
    cursorIndex,
    tooltip,
    xLabels = [],
    axisGap = 3,
    displayHeight,
  }: Props = $props();

  // Drawn on a 330 unit wide board like the mockups; the picture scales evenly to the width of the card.
  const width = 330;
  const main = $derived(series.find((s) => s.style !== 'compare') ?? series[0]);

  /** Linear scale with a fixed zero line: positive values above it, negative ones in the zone under it. */
  const scale = $derived.by(() => {
    const all = series.flatMap((s) => s.values).filter(Number.isFinite);
    const max = Math.max(0, ...all);
    const min = Math.min(0, ...all);
    const up = max > 0 ? (zeroY - top) / max : Infinity;
    const down = min < 0 ? (height - bottom - zeroY) / -min : Infinity;
    const k = Math.min(up, down);
    return Number.isFinite(k) ? k : 1;
  });
  const y = (v: number) => zeroY - v * scale;
  const n = $derived(main?.values.length ?? 0);
  const x = (i: number, count: number) => (count <= 1 ? 0 : (i / (count - 1)) * width);
  const r2 = (v: number) => Math.round(v * 100) / 100;

  function path(values: number[]): string {
    let pen = false;
    const parts: string[] = [];
    values.forEach((v, i) => {
      if (!Number.isFinite(v)) {
        pen = false;
        return;
      }
      parts.push(`${pen ? 'L' : 'M'}${r2(x(i, values.length))},${r2(y(v))}`);
      pen = true;
    });
    return parts.join(' ');
  }
  const layout = $derived({
    x,
    y,
    zeroY,
    hasNegative: false,
  });
  const fill = { yellow: 'var(--yellow)', coral: 'var(--coral)', mint: 'var(--mint)' };

  const tip = $derived.by(() => {
    if (!tooltip || !main) return undefined;
    const cx = x(tooltip.index, n);
    const cy = y(main.values[tooltip.index] ?? 0);
    const w = Math.round(tooltip.text.length * 6.1);
    const left = cx + 11 + w > width - 4 ? Math.max(4, cx - 11 - w) : cx + 11;
    const ty = Math.min(Math.max(4, cy - 28), height - 32);
    return { x: left, y: ty, w, text: tooltip.text };
  });
</script>

<div class="chart">
  <svg
    viewBox="0 0 {width} {height}"
    width="100%"
    height={displayHeight ?? height}
    preserveAspectRatio={displayHeight === undefined ? undefined : 'none'}
    role="img"
    aria-label={label}
  >
    {#if zone}
      <rect x="0" y={zeroY} {width} height={height - zeroY} fill="var(--negative-zone)" />
    {/if}
    {#if area && main}
      <path d={areaPath(main.values, layout)} fill="var(--curve-fill)" />
    {/if}
    <line
      x1="0"
      y1={zeroY}
      x2={width}
      y2={zeroY}
      stroke="var(--ink)"
      stroke-width="1.5"
      stroke-dasharray="4 4"
    />
    {#if zone && zoneLabel}
      <text
        x={width - 4}
        y={zoneLabel.y}
        text-anchor="end"
        font-size={zoneLabel.size}
        font-weight="700"
        fill="var(--ink)"
      >
        {zoneLabel.text}
      </text>
    {/if}
    {#if zeroLabel}
      <text
        x={width - 4}
        y={zeroLabel.y}
        text-anchor="end"
        font-size="11"
        font-weight="600"
        fill="var(--text-secondary)"
      >
        {zeroLabel.text}
      </text>
    {/if}
    {#each series as s, i (i)}
      <path
        d={path(s.values)}
        fill="none"
        stroke={s.style === 'compare' ? 'var(--compare)' : 'var(--ink)'}
        stroke-width={s.strokeWidth ?? (s.style === 'compare' ? 2.5 : 3)}
        stroke-dasharray={s.style === 'compare'
          ? '6 4'
          : s.style === 'estimate'
            ? '7 5'
            : undefined}
        stroke-linejoin="round"
      />
    {/each}
    {#if cursorIndex !== undefined && n > 0}
      {@const cx = x(cursorIndex, n)}
      <line x1={cx} y1={top} x2={cx} y2={height} stroke="var(--violet)" stroke-width="3" />
    {/if}
    {#each markers as m, i (i)}
      {#if main}
        {@const rad = m.radius ?? 7}
        {@const cx = Math.min(Math.max(x(m.index, n), rad + 2), width - rad - 2)}
        {@const cy = y(main.values[m.index] ?? 0)}
        <circle {cx} {cy} r={rad} fill={fill[m.tone]} stroke="var(--ink)" stroke-width="2.5" />
        {#if m.text}
          {@const right = m.side ? m.side === 'right' : cx - 12 < 44}
          <text
            x={right ? cx + (m.textGap ?? 13) : cx - (m.textGap ?? 12)}
            y={Math.min(height - 3, cy + (m.textDy ?? 5))}
            text-anchor={right ? 'start' : 'end'}
            font-size="12"
            font-weight="700"
            fill="var(--ink)"
          >
            {m.text}
          </text>
        {/if}
      {/if}
    {/each}
    {#if tip}
      <rect
        x={tip.x}
        y={tip.y}
        width={tip.w}
        height="28"
        rx="10"
        fill="var(--card)"
        stroke="var(--ink)"
        stroke-width="2.5"
      />
      <text
        x={tip.x + tip.w / 2}
        y={tip.y + 19}
        text-anchor="middle"
        font-size="13"
        font-weight="700"
        fill="var(--ink)"
      >
        {tip.text}
      </text>
    {/if}
  </svg>
  {#if xLabels.length}
    <div class="axis" aria-hidden="true" style:padding-top="{axisGap}px">
      {#each xLabels as l, i (i)}<span>{l}</span>{/each}
    </div>
  {/if}
</div>

<style>
  .chart {
    position: relative;
  }
  svg {
    display: block;
  }
  .axis {
    display: flex;
    justify-content: space-between;
    font-size: 0.6875rem;
    font-weight: 500;
    color: var(--text-secondary);
  }
</style>
