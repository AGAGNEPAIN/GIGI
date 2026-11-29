<script lang="ts">
  import { getApp } from './app.svelte';
  import { router } from './router.svelte';
  import { findRoute } from './routes';
  import { PATHS } from './paths';
  import { t } from '../i18n/index.svelte';
  import PwaManager from './PwaManager.svelte';

  const app = getApp();
  const route = $derived(findRoute(router.path));
  const Screen = $derived(route?.component);

  // First launch (no budget) goes to the welcome screen; a stored budget goes home.
  $effect(() => {
    if (app.status !== 'ready') return;
    if (router.path === '/' || router.path === '')
      router.replace(app.hasBudget ? PATHS.home : PATHS.welcome);
  });
</script>

<PwaManager />
{#if app.status === 'loading'}
  <main data-screen="Loading" aria-busy="true"></main>
{:else if app.status === 'incompatible' || app.status === 'corrupt'}
  <main data-screen="StorageProblem" data-status={app.status}>
    <h1>
      {app.status === 'incompatible' ? t('shell.incompatible.title') : t('shell.corrupt.title')}
    </h1>
    <p>
      {app.status === 'incompatible'
        ? t('shell.incompatible.body', { version: app.foundVersion ?? 0 })
        : t('shell.corrupt.body')}
    </p>
  </main>
{:else if Screen}
  {#key router.path}
    <Screen />
  {/key}
{:else}
  <main data-screen="NotFound"><h1>{t('shell.notFound')}</h1></main>
{/if}

<style>
  main {
    padding: 1.5rem 1.125rem;
  }
</style>
