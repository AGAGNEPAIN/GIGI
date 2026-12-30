<script lang="ts">
  import { getApp } from '../../app/app.svelte';
  import { PATHS } from '../../app/paths';
  import { router } from '../../app/router.svelte';
  import ScreenFrame from '../../app/ScreenFrame.svelte';
  import { ScreenHeader } from '../../components';
  import { t } from '../../i18n/index.svelte';

  const app = getApp();
  const CONTACT = 'https://github.com/AGAGNEPAIN/GIGI/issues';
  const sections = [
    { title: 'without.title', texts: ['without.body'] },
    { title: 'with.title', texts: ['with.budget', 'with.identity', 'with.why'] },
    { title: 'who.title', texts: ['who.body'] },
    { title: 'howLong.title', texts: ['howLong.body'] },
    { title: 'rights.title', texts: ['rights.body'], contact: true },
    { title: 'site.title', texts: ['site.body'] },
  ];
</script>

<ScreenFrame screen="Privacy" top={0.75}>
  <ScreenHeader
    backLabel={t('common.back')}
    onback={() => router.go(app.hasBudget ? PATHS.settings : PATHS.signIn)}
  />
  <h1>{t('account.privacy.title')}</h1>
  {#each sections as section (section.title)}
    <section>
      <h2>{t(`account.privacy.${section.title}`)}</h2>
      {#each section.texts as text (text)}<p>{t(`account.privacy.${text}`)}</p>{/each}
      {#if section.contact}
        <a href={CONTACT} target="_blank" rel="noreferrer">{t('account.privacy.contact')}</a>
      {/if}
    </section>
  {/each}
</ScreenFrame>

<style>
  h1 {
    margin: 0;
    font-size: 1.75rem;
    font-weight: 700;
    letter-spacing: -0.02em;
  }
  section {
    display: flex;
    flex-direction: column;
    gap: 0.5rem;
    padding-bottom: 0.75rem;
  }
  h2 {
    margin: 0;
    font-size: 1.125rem;
  }
  p {
    margin: 0;
    font-size: 0.9375rem;
    font-weight: 500;
    line-height: 1.5;
  }
  a {
    min-height: var(--min-target);
    display: flex;
    align-items: center;
    color: var(--violet-text);
    font-weight: 700;
  }
</style>
