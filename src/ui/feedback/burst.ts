/**
 * Confetti, the neo-brutalist way: flat squares and discs with the ink outline of the cards, in the app colours.
 * Pure Web Animations (no canvas, no dependency); nothing happens when the user asked for reduced motion.
 */
export interface BurstOptions {
  /** Where the burst comes from: an element (its centre) or a viewport point. */
  from: Element | { x: number; y: number };
  count?: number;
  /** Horizontal and vertical reach in px. */
  power?: number;
  /** Fraction of the circle the pieces fly into: 1 = all around, 0.5 = upwards fan. */
  spread?: number;
}

const COLORS = [
  'var(--yellow)',
  'var(--violet)',
  'var(--mint)',
  'var(--coral)',
  'var(--violet-light)',
];

export function motionAllowed(): boolean {
  return (
    typeof matchMedia === 'function' && !matchMedia('(prefers-reduced-motion: reduce)').matches
  );
}

function origin(from: BurstOptions['from']): { x: number; y: number } {
  if ('getBoundingClientRect' in from) {
    const r = from.getBoundingClientRect();
    return { x: r.left + r.width / 2, y: r.top + r.height / 2 };
  }
  return from;
}

function layer(): HTMLElement {
  let el = document.querySelector<HTMLElement>('[data-juice-layer]');
  if (!el) {
    el = document.createElement('div');
    el.setAttribute('data-juice-layer', '');
    el.setAttribute('aria-hidden', 'true');
    el.style.cssText =
      'position:fixed;inset:0;pointer-events:none;overflow:hidden;z-index:2147483000';
    document.body.append(el);
  }
  return el;
}

export function burst(options: BurstOptions): void {
  if (!motionAllowed()) return;
  const { x, y } = origin(options.from);
  const count = options.count ?? 22;
  const power = options.power ?? 150;
  const spread = options.spread ?? 1;
  const host = layer();
  for (let i = 0; i < count; i++) {
    const piece = document.createElement('span');
    const size = 10 + Math.random() * 8;
    const round = Math.random() < 0.35;
    piece.style.cssText = `position:absolute;left:${x}px;top:${y}px;width:${size}px;height:${size}px;margin:${-size / 2}px 0 0 ${-size / 2}px;background:${COLORS[i % COLORS.length]};border:2.5px solid #14121f;border-radius:${round ? '50%' : '2px'};will-change:transform,opacity`;
    host.append(piece);
    // Fan angle: all around, or an upwards cone for `spread` < 1.
    const angle =
      -Math.PI / 2 + (Math.random() - 0.5) * 2 * Math.PI * spread * (spread < 1 ? 0.5 : 1);
    const dist = power * (0.5 + Math.random() * 0.7);
    const dx = Math.cos(angle) * dist;
    const dy = Math.sin(angle) * dist;
    const fall = 70 + Math.random() * 90;
    const spin = (Math.random() - 0.5) * 720;
    const life = 900 + Math.random() * 500;
    const anim = piece.animate(
      [
        { transform: 'translate(0,0) rotate(0) scale(.2)', opacity: 1, offset: 0 },
        {
          transform: `translate(${dx * 0.7}px,${dy * 0.7}px) rotate(${spin * 0.5}deg) scale(1)`,
          opacity: 1,
          offset: 0.4,
        },
        {
          transform: `translate(${dx * 0.9}px,${dy * 0.9 + fall * 0.4}px) rotate(${spin * 0.8}deg) scale(1)`,
          opacity: 1,
          offset: 0.75,
        },
        {
          transform: `translate(${dx}px,${dy + fall}px) rotate(${spin}deg) scale(.9)`,
          opacity: 0,
          offset: 1,
        },
      ],
      { duration: life, easing: 'cubic-bezier(.2,.7,.4,1)', fill: 'forwards' },
    );
    anim.onfinish = () => piece.remove();
  }
}

/** Plays a Web Animation on an element, unless the user asked for reduced motion. */
export function wiggle(el: Element, frames: Keyframe[], options: KeyframeAnimationOptions): void {
  if (!motionAllowed() || typeof el.animate !== 'function') return;
  el.animate(frames, options);
}

/** A short horizontal shake: "no". */
export function shake(el: Element): void {
  wiggle(
    el,
    [
      { transform: 'translateX(0)' },
      { transform: 'translateX(-8px)' },
      { transform: 'translateX(7px)' },
      { transform: 'translateX(-5px)' },
      { transform: 'translateX(3px)' },
      { transform: 'translateX(0)' },
    ],
    { duration: 380, easing: 'ease-out' },
  );
}

/** A springy pop: "got it". */
export function pop(el: Element, from = 0.86): void {
  wiggle(
    el,
    [
      { transform: `scale(${from})` },
      { transform: 'scale(1.1)', offset: 0.55 },
      { transform: 'scale(1)' },
    ],
    { duration: 320, easing: 'cubic-bezier(.3,1.4,.5,1)' },
  );
}
