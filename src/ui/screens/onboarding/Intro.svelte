<script lang="ts">
  import ScreenFrame from '../../app/ScreenFrame.svelte';
  import { router } from '../../app/router.svelte';
  import { t } from '../../i18n/index.svelte';
  import Illustration from './Illustration.svelte';

  /** One component for the three welcome screens: the page comes from the route ("/onboarding/intro/2"). */
  const page = $derived((Number(router.path.slice(-1)) || 1) as 1 | 2 | 3);
  const path = (p: number) => `/onboarding/intro/${p}`;

  const next = () => router.go(page === 3 ? '/onboarding/language' : path(page + 1));
  const skip = () => router.go('/onboarding/language');
  const back = () => router.go(path(page - 1));
</script>

<ScreenFrame screen={`Intro${page}`} top={0} gap={0}>
  <div class="bar">
    {#if page > 1}
      <button type="button" class="text-button" onclick={back}>{t('common.back')}</button>
    {:else}<span></span>{/if}
    {#if page < 3}
      <button type="button" class="text-button" onclick={skip}>
        {t('onboarding.intro.skip')}
      </button>
    {/if}
  </div>

  <div class="body">
    <div class="art"><Illustration {page} /></div>

    <div class="text">
      <h1>
        {t(`onboarding.intro${page}.title`)}
        <span class="mark">{t(`onboarding.intro${page}.mark`)}</span>
      </h1>
      <p>{t(`onboarding.intro${page}.lead`)}</p>
    </div>
  </div>

  {#snippet footer()}
    <div class="foot">
      <div class="dots" role="img" aria-label={t('onboarding.intro.page', { n: page })}>
        {#each [1, 2, 3] as i (i)}<span class:on={i === page}></span>{/each}
      </div>
      <button type="button" class="next" onclick={next}>
        {page === 3 ? t('onboarding.intro3.start') : t('onboarding.intro.next')}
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
    justify-content: space-between;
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
  .dots {
    display: flex;
    justify-content: center;
    align-items: center;
    gap: 0.5rem;
  }
  .dots span {
    width: 0.625rem;
    height: 0.625rem;
    border-radius: 999px;
    border: 2px solid var(--border-color);
    background: var(--card);
    box-sizing: border-box;
    display: block;
  }
  .dots span.on {
    width: 1.625rem;
    background: var(--violet);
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
