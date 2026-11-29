<script lang="ts">
  import { onMount } from 'svelte';
  import { Button, Icon } from '../../components';
  import { t } from '../../i18n/index.svelte';
  import { getApp } from '../../app/app.svelte';
  import type { LockSetup } from '../../../tauri/native';
  import PinPad from './PinPad.svelte';

  interface Props {
    screen: string;
    /**
     * 'none': PIN only. 'offer': a last step proposes biometrics when the device has them (skipped otherwise).
     * 'chosen': the user asked for biometrics: the step always shows, and says so when they are unavailable.
     */
    biometric: 'none' | 'offer' | 'chosen';
    /** Title of the first step (defaults to "Créer un code"). */
    title?: string;
    backLabel: string;
    onback: () => void;
    /** Receives the hashed PIN (never the clear one) and the credential id when biometrics were enabled. */
    oncomplete: (setup: LockSetup) => void | Promise<void>;
  }
  let { screen, biometric, title, backLabel, onback, oncomplete }: Props = $props();

  const lock = getApp().native.lock;
  type Step = 'enter' | 'confirm' | 'bio';
  let step = $state<Step>('enter');
  let first = '';
  let status = $state<string | undefined>(undefined);
  let pending = $state<LockSetup | undefined>(undefined);
  let available = $state<boolean | undefined>(undefined);
  let busy = $state(false);

  onMount(() => {
    if (biometric !== 'none') void lock.biometricAvailable().then((a) => (available = a));
    else available = false;
  });

  async function finish(setup: LockSetup): Promise<void> {
    busy = true;
    try {
      await oncomplete(setup);
    } catch {
      pending = undefined;
      step = 'enter';
      status = t('lock.setup.failed');
    } finally {
      busy = false;
    }
  }

  async function submit(pin: string): Promise<void> {
    if (step === 'enter') {
      first = pin;
      status = undefined;
      step = 'confirm';
      return;
    }
    const same = pin === first;
    first = '';
    if (!same) {
      status = t('lock.setup.mismatch');
      step = 'enter';
      return;
    }
    status = undefined;
    let record;
    try {
      record = await lock.createPin(pin);
    } catch {
      status = t('lock.setup.failed');
      step = 'enter';
      return;
    }
    if (biometric === 'none') return finish({ pin: record });
    // The device answer arrives after the PIN was hashed; wait for it so the step is decided once.
    available ??= await lock.biometricAvailable();
    if (!available && biometric === 'offer') return finish({ pin: record });
    pending = { pin: record };
    step = 'bio';
  }

  async function enableBiometric(): Promise<void> {
    if (!pending || busy) return;
    busy = true;
    // Cancelled or failed: no error, the PIN alone protects the app.
    const credentialId = await lock.registerBiometric();
    busy = false;
    await finish(credentialId ? { ...pending, credentialId } : pending);
  }
</script>

{#if step === 'bio' && pending}
  <div class="frame" data-screen={screen} data-step="bio">
    <main>
      <div class="content">
        <span class="chip"><Icon name="lock" size={28} stroke={2.4} /></span>
        <h1>{t('lock.bio.title')}</h1>
        <p class="lead">{available ? t('lock.bio.lead') : t('lock.bio.unavailable')}</p>
        <div class="actions">
          {#if available}
            <Button disabled={busy} onclick={enableBiometric}>{t('lock.bio.enable')}</Button>
            <Button variant="link" disabled={busy} onclick={() => finish(pending!)}>
              {t('lock.bio.later')}
            </Button>
          {:else}
            <Button disabled={busy} onclick={() => finish(pending!)}>
              {t('lock.bio.continue')}
            </Button>
          {/if}
        </div>
      </div>
    </main>
  </div>
{:else}
  {#key step}
    <PinPad
      {screen}
      title={step === 'enter' ? (title ?? t('lock.setup.title')) : t('lock.setup.confirmTitle')}
      lead={step === 'enter' ? t('lock.setup.lead') : t('lock.setup.confirmLead')}
      {status}
      disabled={busy}
      {backLabel}
      onback={step === 'confirm'
        ? () => {
            first = '';
            status = undefined;
            step = 'enter';
          }
        : onback}
      onsubmit={submit}
    >
      <p class="explain">{t('lock.explain')}</p>
    </PinPad>
  {/key}
{/if}

<style>
  .frame {
    height: 100dvh;
    background: var(--bg);
    color: var(--ink);
    font-family: var(--font-body);
  }
  main {
    height: 100%;
    display: flex;
    flex-direction: column;
  }
  .content {
    flex: 1;
    min-height: 0;
    overflow-y: auto;
    display: flex;
    flex-direction: column;
    align-items: center;
    justify-content: center;
    gap: 0.875rem;
    padding: 1.5rem 1.125rem;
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
  .lead,
  .explain {
    margin: 0;
    font-size: 0.9375rem;
    font-weight: 500;
    line-height: 1.4;
    color: var(--text-secondary);
    overflow-wrap: anywhere;
  }
  .explain {
    font-size: 0.8125rem;
  }
  .actions {
    width: 100%;
    display: flex;
    flex-direction: column;
    gap: 0.5rem;
  }
</style>
