<script lang="ts">
  import type { Snippet } from 'svelte';
  import ScreenFrame from '../../app/ScreenFrame.svelte';
  import { Button, ProgressBar, ScreenHeader } from '../../components';
  import { t } from '../../i18n/index.svelte';
  import { OPTIONAL_STEPS, TOTAL_STEPS, stepNumber, type StepId } from './onboarding-state';
  import { getSession } from './session.svelte';

  interface Props {
    /** The `data-screen` name (see flow-map.ts). */
    screen: string;
    step: StepId;
    title: string;
    subtitle?: string;
    /** False while the answers of the step are missing or wrong: the continue button is off and `hint` says why. */
    canContinue?: boolean;
    hint?: string;
    /** Replaces the default "save the draft and go to the next step". */
    oncontinue?: () => void | Promise<void>;
    /** Replaces the default "go to the next step" of the skip button (optional steps). */
    onskip?: () => void | Promise<void>;
    /** Replaces the default "go to the previous step" of the back button (for example to keep a filled form). */
    onback?: () => void | Promise<void>;
    continueLabel?: string;
    /** Content pinned above the buttons (running totals). */
    summary?: Snippet;
    children: Snippet;
  }
  let {
    screen,
    step,
    title,
    subtitle,
    canContinue = true,
    hint,
    oncontinue,
    onskip,
    onback,
    continueLabel,
    summary,
    children,
  }: Props = $props();

  const session = getSession();
  $effect.pre(() => session.enter(step));
  const n = $derived(stepNumber(step) ?? 0);
  const skippable = $derived(OPTIONAL_STEPS.has(step));
  let busy = $state(false);

  async function proceed() {
    if (busy || !canContinue) return;
    busy = true;
    try {
      if (oncontinue) await oncontinue();
      else await session.next(step);
    } finally {
      busy = false;
    }
  }
</script>

<ScreenFrame {screen} state={canContinue ? 'ready' : 'incomplete'}>
  <main>
    <div class="head">
      <ScreenHeader
        backLabel={t('common.back')}
        onback={() => void (onback ? onback() : session.back(step))}
      >
        {#snippet right()}<span class="count">
            {t('onboarding.stepOf', { n, total: TOTAL_STEPS })}
          </span>{/snippet}
      </ScreenHeader>
      <div class="bar">
        <ProgressBar label={t('onboarding.progress')} value={n} max={TOTAL_STEPS} />
      </div>
    </div>

    <div class="title">
      <h1>{title}</h1>
      {#if subtitle}<p>{subtitle}</p>{/if}
    </div>

    {@render children()}
    <div class="end"></div>
  </main>

  {#snippet footer()}
    <footer class="foot">
      {#if summary}<div class="summary">{@render summary()}</div>{/if}
      {#if hint && !canContinue}<p class="hint" role="status">{hint}</p>{/if}
      <Button disabled={!canContinue || busy} onclick={() => void proceed()}>
        {continueLabel ?? t('common.continue')}
      </Button>
      {#if skippable}
        <Button variant="link" onclick={() => void (onskip ? onskip() : session.skip(step))}>
          {t('common.skipStep')}
        </Button>
      {/if}
      <p class="autosave">{t('common.autosaved')}</p>
    </footer>
  {/snippet}
</ScreenFrame>

<style>
  main {
    flex: 1;
    display: flex;
    flex-direction: column;
    gap: 0.75rem;
    min-width: 0;
  }
  .head {
    margin: -1.375rem -0.5rem 0;
    padding-top: 0.75rem;
    display: flex;
    flex-direction: column;
    gap: 0.5rem;
  }
  .count {
    display: inline-block;
    padding-right: 0.625rem;
    white-space: nowrap;
  }
  .bar {
    padding: 0 0.625rem;
  }
  .title {
    display: flex;
    flex-direction: column;
    gap: 0.375rem;
    padding-top: 0.5rem;
  }
  h1 {
    margin: 0;
    font-size: 2rem;
    line-height: 1.08;
    font-weight: 700;
    letter-spacing: -0.03em;
    overflow-wrap: anywhere;
  }
  .title p {
    margin: 0;
    font-size: 0.9375rem;
    font-weight: 500;
    line-height: 1.4;
    color: var(--text-secondary);
  }
  .end {
    height: 0.5rem;
    flex: none;
  }
  .foot {
    margin: -0.75rem -1.125rem;
    padding: 0.875rem 1.125rem 1.75rem;
    background: var(--card);
    border-top: var(--border);
    display: flex;
    flex-direction: column;
    gap: 0.75rem;
  }
  .summary {
    display: flex;
    align-items: center;
    justify-content: space-between;
    gap: 0.625rem;
  }
  .hint {
    margin: 0;
    font-size: 0.875rem;
    font-weight: 600;
    text-align: center;
  }
  .autosave {
    margin: -0.125rem 0 0;
    text-align: center;
    font-size: 0.8125rem;
    font-weight: 500;
    color: var(--text-secondary);
  }
  .foot :global(.btn.link) {
    align-self: center;
  }
</style>
