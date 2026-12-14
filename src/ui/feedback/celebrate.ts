/** A celebration that starts on the next screen (the one an action navigates to). Taken once. */
let pending: 'welcome' | undefined;

export function queueCelebration(kind: 'welcome'): void {
  pending = kind;
}

export function takeCelebration(): 'welcome' | undefined {
  const kind = pending;
  pending = undefined;
  return kind;
}
