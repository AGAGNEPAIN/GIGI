<script lang="ts">
  import type { Snippet } from 'svelte';
  import { Icon, Keypad, ScreenHeader } from '../../components';
  import type { KeypadKey } from '../../components/Keypad.svelte';
  import { t } from '../../i18n/index.svelte';
  import { PIN_LENGTH } from '../../../device/lock-core';
  import { cue, shake } from '../../feedback';

  interface Props {
    /** The `data-screen` name of the screen. */
    screen: string;
    title: string;
    lead?: string;
    /** An error or warning, announced to screen readers. */
    status?: string;
    /** A running delay ("Réessayez dans 28 s"): not announced at every tick. */
    countdown?: string;
    /** Keys are ignored (a delay runs, or the app is busy). */
    disabled?: boolean;
    backLabel?: string;
    onback?: () => void;
    /** Receives the 4 digits; the entry is cleared once it has answered. Answering `false` means "wrong": the dots shake. */
    onsubmit: (pin: string) => void | boolean | Promise<void | boolean>;
    /** Extra content under the dots (biometric button, "Code oublié ?"). */
    children?: Snippet;
  }
  let {
    screen,
    title,
    lead,
    status,
    countdown,
    disabled = false,
    backLabel,
    onback,
    onsubmit,
    children,
  }: Props = $props();

  let digits = $state('');
  let busy = $state(false);
  let dotsEl: HTMLElement | undefined = $state();

  async function press(key: KeypadKey): Promise<void> {
    if (disabled || busy) return;
    if (key.type === 'backspace') {
      digits = digits.slice(0, -1);
      return;
    }
    if (key.type !== 'digit' || digits.length >= PIN_LENGTH) return;
    digits += key.digit;
    if (digits.length < PIN_LENGTH) return;
    busy = true;
    const entered = digits;
    try {
      const answer = await onsubmit(entered);
      if (answer === false && dotsEl) shake(dotsEl);
    } finally {
      // The clear PIN does not outlive its check.
      digits = '';
      busy = false;
    }
  }

  function onkeydown(e: KeyboardEvent): void {
    if (e.ctrlKey || e.metaKey || e.altKey) return;
    // A sheet is open over the pad ("Code oublié"): the keys belong to it.
    if (document.querySelector('dialog[open]')) return;
    if (/^\d$/.test(e.key)) {
      cue('key', Number(e.key));
      void press({ type: 'digit', digit: e.key });
    } else if (e.key === 'Backspace') {
      cue('back');
      void press({ type: 'backspace' });
    }
  }
</script>

<svelte:window {onkeydown} />

<div class="frame" data-screen={screen}>
  <main>
    <div class="top">
      {#if backLabel}<ScreenHeader {backLabel} {onback} />{/if}
    </div>
    <div class="content">
      <span class="chip"><Icon name="lock" size={28} stroke={2.4} /></span>
      <h1>{title}</h1>
      {#if lead}<p class="lead">{lead}</p>{/if}
      <div
        class="dots"
        bind:this={dotsEl}
        role="img"
        aria-label={t('lock.dots', { count: digits.length })}
      >
        {#each [0, 1, 2, 3] as i (i)}<span class="dot" class:on={i < digits.length}></span>{/each}
      </div>
      <p class="status" role="alert" class:shown={!!status}>
        {#if status}<Icon name="warning" size={18} stroke={2.6} />{status}{/if}
      </p>
      {#if countdown}<p class="count" role="timer">{countdown}</p>{/if}
      {#if children}<div class="extra">{@render children()}</div>{/if}
    </div>
    <Keypad backspaceLabel={t('lock.pad.backspace')} onpress={press} />
  </main>
</div>

<style>
  .frame {
    height: 100dvh;
    background: var(--bg);
    color: var(--ink);
    font-family: var(--font-body);
    font-variant-numeric: tabular-nums;
  }
  main {
    height: 100%;
    min-width: 0;
    display: flex;
    flex-direction: column;
  }
  .top {
    flex: none;
    padding: 0.5rem 0.5rem 0;
    min-height: 2.75rem;
  }
  .content {
    flex: 1;
    min-height: 0;
    overflow-y: auto;
    overscroll-behavior: contain;
    display: flex;
    flex-direction: column;
    align-items: center;
    gap: 0.75rem;
    padding: 0.75rem 1.125rem 1rem;
    text-align: center;
  }
  .content > :global(*) {
    flex-shrink: 0;
  }
  .chip {
    width: 4rem;
    height: 4rem;
    border-radius: 1.25rem;
    border: var(--border);
    background: var(--violet);
    color: var(--on-violet);
    box-shadow: var(--shadow-4);
    display: flex;
    align-items: center;
    justify-content: center;
  }
  h1 {
    margin: 0.25rem 0 0;
    font-family: var(--font-heading);
    font-size: 1.625rem;
    line-height: 2rem;
    font-weight: 700;
    letter-spacing: -0.02em;
    overflow-wrap: anywhere;
  }
  .lead {
    margin: 0;
    font-size: 0.9375rem;
    font-weight: 500;
    line-height: 1.4;
    color: var(--text-secondary);
    overflow-wrap: anywhere;
  }
  .dots {
    display: flex;
    gap: 1rem;
    padding: 0.5rem 0;
  }
  .dot {
    width: 1.125rem;
    height: 1.125rem;
    box-sizing: border-box;
    border-radius: 50%;
    border: var(--border);
    background: var(--card);
  }
  .dot.on {
    background: var(--violet);
  }
  @media (prefers-reduced-motion: no-preference) {
    .dot.on {
      animation: dot-pop 280ms cubic-bezier(0.3, 1.6, 0.5, 1);
    }
    @keyframes dot-pop {
      from {
        transform: scale(0.5);
      }
      60% {
        transform: scale(1.35);
      }
    }
  }
  .status {
    margin: 0;
    min-height: 2.5rem;
    max-width: 100%;
    box-sizing: border-box;
    display: flex;
    align-items: center;
    justify-content: center;
    gap: 0.5rem;
    font-size: 0.875rem;
    font-weight: 700;
    line-height: 1.35;
    border-radius: 1rem;
    overflow-wrap: anywhere;
  }
  .status.shown {
    background: var(--yellow);
    color: var(--on-accent);
    border: var(--border);
    padding: 0.5rem 0.875rem;
  }
  .status :global(svg) {
    flex: none;
  }
  .count {
    margin: 0;
    font-size: 0.9375rem;
    font-weight: 700;
  }
  .extra {
    display: flex;
    flex-direction: column;
    align-items: center;
    gap: 0.25rem;
    width: 100%;
  }
</style>
