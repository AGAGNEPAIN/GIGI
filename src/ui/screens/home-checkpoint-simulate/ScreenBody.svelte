<script lang="ts">
  import type { Snippet } from 'svelte';
  interface Props {
    /** Space between blocks, in rem (the mockups use 0.5 to 1.125). */
    gap?: number;
    children: Snippet;
  }
  let { gap = 0.75, children }: Props = $props();
</script>

<!-- The main landmark of a screen: ScreenFrame provides the layout, this gives the content its region and rhythm. -->
<main style:gap="{gap}rem">{@render children()}</main>

<style>
  main {
    flex: 1;
    min-width: 0;
    display: flex;
    flex-direction: column;
  }
</style>
