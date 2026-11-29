<script lang="ts">
  import { onMount } from 'svelte';
  import { Icon, Toggle } from '../../components';
  import { getApp } from '../../app/app.svelte';
  import { router } from '../../app/router.svelte';
  import { t } from '../../i18n/index.svelte';

  /**
   * The rows under the "Verrouillage" switch of the settings, shown while the lock is on: change the code, the
   * biometrics switch (when the device has them) and the honest explanation of what the lock does.
   */
  const app = getApp();
  const lock = app.native.lock;

  const on = $derived(app.settings.lock !== undefined);
  const biometricOn = $derived(app.settings.lock?.kind === 'biometric');
  let available = $state(false);
  let failed = $state(false);

  onMount(() => {
    void lock.biometricAvailable().then((a) => (available = a));
  });

  async function setBiometric(next: boolean): Promise<void> {
    failed = false;
    try {
      if (!next) return await lock.setBiometric(undefined);
      const id = await lock.registerBiometric();
      if (id) await lock.setBiometric(id);
      else failed = true;
    } catch {
      failed = true;
    }
  }
</script>

{#if on}
  <button type="button" class="row" onclick={() => router.go('/settings/lock/change')}>
    <span>{t('lock.settings.change')}</span>
    <Icon name="chevron" size={16} stroke={2.4} />
  </button>
  {#if available}
    <div class="toggle">
      <Toggle
        controlled
        label={t('lock.settings.biometric')}
        checked={biometricOn}
        onchange={setBiometric}
      />
    </div>
  {/if}
  {#if failed}<p class="note" role="alert">{t('lock.settings.bioFailed')}</p>{/if}
  <p class="note">{t('lock.explain')}</p>
{/if}

<style>
  .row {
    width: 100%;
    min-height: 3rem;
    border: 0;
    border-top: 2px solid var(--separator);
    background: transparent;
    color: inherit;
    display: flex;
    align-items: center;
    justify-content: space-between;
    gap: 0.5rem;
    padding: 0 1rem;
    font-family: inherit;
    font-size: 0.9375rem;
    font-weight: 600;
    text-align: left;
    cursor: pointer;
  }
  .toggle {
    padding: 0 1rem;
    border-top: 2px solid var(--separator);
  }
  .note {
    margin: 0;
    padding: 0.625rem 1rem 0.75rem;
    border-top: 2px solid var(--separator);
    font-size: 0.8125rem;
    font-weight: 500;
    line-height: 1.4;
    color: var(--text-secondary);
    overflow-wrap: anywhere;
  }
</style>
