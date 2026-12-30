<script lang="ts">
  import { onMount } from 'svelte';
  import { getApp } from '../../app/app.svelte';
  import { PATHS } from '../../app/paths';
  import { router } from '../../app/router.svelte';
  import ScreenFrame from '../../app/ScreenFrame.svelte';
  import { getSync } from '../../app/sync.svelte';
  import { Button } from '../../components';
  import { t } from '../../i18n/index.svelte';

  const app = getApp();
  const sync = getSync();

  let prepared = $state(false);
  let busy = $state(false);
  /** Message key of what went wrong. */
  let problem = $state<string | undefined>(undefined);

  // The budget found online opens at once; an account without one goes on to create it.
  $effect(() => {
    if (app.hasBudget) router.replace(PATHS.home);
    else if (sync.status === 'ready') router.replace(PATHS.welcome);
  });

  onMount(async () => {
    try {
      await sync.prepare();
    } catch {
      problem = 'sync.problem.offline';
    }
    // Even after a failure: the tap tries again.
    prepared = true;
  });

  async function signIn(): Promise<void> {
    if (busy) return;
    busy = true;
    problem = undefined;
    const failure = await sync.signIn();
    if (failure) problem = `sync.problem.${failure}`;
    // Signed in, but the budget did not come: starting a new one now would only create a conflict.
    else if (sync.status === 'offline') problem = 'sync.problem.offline';
    else if (sync.status === 'newer-version') problem = 'sync.explain.newer-version';
    else if (sync.status === 'error') problem = 'sync.problem.other';
    busy = false;
  }
</script>

<ScreenFrame screen="SignIn" top={4} gap={0}>
  <div class="wrap">
    <div class="logo" aria-hidden="true">
      <svg width="46" height="46" viewBox="0 0 44 44" fill="none">
        <path
          d="M5 30 L13 33 L16 12 L25 31 L29 10 L39 18"
          stroke="var(--yellow)"
          stroke-width="3.5"
          stroke-linecap="round"
          stroke-linejoin="round"
        />
      </svg>
    </div>
    <h1>
      {t('onboarding.welcome.title')} <span class="mark">{t('onboarding.welcome.mark')}</span>
    </h1>
    <p class="lead">{t('account.signIn.lead')}</p>

    <div class="actions">
      {#if problem}<p class="problem" role="alert">{t(problem)}</p>{/if}
      <Button disabled={!prepared || busy} onclick={signIn}>
        {t(prepared && !busy ? 'sync.signIn' : 'sync.signIn.wait')}
      </Button>
      {#if !sync.on}
        <Button variant="secondary" disabled={busy} onclick={() => router.go(PATHS.welcome)}>
          {t('account.signIn.without')}
        </Button>
        <p class="note">{t('account.signIn.withoutNote')}</p>
      {/if}
      <p class="note">{t('account.signIn.robots')}</p>
      <Button variant="link" onclick={() => router.go(PATHS.privacy)}>
        {t('account.privacy')}
      </Button>
    </div>
  </div>
</ScreenFrame>

<style>
  .wrap {
    flex: 1;
    display: flex;
    flex-direction: column;
    gap: 1.25rem;
    padding: 0 0.25rem;
  }
  .logo {
    width: 5rem;
    height: 5rem;
    border-radius: 1.5rem;
    background: var(--violet);
    border: var(--edge);
    box-sizing: border-box;
    display: flex;
    align-items: center;
    justify-content: center;
  }
  h1 {
    margin: 0;
    font-size: 2.5rem;
    line-height: 1.04;
    font-weight: 700;
    letter-spacing: -0.03em;
    overflow-wrap: anywhere;
  }
  .mark {
    background: var(--yellow);
    color: var(--on-accent);
    padding: 0 0.375rem;
    border-radius: 0.5rem;
  }
  p {
    margin: 0;
    font-weight: 500;
    line-height: 1.45;
  }
  .lead {
    font-size: 1.0625rem;
    color: var(--text-secondary);
  }
  .actions {
    margin-top: auto;
    padding-bottom: 1.5rem;
    display: flex;
    flex-direction: column;
    gap: 0.75rem;
  }
  .note {
    text-align: center;
    font-size: 0.875rem;
    color: var(--text-secondary);
  }
  .problem {
    background: var(--yellow);
    color: var(--on-accent);
    border: var(--edge);
    border-radius: 1rem;
    padding: 0.75rem 0.875rem;
    font-size: 0.875rem;
    font-weight: 600;
  }
</style>
