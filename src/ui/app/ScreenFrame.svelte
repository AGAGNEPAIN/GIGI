<script lang="ts">
  import type { Snippet } from 'svelte';
  import { TabBar } from '../components';
  import { t } from '../i18n/index.svelte';
  import { router } from './router.svelte';
  import { TAB_PATHS, type TabId } from './paths';

  interface Props {
    /** The `data-screen` name, as in flow-map.ts (the navigation test looks for it). */
    screen: string;
    /** Shows the bottom tab bar with this tab marked as current. */
    tab?: TabId;
    /** Extra state exposed for tests, e.g. the verdict ("yes" / "tight" / "no"). */
    state?: string;
    children: Snippet;
    /** Content pinned under the scrolling area (primary button, totals). */
    footer?: Snippet;
  }
  let { screen, tab, state, children, footer }: Props = $props();

  const tabs = $derived([
    { id: 'home' as const, label: t('nav.home'), icon: 'home' as const },
    { id: 'table' as const, label: t('nav.table'), icon: 'table' as const },
    { id: 'simulate' as const, label: t('nav.simulate'), icon: 'help' as const },
    { id: 'settings' as const, label: t('nav.settings'), icon: 'sliders' as const },
  ]);
</script>

<div class="frame" data-screen={screen} data-state={state}>
  <div class="content">{@render children()}</div>
  {#if footer}<div class="footer">{@render footer()}</div>{/if}
  {#if tab}
    <TabBar
      label={t('nav.label')}
      {tabs}
      current={tab}
      onselect={(id) => router.go(TAB_PATHS[id])}
    />
  {/if}
</div>

<style>
  .frame {
    min-height: 100dvh;
    display: flex;
    flex-direction: column;
    background: var(--bg);
    color: var(--ink);
    font-family: var(--font-body);
    font-variant-numeric: tabular-nums;
  }
  .content {
    flex: 1;
    min-height: 0;
    display: flex;
    flex-direction: column;
    gap: 0.75rem;
    padding: 1.375rem 1.125rem 0;
  }
  .footer {
    padding: 0.75rem 1.125rem 0.75rem;
  }
</style>
