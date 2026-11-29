<script lang="ts">
  import type { Snippet } from 'svelte';
  interface Props {
    /** Without the white band: the buttons sit directly on the page (the form screens of the mockups). */
    bare?: boolean;
    children: Snippet;
  }
  let { bare = false, children }: Props = $props();
</script>

<!-- The bar of the mockups: white band with a top border, pinned under the scrolling content. -->
<footer class="bar" class:bare>{@render children()}</footer>

<style>
  .bar {
    margin: -0.75rem -1.125rem;
    padding: 0.875rem 1.125rem 1.75rem;
    background: var(--card);
    border-top: var(--border);
    display: flex;
    flex-direction: column;
    gap: 0.625rem;
  }
  .bare {
    margin: 0;
    padding: 0 0 0.75rem;
    background: transparent;
    border-top: 0;
  }
</style>
