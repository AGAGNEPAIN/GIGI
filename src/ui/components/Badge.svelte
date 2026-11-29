<script lang="ts">
  import type { Snippet } from 'svelte';
  import Icon from './Icon.svelte';
  interface Props {
    /** ok: no risk; risk: a month below the threshold; neutral: plain pill. Icon and text always accompany the colour. */
    tone?: 'ok' | 'risk' | 'neutral';
    children: Snippet;
  }
  let { tone = 'neutral', children }: Props = $props();
</script>

<span class="badge {tone}">
  {#if tone === 'ok'}<Icon name="check" size={16} stroke={3} />{:else if tone === 'risk'}<Icon
      name="warning"
      size={16}
      stroke={2.6}
    />{/if}
  {@render children()}
</span>

<style>
  .badge {
    display: inline-flex;
    align-items: center;
    gap: 6px;
    border: 2px solid var(--border-color);
    border-radius: 999px;
    padding: 5px 12px 5px 8px;
    font-size: 0.8125rem;
    font-weight: 700;
    color: var(--on-accent);
  }
  .ok {
    background: var(--mint);
  }
  .risk {
    background: var(--coral);
  }
  .neutral {
    background: var(--card);
    color: var(--ink);
    padding: 4px 12px;
    font-weight: 600;
  }
</style>
