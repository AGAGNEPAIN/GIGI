<script lang="ts">
  export interface MonthBar {
    value: number;
    /** Under the bar: the first letter of the month. */
    letter: string;
    /** The amount, written on the bars that have room for it. */
    amount: string;
  }
  interface Props {
    bars: MonthBar[];
    /** Required: a spoken description with every amount. */
    label: string;
    /** The tightest month: it stands out and always shows its amount. */
    highlight: number;
    selected?: number;
    /** Dashed bars: the figures are an estimate. */
    estimate?: boolean;
    height?: number;
    onselect: (index: number) => void;
  }
  let {
    bars,
    label,
    highlight,
    selected,
    estimate = false,
    height = 130,
    onselect,
  }: Props = $props();

  /** Room for an amount above the bars (and under the negative ones), and for the letters. */
  const TEXT = 20;
  const AXIS = 20;

  let measured = $state(330);
  const width = $derived(Math.max(120, measured));
  const step = $derived(width / Math.max(1, bars.length));
  const barWidth = $derived(Math.min(28, step - 7));

  const max = $derived(Math.max(0, ...bars.map((b) => b.value)));
  const min = $derived(Math.min(0, ...bars.map((b) => b.value)));
  const room = $derived(height - AXIS - TEXT - (min < 0 ? TEXT : 2));
  const scale = $derived(max - min > 0 ? room / (max - min) : 0);
  const zeroY = $derived(TEXT + max * scale);

  const center = (i: number) => (i + 0.5) * step;
  /** A bar rounded at its free end; at least 3 px, so that a month at zero can still be seen. */
  function barPath(i: number, value: number): string {
    const h = Math.max(3, Math.abs(value) * scale);
    const r = Math.min(5, h);
    const dir = value < 0 ? 1 : -1;
    const left = center(i) - barWidth / 2;
    const right = left + barWidth;
    const end = zeroY + dir * h;
    return `M${left},${zeroY}V${end - dir * r}Q${left},${end} ${left + r},${end}H${right - r}Q${right},${end} ${right},${end - dir * r}V${zeroY}Z`;
  }

  /** The tightest month and, when it is far enough not to touch it, the last one. */
  const labelled = $derived(
    [highlight, bars.length - 1].filter(
      (i, k) => i >= 0 && (k === 0 || Math.abs(i - highlight) * step > 80),
    ),
  );
  const half = (text: string) => text.length * 3.6;
  const textX = (i: number, text: string) =>
    Math.min(Math.max(center(i), half(text)), width - half(text));
  /** Beyond the end of every bar the amount passes over, not only its own. */
  function textY(i: number): number {
    const { value, amount } = bars[i]!;
    const x = textX(i, amount);
    const reach = half(amount) + barWidth / 2;
    const near = bars.filter(
      (b, k) => b.value < 0 === value < 0 && Math.abs(center(k) - x) < reach,
    );
    const h = Math.max(3, ...near.map((b) => Math.abs(b.value) * scale));
    return value < 0 ? zeroY + h + 15 : zeroY - h - 7;
  }

  function select(e: MouseEvent) {
    const rect = (e.currentTarget as HTMLElement).getBoundingClientRect();
    const i = Math.floor(((e.clientX - rect.left) / rect.width) * bars.length);
    onselect(Math.min(Math.max(i, 0), bars.length - 1));
  }
</script>

<!-- Touching a bar is an extra: the description holds every amount, and the curve page has a keyboard slider. -->
<!-- svelte-ignore a11y_no_static_element_interactions, a11y_click_events_have_key_events -->
<div class="bars" bind:clientWidth={measured} onclick={select}>
  <svg viewBox="0 0 {width} {height}" width="100%" {height} role="img" aria-label={label}>
    {#each bars as b, i (i)}
      <path
        class="bar"
        class:dim={selected !== undefined && selected !== i}
        d={barPath(i, b.value)}
        fill={b.value < 0
          ? 'var(--coral)'
          : i === highlight
            ? 'var(--yellow)'
            : 'var(--violet-light)'}
        stroke="var(--ink)"
        stroke-width="2"
        stroke-dasharray={estimate ? '4 3' : undefined}
      />
      <text
        class="letter"
        class:on={selected === i}
        x={center(i)}
        y={height - 5}
        text-anchor="middle"
      >
        {b.letter}
      </text>
    {/each}
    <line x1="0" y1={zeroY} x2={width} y2={zeroY} stroke="var(--ink)" stroke-width="2" />
    {#each labelled as i (i)}
      {@const b = bars[i]!}
      <text class="amount" x={textX(i, b.amount)} y={textY(i)} text-anchor="middle">
        {b.amount}
      </text>
    {/each}
  </svg>
</div>

<style>
  .bars {
    cursor: pointer;
    -webkit-tap-highlight-color: transparent;
  }
  svg {
    display: block;
  }
  .dim {
    opacity: 0.45;
  }
  .letter {
    font-size: 11px;
    font-weight: 500;
    fill: var(--text-secondary);
  }
  .letter.on {
    font-weight: 700;
    fill: var(--ink);
  }
  .amount {
    font-size: 12px;
    font-weight: 700;
    fill: var(--ink);
  }
  /* First display: the bars fade in. Without motion, nothing changes. */
  @media (prefers-reduced-motion: no-preference) {
    .bar {
      transition: opacity 150ms;
      animation: appear 400ms ease-out;
    }
    @keyframes appear {
      from {
        opacity: 0;
      }
    }
  }
</style>
