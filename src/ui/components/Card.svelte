<script lang="ts">
  import type { Snippet } from 'svelte';
  interface Props {
    tone?: 'white' | 'yellow' | 'coral' | 'mint' | 'violet-soft';
    shadow?: 0 | 3 | 4 | 5;
    radius?: number;
    padding?: string;
    element?: 'div' | 'section' | 'article';
    children: Snippet;
  }
  let {
    tone = 'white',
    shadow = 4,
    radius = 20,
    padding = '0.75rem 0.875rem',
    element = 'div',
    children,
  }: Props = $props();
</script>

<svelte:element
  this={element}
  class="card {tone}"
  style:border-radius="{radius / 16}rem"
  style:padding
  style:box-shadow={shadow ? `${shadow}px ${shadow}px 0 var(--ink)` : 'none'}
>
  {@render children()}
</svelte:element>

<style>
  .card {
    border: var(--border);
    color: var(--ink);
    min-width: 0;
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
