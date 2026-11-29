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
  /** Horizontal inset so markers at the first and last point are not clipped. */
  padX?: number;
}

/** Linear scale shared by all series; the domain always contains zero so the sign is readable. Non-finite values are ignored. */
export function layoutChart(
  series: number[][],
  { width, height, padTop = 8, padBottom = 10, padX = 0 }: ChartOptions,
): ChartLayout {
  const all = series.flat().filter(Number.isFinite);
  const min = Math.min(0, ...all);
  const max = Math.max(0, ...all);
  const span = max - min || 1;
  const inner = Math.max(1, height - padTop - padBottom);
  const y = (v: number) => padTop + ((max - v) / span) * inner;
  const usable = Math.max(0, width - 2 * padX);
  return {
    x: (i, n) => padX + (n <= 1 ? 0 : (i / (n - 1)) * usable),
    y,
    zeroY: y(0),
    hasNegative: min < 0,
  };
}

const r = (n: number) => Math.round(n * 100) / 100;

/** SVG path of a series ("M x,y L x,y ..."). A non-finite value breaks the line instead of producing NaN. */
export function linePath(values: number[], l: ChartLayout): string {
  let pen = false;
  const parts: string[] = [];
  values.forEach((v, i) => {
    if (!Number.isFinite(v)) {
      pen = false;
      return;
    }
    parts.push(`${pen ? 'L' : 'M'}${r(l.x(i, values.length))},${r(l.y(v))}`);
    pen = true;
  });
  return parts.join(' ');
}

/** Closed path between the series and the zero line, for the filled area. */
export function areaPath(values: number[], l: ChartLayout): string {
  const line = linePath(values, l);
  if (line === '' || values.some((v) => !Number.isFinite(v))) return '';
  const n = values.length;
  return `${line} L${r(l.x(n - 1, n))},${r(l.zeroY)} L${r(l.x(0, n))},${r(l.zeroY)} Z`;
}

/** Index of the lowest finite value (first one on ties); 0 for an empty series. */
export function lowestIndex(values: number[]): number {
  let best = -1;
  values.forEach((v, i) => {
    if (Number.isFinite(v) && (best < 0 || v < values[best]!)) best = i;
  });
  return Math.max(best, 0);
}
