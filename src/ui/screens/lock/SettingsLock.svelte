<script lang="ts">
  import { getApp } from '../../app/app.svelte';
  import { router } from '../../app/router.svelte';
  import { t } from '../../i18n/index.svelte';
  import type { LockSetup } from '../../../tauri/native';
  import PinSetup from './PinSetup.svelte';
  import PinVerify from './PinVerify.svelte';

  const app = getApp();
  const lock = app.native.lock;
  const toSettings = () => router.go('/settings');
  /** The three lock screens reached from the settings (/settings/lock/:mode): create the code, change it, switch the lock off. */
  const mode = router.params.mode;
  // Unknown address: back to the settings.
  // Same for a change or a disable with no lock, and a setup over an existing lock (that one is changed, not replaced).
  if (
    (mode !== 'setup' && mode !== 'change' && mode !== 'disable') ||
    (mode === 'setup') !== (app.settings.lock === undefined)
  )
    router.replace('/settings');

  // "Changer le code": the new code is only asked once the old one was accepted.
  let verified = $state(false);

  async function created(setup: LockSetup): Promise<void> {
    // The user just chose the code: this session is open (before the lock exists, so the lock screen never flashes).
    app.unlock();
    await lock.enable(setup);
    toSettings();
  }
  async function replaced(setup: LockSetup): Promise<void> {
    await lock.replacePin(setup.pin);
    toSettings();
  }
  async function disabled(): Promise<void> {
    await lock.disable();
    toSettings();
  }
</script>

{#if mode === 'setup'}
  <PinSetup
    screen="LockSetup"
    biometric="offer"
    backLabel={t('common.cancel')}
    onback={toSettings}
    oncomplete={created}
  />
{:else if mode === 'change'}
  {#if verified}
    <PinSetup
      screen="LockChange"
      biometric="none"
      title={t('lock.change.newTitle')}
      backLabel={t('common.cancel')}
      onback={toSettings}
      oncomplete={replaced}
    />
  {:else}
    <PinVerify
      screen="LockChange"
      title={t('lock.change.currentTitle')}
      lead={t('lock.change.currentLead')}
      backLabel={t('common.cancel')}
      onback={toSettings}
      onverified={() => {
        verified = true;
      }}
    />
  {/if}
{:else if mode === 'disable'}
  <PinVerify
    screen="LockDisable"
    title={t('lock.disable.title')}
    lead={t('lock.disable.lead')}
    backLabel={t('common.cancel')}
    onback={toSettings}
    onverified={disabled}
  />
{/if}
