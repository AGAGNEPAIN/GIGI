<script lang="ts">
  import { Button, Sheet } from '../../components';
  import { getApp } from '../../app/app.svelte';
  import { router } from '../../app/router.svelte';
  import { t } from '../../i18n/index.svelte';
  import PinVerify from './PinVerify.svelte';

  /**
   * The lock screen. The Shell renders it instead of every route while the lock is set and this session has not
   * passed it, so nothing of the app is in the page (or focusable) behind it, and the URL stays where it was.
   */
  const app = getApp();
  const lock = app.native.lock;

  let biometricFailed = $state(false);
  let biometricBusy = $state(false);
  let sheet = $state(false);
  let erasing = $state(false);
  let eraseFailed = $state(false);

  const biometric = $derived(app.settings.lock?.kind === 'biometric');

  async function useBiometric(): Promise<void> {
    if (biometricBusy) return;
    biometricBusy = true;
    biometricFailed = false;
    const ok = await lock.unlock();
    biometricBusy = false;
    if (ok) app.unlock();
    else biometricFailed = true;
  }

  /** The only recovery: erase this device's data (then restore a backup). */
  async function erase(): Promise<void> {
    if (erasing) return;
    erasing = true;
    eraseFailed = false;
    // The erased budget must not flash on screen when the lock disappears: the start screen is already the route.
    const before = router.path;
    router.replace('/start');
    try {
      await app.deleteEverything();
    } catch {
      router.replace(before);
      eraseFailed = true;
      erasing = false;
      return;
    }
    // The settings went with the data, so the lock is gone too (this screen disappears by itself).
    try {
      await app.native.notifications.cancelReminder();
    } catch {
      // the data is gone; a leftover is only the remembered reminder
    }
    erasing = false;
    sheet = false;
  }
</script>

<PinVerify
  screen="LockGate"
  title={t('lock.gate.title')}
  lead={t('lock.gate.lead')}
  notice={biometricFailed ? t('lock.biometric.failed') : undefined}
  onverified={() => {
    biometricFailed = false;
    app.unlock();
  }}
>
  {#if biometric}
    <Button variant="secondary" size="md" disabled={biometricBusy} onclick={useBiometric}>
      {t('lock.biometric.use')}
    </Button>
  {/if}
  <Button variant="link" size="md" onclick={() => (sheet = true)}>{t('lock.forgot')}</Button>
</PinVerify>

<Sheet
  open={sheet}
  title={t('lock.forgot.title')}
  closeLabel={t('common.close')}
  onclose={() => (sheet = false)}
>
  <p class="body">{t('lock.forgot.body')}</p>
  {#if eraseFailed}<p class="body" role="alert">{t('lock.forgot.failed')}</p>{/if}
  <button type="button" class="confirm" data-cue="delete" disabled={erasing} onclick={erase}>
    {t('lock.forgot.confirm')}
  </button>
  <Button variant="link" onclick={() => (sheet = false)}>{t('common.cancel')}</Button>
</Sheet>

<style>
  .body {
    margin: 0;
    font-size: 0.9375rem;
    font-weight: 500;
    line-height: 1.4;
    color: var(--text-secondary);
  }
  .confirm {
    min-height: 3.375rem;
    border: var(--border);
    border-radius: 1rem;
    background: var(--coral);
    color: var(--on-accent);
    box-shadow: var(--shadow-4);
    font-family: inherit;
    font-size: 1.0625rem;
    font-weight: 700;
    cursor: pointer;
  }
</style>
