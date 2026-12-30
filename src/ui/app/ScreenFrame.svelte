<script lang="ts">
  import type { Snippet } from 'svelte';
  import { TabBar } from '../components';
  import { t } from '../i18n/index.svelte';
  import InstallInvite from './InstallInvite.svelte';
  import { router } from './router.svelte';
  import { SCREEN_TABS, TAB_PATHS, type TabId } from './paths';

  interface Props {
    /** The `data-screen` name, as in flow-map.ts (the navigation test looks for it). */
    screen: string;
    /** Shows the bottom tab bar with this tab marked as current (SCREEN_TABS wins for the screens it lists). */
    tab?: TabId;
    /** Extra state exposed for tests, e.g. the verdict ("yes" / "tight" / "no"). */
    state?: string;
    /** Space between the blocks of the content, in rem (the mockups use 0.5 to 1.125). */
    gap?: number;
    /** Space above the content, in rem (the mockups use 0.625 to 1.5; default 1.375). */
    top?: number;
    children: Snippet;
    /** Content pinned under the scrolling area (primary button, totals). */
    footer?: Snippet;
  }
  let { screen, tab, state, gap = 0.75, top = 1.375, children, footer }: Props = $props();

  /** The screens where nobody is in the middle of something: they may invite to install the app. */
  const INVITING = ['SignIn', 'Welcome', 'Home', 'Table', 'Simulate'];
  const currentTab = $derived(SCREEN_TABS[screen] ?? tab);
  const tabs = $derived([
    { id: 'home' as const, label: t('nav.home'), icon: 'home' as const },
    { id: 'table' as const, label: t('nav.table'), icon: 'table' as const },
    { id: 'simulate' as const, label: t('nav.simulate'), icon: 'help' as const },
    { id: 'settings' as const, label: t('nav.settings'), icon: 'sliders' as const },
  ]);
</script>

<div class="frame" data-screen={screen} data-state={state}>
  <main>
    <div class="content" style:gap="{gap}rem" style:padding-top="{top}rem">
      {#if INVITING.includes(screen)}<InstallInvite spaced={gap === 0} />{/if}
      {@render children()}
    </div>
    {#if footer}<div class="footer">{@render footer()}</div>{/if}
  </main>
  {#if currentTab}
    <TabBar
      label={t('nav.label')}
      {tabs}
      current={currentTab}
      onselect={(id) => router.go(TAB_PATHS[id])}
    />
  {/if}
</div>

<style>
  /* The mockups are 844 px tall: the tab bar is pinned at the bottom of the viewport, the page scrolls above it. */
  .frame {
    height: 100dvh;
    display: flex;
    flex-direction: column;
    background: var(--bg);
    color: var(--ink);
    font-family: var(--font-body);
    font-variant-numeric: tabular-nums;
  }
  main {
    flex: 1;
    min-height: 0;
    min-width: 0;
    display: flex;
    flex-direction: column;
  }
  .content {
    flex: 1;
    min-height: 0;
    display: flex;
    flex-direction: column;
    padding: 1.375rem 1.125rem 0;
    overflow-y: auto;
    overscroll-behavior: contain;
  }
  .content > :global(*) {
    flex-shrink: 0;
  }
  /* A screen eases in (the tab bar stays put). Without motion, nothing changes. */
  @media (prefers-reduced-motion: no-preference) {
    .content {
      animation: screen-in 160ms ease-out;
    }
    /* The blocks of a screen settle one after the other, top to bottom (first nine; the rest come with the last). */
    .content > :global(*) {
      animation: block-in 420ms cubic-bezier(0.2, 0.9, 0.3, 1.15) backwards;
    }
    .content > :global(:nth-child(2)) {
      animation-delay: 45ms;
    }
    .content > :global(:nth-child(3)) {
      animation-delay: 90ms;
    }
    .content > :global(:nth-child(4)) {
      animation-delay: 135ms;
    }
    .content > :global(:nth-child(5)) {
      animation-delay: 180ms;
    }
    .content > :global(:nth-child(6)) {
      animation-delay: 225ms;
    }
    .content > :global(:nth-child(7)) {
      animation-delay: 270ms;
    }
    .content > :global(:nth-child(n + 8)) {
      animation-delay: 315ms;
    }
  }
  .footer {
    flex: none;
    padding: 0.75rem 1.125rem 0.75rem;
  }
</style>
