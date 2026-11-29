<script lang="ts">
  interface Props {
    backLabel: string;
    onback: () => void;
    /** Centred title. It is the screen's h1 when `heading` is set, else plain text. */
    title?: string;
    heading?: boolean;
  }
  let { backLabel, onback, title, heading = false }: Props = $props();
</script>

<!-- Header of the full-screen flows ("Annuler · Mon solde"): the content below starts under it, edge to edge. -->
<header>
  <button type="button" class="back" onclick={onback}>{backLabel}</button>
  {#if title}
    {#if heading}<h1>{title}</h1>{:else}<div class="title">{title}</div>{/if}
  {/if}
  <span class="spacer"></span>
</header>

<style>
  header {
    min-height: 4rem;
    padding: 0.75rem 0.875rem 0 0.625rem;
    display: grid;
    grid-template-columns: 1fr auto 1fr;
    align-items: center;
    gap: 0.5rem;
    flex: none;
    margin: -1.375rem -1.125rem 0;
  }
  .back {
    justify-self: start;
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
  h1,
  .title {
    margin: 0;
    font-size: 1.125rem;
    font-weight: 700;
    text-align: center;
  }
</style>
