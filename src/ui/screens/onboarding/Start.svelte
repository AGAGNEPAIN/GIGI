<script lang="ts">
  import ScreenFrame from '../../app/ScreenFrame.svelte';
  import { getApp } from '../../app/app.svelte';
  import { router } from '../../app/router.svelte';
  import SyncSheet from '../../app/SyncSheet.svelte';
  import { Icon, ProgressBar } from '../../components';
  import { formatDay } from '../../format-date';
  import { t } from '../../i18n/index.svelte';
  import { TOTAL_STEPS, sanitizeStep, stepNumber, stepPath } from './onboarding-state';
  import { getSession } from './session.svelte';
  import { doneSteps, splitStamp } from './view-model';

  const app = getApp();
  const session = getSession();

  // A draft means the user already started: offer to resume or start again. Without one, the three paths.
  const draft = $derived(app.draft);
  const step = $derived(sanitizeStep(draft?.step));
  const n = $derived(stepNumber(step) ?? 1);
  const when = $derived.by(() => {
    const raw = (draft?.state as { savedAt?: unknown } | undefined)?.savedAt;
    return typeof raw === 'string' ? splitStamp(raw) : undefined;
  });

  // A budget found online opens at once. (With a budget already here, this screen is only visited.)
  let syncing = $state(false);
  let searching = $state(false);
  $effect(() => {
    if (searching && app.hasBudget) router.go('/home');
  });

  async function startFromScratch() {
    await session.restart();
    router.go('/onboarding/intro/1');
  }
</script>

