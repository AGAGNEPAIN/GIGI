<script lang="ts">
  import type { Snippet } from 'svelte';
  import './local-tokens.css';
  import ScreenFrame from '../../../app/ScreenFrame.svelte';
  import type { TabId } from '../../../app/paths';

  interface Props {
    screen: string;
    tab?: TabId;
    state?: string;
    children: Snippet;
    gap?: number;
    top?: number;
    footer?: Snippet;
  }
  let { screen, tab, state, gap = 0.875, top = 0.75, children, footer }: Props = $props();
</script>

<!-- The shared frame (it renders the page's main landmark). -->
<ScreenFrame {screen} {tab} {state} {gap} {top} {footer}>{@render children()}</ScreenFrame>
