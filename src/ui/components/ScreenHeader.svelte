<script lang="ts">
  import type { Snippet } from 'svelte';
  interface Props {
    /** Left action ("Annuler", "Retour"). */
    backLabel?: string;
    onback?: () => void;
    title?: string;
    /** Right-hand content, e.g. "Étape 6 sur 14". */
    right?: Snippet;
  }
  let { backLabel, onback, title, right }: Props = $props();
</script>

<header>
  {#if backLabel}<button type="button" class="back" onclick={onback}>
      {backLabel}
    </button>{:else}<span class="spacer"></span>{/if}
  {#if title}<h1>{title}</h1>{/if}
  <div class="right">
    {#if right}{@render right()}{/if}
  </div>
</header>

<style>
  header {
    min-height: 2.75rem;
    display: flex;
    align-items: center;
    justify-content: space-between;
    gap: 0.5rem;
  }
  .back {
    min-width: var(--min-target);
    min-height: var(--min-target);
    border: 0;
    background: transparent;
    color: var(--violet-text);
    font-family: inherit;
    font-size: 1rem;
    font-weight: 700;
    padding: 0 0.625rem;
    cursor: pointer;
  }
  h1 {
    margin: 0;
    font-size: 1.125rem;
    font-weight: 700;
  }
  .right {
    min-width: 5.25rem;
    text-align: right;
    font-size: 0.8125rem;
    font-weight: 600;
    color: var(--text-secondary);
  }
  .spacer {
    width: 2.75rem;
  }
</style>
