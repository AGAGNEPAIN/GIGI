<script lang="ts">
  import type { Snippet } from 'svelte';
  interface Props {
    tone?: 'white' | 'yellow' | 'coral' | 'mint' | 'violet-soft';
    /** The headline of the screen: outlined, on a hard shadow. One per screen at most. */
    raised?: boolean;
    radius?: number;
    padding?: string;
    element?: 'div' | 'section' | 'article';
    children: Snippet;
  }
  let {
    tone = 'white',
    raised = false,
    radius = 20,
    padding = '0.75rem 0.875rem',
    element = 'div',
    children,
  }: Props = $props();
</script>

<svelte:element
  this={element}
  class="card {tone}"
  class:raised
  style:border-radius="{radius / 16}rem"
  style:padding
>
  {@render children()}
</svelte:element>

<style>
  .card {
    border: var(--edge);
    color: var(--ink);
    min-width: 0;
  }
  .raised {
    border: var(--outline);
    box-shadow: var(--shadow);
  }
  .white {
    background: var(--card);
  }
  .yellow,
  .coral,
  .mint {
    --violet-text: #4b2fc9; /* violet text stays readable on accent colours in dark mode */
  }
  .yellow {
    background: var(--yellow);
    color: var(--on-accent);
  }
  .coral {
    background: var(--coral);
    color: var(--on-accent);
  }
  .mint {
    background: var(--mint);
    color: var(--on-accent);
  }
  .violet-soft {
    background: var(--surface-2);
  }
</style>
