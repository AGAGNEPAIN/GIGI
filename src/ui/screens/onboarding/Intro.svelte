<script lang="ts">
  import ScreenFrame from '../../app/ScreenFrame.svelte';
  import { router } from '../../app/router.svelte';
  import { t } from '../../i18n/index.svelte';
  import Illustration from './Illustration.svelte';

  /** The welcome screen before the first question. */
  const start = () => router.go('/onboarding/balance');
</script>

<ScreenFrame screen="Intro1" top={0} gap={0}>
  <div class="bar">
    <button type="button" class="text-button" onclick={start}>{t('onboarding.intro.skip')}</button>
  </div>

  <div class="body">
    <div class="art"><Illustration /></div>

    <div class="text">
      <h1>
        {t('onboarding.intro1.title')}
        <span class="mark">{t('onboarding.intro1.mark')}</span>
      </h1>
      <p>{t('onboarding.intro1.lead')}</p>
    </div>
  </div>

  {#snippet footer()}
    <div class="foot">
      <button type="button" class="next" onclick={start}>
        {t('onboarding.intro.start')}
      </button>
    </div>
  {/snippet}
</ScreenFrame>

<style>
  .bar {
    margin: 0 -0.5rem;
    padding-top: 0.75rem;
    height: 3.5rem;
    box-sizing: border-box;
    display: flex;
    align-items: center;
    justify-content: flex-end;
  }
  .text-button {
    min-width: var(--min-target);
    min-height: var(--min-target);
    border: 0;
    background: transparent;
    color: var(--violet-text);
    font-family: inherit;
    font-size: 1rem;
    font-weight: 700;
    padding: 0 0.625rem;
    cursor: pointer;
  }
  .body {
    padding: 0.875rem 0.25rem 0;
    display: flex;
    flex-direction: column;
    gap: 1.375rem;
  }
  .art {
    background: var(--card);
    border: var(--border);
    border-radius: var(--radius-l);
    box-shadow: var(--shadow-5);
    padding: 1rem;
    height: 21.25rem;
    box-sizing: border-box;
    display: flex;
    align-items: center;
    justify-content: center;
    overflow: hidden;
  }
  .art :global(svg) {
    display: block;
  }
  .text {
    display: flex;
    flex-direction: column;
    gap: 0.625rem;
  }
  h1 {
    margin: 0;
    font-size: 2.25rem;
    line-height: 1.06;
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
    font-size: 1.0625rem;
    font-weight: 500;
    line-height: 1.45;
    color: var(--text-secondary);
  }
  .foot {
    margin: -0.75rem 0;
    padding: 0 0.25rem 2.25rem;
    display: flex;
    flex-direction: column;
    gap: 1.25rem;
  }
  .next {
    min-height: 3.375rem;
    border: var(--border);
    border-radius: 1rem;
    background: var(--violet);
    color: var(--on-violet);
    box-shadow: var(--shadow-4);
    font-family: inherit;
    font-size: 1.0625rem;
    font-weight: 700;
    cursor: pointer;
  }
</style>
