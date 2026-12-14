<script lang="ts">
  import type { Snippet } from 'svelte';
  import { cue } from '../feedback';
  interface Props {
    open: boolean;
    title: string;
    /** Label of the close button (the user can also press Escape or tap outside). */
    closeLabel: string;
    onclose: () => void;
    children: Snippet;
  }
  let { open, title, closeLabel, onclose, children }: Props = $props();
  let dialog: HTMLDialogElement | undefined = $state();
  const id = $props.id();

  // The native <dialog> gives focus trapping, Escape and a backdrop for free.
  $effect(() => {
    if (!dialog) return;
    if (open && !dialog.open) {
      dialog.showModal();
      cue('sheetOpen');
    }
    if (!open && dialog.open) {
      dialog.close();
      cue('sheetClose');
    }
  });
</script>

<dialog
  bind:this={dialog}
  aria-labelledby="{id}-title"
  {onclose}
  onclick={(e) => e.target === dialog && onclose()}
>
  <div class="panel">
    <header>
      <h2 id="{id}-title">{title}</h2>
      <button type="button" onclick={onclose}>{closeLabel}</button>
    </header>
    <div class="body">{@render children()}</div>
  </div>
</dialog>

<style>
  dialog {
    padding: 0;
    border: 0;
    background: transparent;
    color: var(--ink);
    width: 100%;
    max-width: 430px;
    margin: auto auto 0;
    max-height: 90dvh;
  }
  dialog::backdrop {
    background: rgb(20 18 31 / 0.55);
  }
  @media (prefers-reduced-motion: no-preference) {
    dialog[open]::backdrop {
      animation: backdrop-in 240ms ease-out;
    }
    dialog[open] .panel {
      animation: sheet-up 420ms cubic-bezier(0.2, 1.15, 0.3, 1);
    }
    @keyframes backdrop-in {
      from {
        opacity: 0;
      }
    }
    @keyframes sheet-up {
      from {
        transform: translateY(100%);
      }
    }
  }
  .panel {
    background: var(--bg);
    border: var(--border);
    border-bottom: 0;
    border-radius: 26px 26px 0 0;
    padding: 0.75rem 1.125rem 1.5rem;
    font-family: var(--font-body);
    display: flex;
    flex-direction: column;
    gap: 0.75rem;
    max-height: 90dvh;
    overflow-y: auto;
  }
  header {
    display: flex;
    align-items: center;
    justify-content: space-between;
    gap: 0.5rem;
  }
  h2 {
    margin: 0;
    font-size: 1.125rem;
  }
  header button {
    min-height: var(--min-target);
    border: 0;
    background: transparent;
    color: var(--violet-text);
    font-family: inherit;
    font-size: 1rem;
    font-weight: 700;
    cursor: pointer;
    padding: 0 0.5rem;
  }
  .body {
    display: flex;
    flex-direction: column;
    gap: 0.75rem;
  }
</style>
