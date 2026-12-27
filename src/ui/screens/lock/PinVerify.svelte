<script lang="ts">
  import { onMount, type Snippet } from 'svelte';
  import { getApp } from '../../app/app.svelte';
  import { t, tp } from '../../i18n/index.svelte';
  import { cue } from '../../feedback';
  import { FREE_ATTEMPTS, remainingLockoutMs } from '../../../device/lock-core';
  import PinPad from './PinPad.svelte';
  import { delayParts, failureMessage } from './view-model';

  /**
   * Asks for the current PIN and checks it with the lock service (which counts the failures and applies the delays).
   * The delay comes from the stored record, so it survives a reload; a clock ticks once a second while it runs.
   */
  interface Props {
    screen: string;
    title: string;
    lead?: string;
    backLabel?: string;
    onback?: () => void;
    /** Shown when there is no error to show (e.g. "the biometrics did not work"). */
    notice?: string;
    onverified: () => void | Promise<void>;
    children?: Snippet;
  }
  let { screen, title, lead, backLabel, onback, notice, onverified, children }: Props = $props();

  const app = getApp();
  let message = $state<{ key: string; count?: number } | undefined>(undefined);
  let now = $state(Date.now());

  const remaining = $derived(app.settings.lock ? remainingLockoutMs(app.settings.lock, now) : 0);
  onMount(() => {
    const timer = setInterval(() => (now = Date.now()), 1000);
    return () => clearInterval(timer);
  });

  const status = $derived.by(() => {
    if (remaining > 0) return t('lock.error.wait');
    // The delay is over: its message goes away, the previous wrong-PIN message stays until the next try.
    if (message?.key === 'lock.error.wait') return undefined;
    if (message?.count !== undefined) return tp(message.key, message.count);
    if (message) return t(message.key);
    return notice;
  });
  const countdown = $derived.by(() => {
    if (remaining <= 0) return undefined;
    const { key, count } = delayParts(remaining);
    return t('lock.error.waitFor', { time: t(key, { count }) });
  });

  async function submit(pin: string): Promise<boolean> {
    now = Date.now();
    const check = await app.device.lock.verifyPin(pin);
    now = Date.now();
    if (check.ok) {
      message = undefined;
      cue('unlock');
      await onverified();
      return true;
    }
    cue('error');
    message = failureMessage(check, FREE_ATTEMPTS);
    return false;
  }
</script>

<PinPad
  {screen}
  {title}
  {lead}
  {status}
  {countdown}
  {backLabel}
  {onback}
  disabled={remaining > 0}
  onsubmit={submit}
>
  {#if children}{@render children()}{/if}
</PinPad>
