<script lang="ts">
  import { Icon } from '../components';
  import { t } from '../i18n/index.svelte';
  import { pwa } from './pwa.svelte';

  interface Props {
    /** Keeps its own distance from what follows, on a screen that puts no gap between its blocks. */
    spaced?: boolean;
  }
  let { spaced = false }: Props = $props();
</script>

{#if pwa.invite !== 'none'}
  <section
    class:spaced
    aria-label={t('pwa.install.title')}
    data-testid="install-invite"
    data-hint={pwa.invite}
  >
    <img src="./icon-192.png" alt="" width="40" height="40" />
    <p>
      <strong>{t('pwa.invite.title')}</strong>
      <span>{t(`pwa.invite.${pwa.invite}`)}</span>
    </p>
    {#if pwa.invite === 'prompt'}
      <button type="button" class="install" onclick={() => pwa.install()}>
        {t('pwa.install.button')}
      </button>
    {/if}
    <button
      type="button"
      class="later"
      aria-label={t('pwa.invite.later')}
      onclick={() => pwa.dismissInvite()}
    >
      <Icon name="cross" size={18} stroke={2.6} />
    </button>
  </section>
{/if}

<style>
  section {
    display: flex;
    align-items: center;
    gap: 0.625rem;
    padding: 0.5rem 0.25rem 0.5rem 0.75rem;
    background: var(--card);
    color: var(--ink);
    border: var(--border);
    border-radius: 1.125rem;
    box-shadow: var(--shadow-3);
  }
  .spaced {
    margin-bottom: 1rem;
  }
  img {
    flex: none;
    border-radius: 0.625rem;
  }
  p {
    flex: 1;
    min-width: 0;
    margin: 0;
    display: flex;
    flex-direction: column;
    line-height: 1.25;
  }
  strong {
    font-size: 0.9375rem;
  }
  span {
    font-size: 0.75rem;
    font-weight: 500;
    color: var(--text-secondary);
  }
  button {
    flex: none;
    min-width: 2.75rem;
    min-height: 2.75rem;
    font-family: inherit;
    cursor: pointer;
  }
  .install {
    padding: 0 0.75rem;
    background: var(--violet);
    color: var(--on-violet);
    border: var(--border);
    border-radius: 0.875rem;
    font-size: 0.875rem;
    font-weight: 700;
  }
  .later {
    display: inline-flex;
    align-items: center;
    justify-content: center;
    border: 0;
    background: transparent;
    color: var(--text-secondary);
  }
</style>
