import { shake } from './burst';
import { cue, unlockAudio } from './feedback.svelte';
import type { CueName } from './sound';

/**
 * Feedback for the whole app from one place: every tap gets its sound by what it is (tab, switch, choice, primary
 * action, plain button), and a field that turns invalid shakes. Screens only add the moments that are theirs
 * (a saved balance, a closed month, a verdict). An element opts out with `data-cue="none"`, or picks another sound
 * with `data-cue="<name>"` (the nearest ancestor with the attribute wins).
 */
const CUE_NAMES: ReadonlySet<string> = new Set<CueName>([
  'tap',
  'press',
  'tab',
  'key',
  'back',
  'select',
  'switchOn',
  'switchOff',
  'sheetOpen',
  'sheetClose',
  'saved',
  'coin',
  'success',
  'fanfare',
  'delete',
  'error',
  'verdictYes',
  'verdictTight',
  'verdictNo',
  'unlock',
  'scrub',
]);

function tapCue(el: Element): { name: CueName; n?: number } | undefined {
  const override = el.closest('[data-cue]')?.getAttribute('data-cue');
  if (override === 'none') return undefined;
  if (override && CUE_NAMES.has(override)) return { name: override as CueName };
  if (el.closest('nav')) {
    const nav = el.closest('nav')!;
    const index = [...nav.querySelectorAll('button')].indexOf(el as HTMLButtonElement);
    return { name: 'tab', n: Math.max(0, index) };
  }
  if (el.matches('[role=radio], [role=tab], [aria-pressed]') || el.closest('[role=radiogroup]'))
    return { name: 'select' };
  if (el.matches('.btn.primary')) return { name: 'press' };
  if (el.matches('.btn.link, .btn.chip, .btn.dashed')) return { name: 'tap' };
  return { name: 'tap' };
}

export function installFeedback(root: Document = document): () => void {
  const unlock = () => unlockAudio();

  const onClick = (event: Event) => {
    const target = event.target;
    if (!(target instanceof Element)) return;
    const control = target.closest<HTMLElement>(
      'button, [role=switch], [role=radio], [role=tab], a[href], input[type=checkbox], input[type=radio], summary',
    );
    if (!control || control.matches(':disabled, [aria-disabled=true]')) return;

    if (control.matches('[role=switch], input[type=checkbox]')) {
      // The switch changes after the click (a controlled one may refuse): sound the result, not the attempt.
      const read = () =>
        control instanceof HTMLInputElement
          ? control.checked
          : control.getAttribute('aria-checked') === 'true';
      const before = read();
      requestAnimationFrame(() => {
        const after = read();
        if (after !== before) cue(after ? 'switchOn' : 'switchOff');
      });
      return;
    }
    const hit = tapCue(control);
    if (hit) cue(hit.name, hit.n);
  };

  const onInvalid = (records: MutationRecord[]) => {
    for (const r of records) {
      const el = r.target as Element;
      if (el.getAttribute('aria-invalid') === 'true' && r.oldValue !== 'true') {
        shake(el);
        cue('error');
      }
    }
  };
  const observer = new MutationObserver(onInvalid);
  observer.observe(root.body, {
    subtree: true,
    attributes: true,
    attributeFilter: ['aria-invalid'],
    attributeOldValue: true,
  });

  root.addEventListener('pointerdown', unlock, { capture: true, passive: true });
  root.addEventListener('keydown', unlock, { capture: true, passive: true });
  root.addEventListener('click', onClick, { capture: true, passive: true });
  return () => {
    observer.disconnect();
    root.removeEventListener('pointerdown', unlock, { capture: true });
    root.removeEventListener('keydown', unlock, { capture: true });
    root.removeEventListener('click', onClick, { capture: true });
  };
}
