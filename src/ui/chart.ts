export interface ChartLayout {
  /** x for the i-th of n points. */
  x: (i: number, n: number) => number;
  /** y for a balance. */
  y: (v: number) => number;
  /** y of the zero line. */
  zeroY: number;
  hasNegative: boolean;
}

export interface ChartOptions {
  width: number;
  height: number;
  /** Space kept above the highest point and below the lowest one (the zero line sits inside it when all values are positive). */
  padTop?: number;
  padBottom?: number;
}

/** Linear scale shared by all series; the domain always contains zero so the sign is readable. */
export function layoutChart(
  series: number[][],
  { width, height, padTop = 8, padBottom = 10 }: ChartOptions,
): ChartLayout {
  const all = series.flat();
  const min = Math.min(0, ...all);
  const max = Math.max(0, ...all);
  const span = max - min || 1;
  const inner = height - padTop - padBottom;
  const y = (v: number) => padTop + ((max - v) / span) * inner;
  return {
    x: (i, n) => (n <= 1 ? 0 : (i / (n - 1)) * width),
    y,
    zeroY: y(0),
    hasNegative: min < 0,
  };
}

const r = (n: number) => Math.round(n * 100) / 100;

/** SVG path of a series ("M x,y L x,y ..."). */
export function linePath(values: number[], l: ChartLayout): string {
  return values
    .map((v, i) => `${i === 0 ? 'M' : 'L'}${r(l.x(i, values.length))},${r(l.y(v))}`)
    .join(' ');
}

/** Closed path between the series and the zero line, for the filled area. */
export function areaPath(values: number[], l: ChartLayout): string {
  if (values.length === 0) return '';
  const n = values.length;
  return `${linePath(values, l)} L${r(l.x(n - 1, n))},${r(l.zeroY)} L${r(l.x(0, n))},${r(l.zeroY)} Z`;
}

/** Index of the lowest value (first one on ties). */
export function lowestIndex(values: number[]): number {
  let best = 0;
  values.forEach((v, i) => {
    if (v < values[best]!) best = i;
  });
  return best;
}
