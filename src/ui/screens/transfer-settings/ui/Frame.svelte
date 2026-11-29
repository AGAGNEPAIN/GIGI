<script lang="ts">
  import type { Snippet } from 'svelte';
  import ScreenFrame from '../../../app/ScreenFrame.svelte';
  import type { TabId } from '../../../app/paths';

  interface Props {
    screen: string;
    tab?: TabId;
    state?: string;
    children: Snippet;
    footer?: Snippet;
  }
  let { screen, tab, state, children, footer }: Props = $props();
</script>

<!-- The shared frame, with the screen content in a <main> landmark (the frame itself has none). -->
<ScreenFrame {screen} {tab} {state} {footer}>
  <main>{@render children()}</main>
</ScreenFrame>

<style>
  main {
    flex: 1;
    min-width: 0;
    display: flex;
    flex-direction: column;
    gap: 0.75rem;
  }
</style>
