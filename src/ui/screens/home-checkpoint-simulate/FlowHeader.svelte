<script lang="ts">
  interface Props {
    backLabel: string;
    onback: () => void;
    /** Centred title. It is the screen's h1 when `heading` is set, else plain text. */
    title?: string;
    heading?: boolean;
    /** Width of the empty right-hand side, in rem (the mockups use 5.25 and 4). */
    spacer?: number;
  }
  let { backLabel, onback, title, heading = false, spacer = 5.25 }: Props = $props();
</script>

<!-- Header of the full-screen flows ("Annuler · Mon solde"): the content below starts under it, edge to edge. -->
<header>
  <button type="button" class="back" onclick={onback}>{backLabel}</button>
  {#if title}
    {#if heading}<h1>{title}</h1>{:else}<div class="title">{title}</div>{/if}
  {/if}
  <span class="spacer" style:width="{spacer}rem"></span>
</header>

<style>
  /* The mockups' header: 64 px of content under a 12 px top padding (76 px), the title between the two sides. */
  header {
    box-sizing: content-box;
    height: 4rem;
    padding: 0.75rem 0.875rem 0 0.625rem;
    display: flex;
    align-items: center;
    justify-content: space-between;
    gap: 0.5rem;
    flex: none;
    margin: -1.375rem -1.125rem 0;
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
  h1,
  .title {
    margin: 0;
    font-size: 1.125rem;
    font-weight: 700;
    text-align: center;
  }
</style>