{#if draft}
  <ScreenFrame screen="ResumeDraft" state={step} top={4} gap={0}>
    <div class="wrap">
      <div class="top">
        <div class="logo history" aria-hidden="true">
          <svg
            width="42"
            height="42"
            viewBox="0 0 24 24"
            fill="none"
            stroke="currentColor"
            stroke-width="2.4"
            stroke-linecap="round"
            stroke-linejoin="round"
          >
            <path d="M4 12a8 8 0 108-8H8M8 4L5 7l3 3M12 8v4l3 2" />
          </svg>
        </div>
        <h1>
          {t('onboarding.resume.title')} <span class="mark">{t('onboarding.resume.mark')}</span>
        </h1>
        <p class="lead">{t('onboarding.resume.lead')}</p>
      </div>

      <section class="card" aria-label={t('onboarding.resume.progress')}>
        <div class="row">
          <span class="name">{t(`onboarding.stepName.${step}`)}</span>
          <span class="count">{t('onboarding.stepOf', { n, total: TOTAL_STEPS })}</span>
        </div>
        <ProgressBar label={t('onboarding.resume.progress')} value={n} max={TOTAL_STEPS} />
        <ul class="chips">
          {#each doneSteps(step) as done (done)}
            <li><Icon name="check" size={14} stroke={3} />{t(`onboarding.stepName.${done}`)}</li>
          {/each}
        </ul>
        {#if when}
          <p class="stamp">
            {t('onboarding.resume.lastEdit', {
              day: formatDay(when.day),
              hour: when.hour,
              minute: when.minute,
            })}
          </p>
        {/if}
      </section>

      <div class="actions">
        <button type="button" class="primary" onclick={() => router.go(stepPath(step))}>
          {t('onboarding.resume.continue', { n })}
        </button>
        <button type="button" class="secondary" onclick={() => void session.restart()}>
          {t('onboarding.resume.restart')}
        </button>
        <p class="note">{t('onboarding.resume.restartNote')}</p>
      </div>
    </div>
  </ScreenFrame>
{:else}
  <ScreenFrame screen="Welcome" top={4} gap={0}>
    <div class="wrap welcomewrap">
      <div class="top welcome">
        <div class="logo big" aria-hidden="true">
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
        <h1 class="big-title">
          {t('onboarding.welcome.title')} <span class="mark">{t('onboarding.welcome.mark')}</span>
        </h1>
        <p class="lead">{t('onboarding.welcome.lead')}</p>
      </div>

      <div class="paths">
        <button type="button" class="path violet" onclick={() => void startFromScratch()}>
          <Icon name="plus" size={26} stroke={2.4} />
          <span class="text">
            {t('onboarding.welcome.start')}<span class="sub">
              {t('onboarding.welcome.startSub')}
            </span>
          </span>
        </button>
        <button type="button" class="path" onclick={() => router.go('/import/file')}>
          <svg
            width="26"
            height="26"
            viewBox="0 0 24 24"
            fill="none"
            stroke="currentColor"
            stroke-width="2.2"
            stroke-linecap="round"
            stroke-linejoin="round"
            aria-hidden="true"
          >
            <path d="M12 15V4M8 8l4-4 4 4M5 15v4h14v-4" />
          </svg>
          <span class="text">
            {t('onboarding.welcome.import')}<span class="sub">
              {t('onboarding.welcome.importSub')}
            </span>
          </span>
        </button>
        <button type="button" class="path" onclick={() => router.go('/restore')}>
          <svg
            width="26"
            height="26"
            viewBox="0 0 24 24"
            fill="none"
            stroke="currentColor"
            stroke-width="2.2"
            stroke-linecap="round"
            stroke-linejoin="round"
            aria-hidden="true"
          >
            <path d="M4 12a8 8 0 108-8H8M8 4L5 7l3 3" />
          </svg>
          <span class="text">
            {t('onboarding.welcome.restore')}<span class="sub">
              {t('onboarding.welcome.restoreSub')}
            </span>
          </span>
        </button>
        {#if !app.hasBudget}
          <button
            type="button"
            class="online"
            onclick={() => {
              syncing = true;
              searching = true;
            }}
          >
            {t('sync.welcome')}
          </button>
        {/if}
      </div>

      <div class="privacy">
        <span class="pill">
          <Icon name="lock" size={16} stroke={2.6} />{t('onboarding.welcome.local')}
        </span>
        <p class="free">{t('onboarding.welcome.noAccount')}</p>
      </div>
    </div>
    <SyncSheet open={syncing} onclose={() => (syncing = false)} />
  </ScreenFrame>
{/if}

<style>
  /* The mockups pad the content by 22 px (the frame gives 18 px) and put the buttons at the bottom of the content. */
  .wrap {
    flex: 1;
    display: flex;
    flex-direction: column;
    gap: 1.375rem;
    padding: 0 0.25rem;
  }
  .welcomewrap {
    gap: 1.625rem;
  }
  .top {
    display: flex;
    flex-direction: column;
    gap: 1.25rem;
  }
  .top > p {
    margin-top: -0.625rem;
  }
  .logo {
    width: 5rem;
    height: 5rem;
    box-sizing: border-box;
    border-radius: 1.5rem;
    background: var(--violet);
    color: var(--yellow);
    border: var(--edge);
    display: flex;
    align-items: center;
    justify-content: center;
  }
  .logo.history {
    background: var(--yellow);
    color: var(--on-accent);
  }
  h1 {
    margin: 0;
    font-size: 2.375rem;
    line-height: 1.05;
    font-weight: 700;
    letter-spacing: -0.03em;
    overflow-wrap: anywhere;
  }
  .big-title {
    font-size: 2.5rem;
    line-height: 1.04;
  }
  .mark {
    background: var(--yellow);
    color: var(--on-accent);
    padding: 0 0.375rem;
    border-radius: 0.5rem;
  }
  .lead {
    margin: 0;
    font-size: 1.0625rem;
    font-weight: 500;
    line-height: 1.45;
    color: var(--text-secondary);
  }
  .paths {
    display: flex;
    flex-direction: column;
    gap: 0.75rem;
  }
  .path {
    min-height: 4.125rem;
    border: var(--edge);
    border-radius: 1.25rem;
    background: var(--card);
    color: var(--ink);
    display: flex;
    align-items: center;
    gap: 0.875rem;
    padding: 0 1.125rem;
    text-align: left;
    cursor: pointer;
    font-family: inherit;
    font-size: 1.125rem;
    font-weight: 700;
  }
  .path :global(svg) {
    flex: none;
    color: var(--violet-text);
  }
  .online {
    min-height: var(--min-target);
    border: 0;
    background: transparent;
    color: var(--violet-text);
    font-family: inherit;
    font-size: 1rem;
    font-weight: 700;
    cursor: pointer;
  }
  .path.violet {
    border: var(--outline);
    box-shadow: var(--shadow);
    background: var(--violet);
    color: var(--on-violet);
  }
  .path.violet :global(svg) {
    color: var(--on-violet);
  }
  .text {
    flex: 1;
    min-width: 0;
    overflow-wrap: anywhere;
  }
  .sub {
    display: block;
    font-size: 0.8125rem;
    font-weight: 500;
    color: var(--text-secondary);
  }
  .violet .sub {
    color: var(--on-violet);
    opacity: 0.92;
  }
  .privacy {
    margin-top: auto;
    padding-bottom: 2.25rem;
    display: flex;
    flex-direction: column;
    gap: 0.5rem;
  }
  .pill {
    align-self: flex-start;
    display: flex;
    align-items: center;
    gap: 0.5rem;
    background: var(--mint);
    color: var(--on-accent);
    border: var(--edge);
    border-radius: 999px;
    padding: 0.375rem 0.875rem 0.375rem 0.625rem;
    font-size: 0.8125rem;
    font-weight: 700;
  }
  .free {
    margin: 0;
    padding-left: 0.25rem;
    font-size: 0.875rem;
    font-weight: 500;
    color: var(--text-secondary);
  }
  .card {
    background: var(--card);
    border: var(--edge);
    border-radius: 1.375rem;
    padding: 0.875rem 1rem;
    display: flex;
    flex-direction: column;
    gap: 0.625rem;
  }
  .card :global([role='progressbar']) {
    height: 1rem;
  }
  .row {
    display: flex;
    align-items: baseline;
    justify-content: space-between;
    gap: 0.5rem;
  }
  .name {
    font-size: 1.125rem;
    font-weight: 700;
  }
  .count {
    font-size: 0.8125rem;
    font-weight: 600;
    color: var(--text-secondary);
    white-space: nowrap;
  }
  .chips {
    list-style: none;
    margin: 0;
    padding: 0;
    display: flex;
    flex-wrap: wrap;
    gap: 0.5rem;
  }
  .chips li {
    display: flex;
    align-items: center;
    gap: 0.25rem;
    background: var(--mint);
    color: var(--on-accent);
    border: var(--edge);
    border-radius: 999px;
    padding: 0.1875rem 0.625rem;
    font-size: 0.8125rem;
    font-weight: 700;
  }
  .stamp {
    margin: 0;
    font-size: 0.8125rem;
    font-weight: 500;
    color: var(--text-secondary);
  }
  .actions {
    margin-top: auto;
    padding-bottom: 2.25rem;
    display: flex;
    flex-direction: column;
    gap: 0.75rem;
  }
  .actions button {
    border: var(--border);
    border-radius: 1rem;
    font-family: inherit;
    font-weight: 700;
    cursor: pointer;
  }
  .actions .primary {
    border: var(--outline);
    min-height: 3.375rem;
    font-size: 1.0625rem;
    background: var(--violet);
    color: var(--on-violet);
    box-shadow: var(--shadow);
  }
  .secondary {
    min-height: 3rem;
    font-size: 1rem;
    background: var(--card);
    color: var(--ink);
  }
  .note {
    margin: 0;
    text-align: center;
    font-size: 0.8125rem;
    font-weight: 500;
    color: var(--text-secondary);
  }
</style>
