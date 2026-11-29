<script lang="ts">
  import { Button, Card, SectionTitle } from '../components';
  import { t } from '../i18n/index.svelte';
  import { pwa } from './pwa.svelte';
</script>

{#if pwa.hint !== 'none'}
  <section data-testid="install-help" data-hint={pwa.hint}>
    <SectionTitle>{t('pwa.install.title')}</SectionTitle>
    <Card radius={20}>
      {#if pwa.hint === 'prompt'}
        <Button variant="secondary" size="md" onclick={() => pwa.install()}>
          {t('pwa.install.button')}
        </Button>
      {:else if pwa.hint === 'ios'}
        <p>
          {t('pwa.install.ios')}
          <svg
            class="share"
            width="18"
            height="18"
            viewBox="0 0 24 24"
            fill="none"
            stroke="currentColor"
            stroke-width="2.2"
            stroke-linecap="round"
            stroke-linejoin="round"
            role="img"
            aria-label={t('pwa.install.shareIcon')}
          >
            <path d="M12 15V3M8 7l4-4 4 4M6 11H5v10h14V11h-1" />
          </svg>
        </p>
      {:else}
        <p>{t('pwa.install.generic')}</p>
      {/if}
    </Card>
  </section>
{/if}

<style>
  section {
    display: flex;
    flex-direction: column;
    gap: 0.375rem;
  }
  p {
    margin: 0;
    font-size: 0.875rem;
    font-weight: 600;
    line-height: 1.4;
  }
  .share {
    vertical-align: -3px;
    margin-left: 0.25rem;
  }
</style>
