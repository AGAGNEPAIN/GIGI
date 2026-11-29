import { monthOf, type CurvePoint } from '../../../engine';
import { formatDay, formatMonthShort } from '../../format-date';

/** `count` indices spread evenly over `length` points, first and last included (fewer when the series is short). */
export function evenIndices(length: number, count: number): number[] {
  if (length <= 0) return [];
  if (length === 1 || count <= 1) return [0];
  const n = Math.min(count, length);
  return Array.from({ length: n }, (_, i) => Math.round((i / (n - 1)) * (length - 1)));
}

/** Month abbreviations under a long curve: "nov.", "févr.", "mai", "août", "oct.". */
export function monthAxis(points: CurvePoint[], count = 5, locale = 'fr-FR'): string[] {
  return evenIndices(points.length, count).map((i) =>
    formatMonthShort(monthOf(points[i]!.date), locale),
  );
}

/** Day labels under a short curve: "20 nov.", "28 nov.", "5 déc.". */
export function dayAxis(points: CurvePoint[], count = 3, locale = 'fr-FR'): string[] {
  return evenIndices(points.length, count).map((i) => formatDay(points[i]!.date, locale));
}
