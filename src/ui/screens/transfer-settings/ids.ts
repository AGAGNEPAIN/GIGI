/** An id made from a label ("Prime annuelle" -> "prime-annuelle") that none of `taken` uses ("-2", "-3", ...). */
export function uniqueId(label: string, taken: string[], fallback: string): string {
  const base =
    label
      .normalize('NFD')
      .replace(/[̀-ͯ]/g, '')
      .toLowerCase()
      .replace(/[^a-z0-9]+/g, '-')
      .replace(/^-|-$/g, '') || fallback;
  if (!taken.includes(base)) return base;
  let n = 2;
  while (taken.includes(`${base}-${n}`)) n++;
  return `${base}-${n}`;
}
