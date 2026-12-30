<script lang="ts">
  import { getApp } from './app.svelte';
  import { router } from './router.svelte';
  import { findRoute } from './routes';
  import { PATHS } from './paths';
  import { t } from '../i18n/index.svelte';
  import PwaManager from './PwaManager.svelte';
  import LockGate from '../screens/lock/LockGate.svelte';
  import { autoLock } from './auto-lock';

  const app = getApp();
  const route = $derived(findRoute(router.path));
  const Screen = $derived(route?.component);

  // The app locks again when it comes back after being hidden for a while.
  $effect(() => autoLock(app));

  // First launch (no budget) goes to the sign-in screen, a draft to where it can be resumed, a stored budget home.
  $effect(() => {
    if (app.status !== 'ready' || app.locked) return;
    if (router.path === '/' || router.path === '')
      router.replace(app.hasBudget ? PATHS.home : app.draft ? PATHS.welcome : PATHS.signIn);
  });
</script>

<PwaManager />
{#if app.status === 'loading'}
  <main data-screen="Loading" aria-busy="true"></main>
{:else if app.locked}
  <LockGate />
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
