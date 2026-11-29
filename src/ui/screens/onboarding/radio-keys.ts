/**
 * Keyboard support of a radio group (role="radiogroup" with role="radio" buttons): the arrow keys move the selection
 * (and the focus) to the next or previous radio, wrapping around. The radios keep a roving tabindex in their markup
 * (0 on the checked one, -1 on the others), so Tab enters and leaves the group once.
 */
const FORWARD = new Set(['ArrowDown', 'ArrowRight']);
const BACKWARD = new Set(['ArrowUp', 'ArrowLeft']);

/** The index reached from `current` by `key` among `count` radios, or undefined for any other key. */
export function nextRadioIndex(key: string, current: number, count: number): number | undefined {
  if (count <= 0) return undefined;
  if (FORWARD.has(key)) return (current + 1) % count;
  if (BACKWARD.has(key)) return (current - 1 + count) % count;
  return undefined;
}

/** Svelte action for the radiogroup element. Selecting a radio is a click on it, so the group's handlers run. */
export function radioKeys(node: HTMLElement): { destroy(): void } {
  function onkeydown(event: KeyboardEvent) {
    const radios = [...node.querySelectorAll<HTMLElement>('[role="radio"]')];
    const current = radios.findIndex((r) => r === document.activeElement);
    const next = nextRadioIndex(event.key, current < 0 ? 0 : current, radios.length);
    if (next === undefined) return;
    event.preventDefault();
    radios[next]!.focus();
    radios[next]!.click();
  }
  node.addEventListener('keydown', onkeydown);
  return { destroy: () => node.removeEventListener('keydown', onkeydown) };
}
