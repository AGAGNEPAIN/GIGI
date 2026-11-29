<script lang="ts">
  import { t } from '../i18n/index.svelte';
  import { pwa } from './pwa.svelte';
</script>

{#if pwa.warnAboutPersistence}
  <p data-testid="storage-warning">{t('pwa.storage.warning')}</p>
{/if}

<style>
  p {
    margin: 0;
    padding: 0 2px;
    font-size: 0.8125rem;
    font-weight: 500;
    line-height: 1.35;
    color: var(--text-secondary);
  }
</style>
