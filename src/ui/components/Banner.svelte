<script lang="ts">
  import type { Snippet } from 'svelte';
  import Icon from './Icon.svelte';
  interface Props {
    tone?: 'warning' | 'neutral';
    actionLabel?: string;
    onaction?: () => void;
    /** Show a warning icon (used when the banner is not a plain notice). */
    icon?: boolean;
    children: Snippet;
  }
  let { tone = 'neutral', actionLabel, onaction, icon = false, children }: Props = $props();
</script>

<div class="banner {tone}" role="status">
  {#if icon}<Icon name="warning" size={20} stroke={2.6} />{/if}
  <span class="text">{@render children()}</span>
  {#if actionLabel}<button type="button" onclick={onaction}>{actionLabel}</button>{/if}
</div>

<style>
  .banner {
    border: var(--border);
    border-radius: 14px;
    padding: 0.5rem 0.75rem;
    display: flex;
    align-items: center;
    gap: 0.625rem;
    font-size: 0.8125rem;
    font-weight: 600;
    line-height: 1.3;
    color: var(--ink);
  }
  .warning {
    background: var(--yellow);
    color: var(--on-accent);
  }
  .neutral {
    background: var(--card);
  }
  .text {
    flex: 1;
  }
  button {
    min-height: var(--min-target);
    border: 0;
    background: transparent;
    color: var(--violet-text);
    font-family: inherit;
    font-size: 0.875rem;
    font-weight: 700;
    cursor: pointer;
    padding: 0 0.25rem;
    white-space: nowrap;
  }
  .warning button {
    color: #4b2fc9;
  }
</style>
