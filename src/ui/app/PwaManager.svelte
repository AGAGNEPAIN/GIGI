<script lang="ts">
  import { Banner } from '../components';
  import { t } from '../i18n/index.svelte';
  import { getApp } from './app.svelte';
  import { pwa } from './pwa.svelte';

  const app = getApp();

  // Asks the browser to keep the data once a budget is SAVED while the app runs (not merely loaded at start-up).
  let seen: unknown;
  let primed = false;
  $effect(() => {
    if (app.status !== 'ready') return;
    const data = app.data;
    if (!primed) {
      primed = true;
      seen = data;
      return;
    }
    if (data && data !== seen) {
      seen = data;
      void pwa.ensurePersistence();
    }
  });
</script>

{#if pwa.waitingWorker}
  <div class="update" role="status" data-testid="update-banner">
    <Banner tone="warning" actionLabel={t('pwa.update.action')} onaction={() => pwa.reload()}>
      {t('pwa.update.text')}
    </Banner>
  </div>
{/if}

<style>
  .update {
    position: fixed;
    z-index: 50;
    left: 0.75rem;
    right: 0.75rem;
    top: calc(env(safe-area-inset-top, 0px) + 0.5rem);
    box-shadow: 3px 3px 0 var(--ink);
    border-radius: 14px;
  }
</style>
