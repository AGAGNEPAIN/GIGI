<script lang="ts">
  import { router } from './router.svelte';
  import { t } from '../i18n/index.svelte';
  import { FLOW_MAP } from './flow-map';
  const entry = $derived(
    Object.entries(FLOW_MAP).find(([, e]) => e.path.split('?')[0] === router.path),
  );
</script>

<main data-screen="Placeholder" data-placeholder-for={entry?.[1].screen}>
  <h1>{t('placeholder.title')}</h1>
  <p>{t('placeholder.body', { id: entry?.[0] ?? router.path })}</p>
</main>

<style>
  main {
    padding: 1.5rem 1.125rem;
  }
</style>
