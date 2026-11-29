<script lang="ts">
  import type { Snippet } from 'svelte';
  import { Icon } from '../../components';
  interface Props {
    backLabel: string;
    onback: () => void;
    /** Centered title. A heading (h1) only when `heading` is set: some screens have their own h1 below. */
    title: string;
    heading?: boolean;
    /** Shows a chevron before the back label ("‹ Tableau"). */
    chevron?: boolean;
    /** Optional button in the right slot (the mockups leave it empty): label and handler of the options sheet. */
    optionsLabel?: string;
    onoptions?: () => void;
    /** Content on the right of the chevron header (the "Mois terminé" pill). */
    trailing?: Snippet;
  }
  let {
    backLabel,
    onback,
    title,
    heading = false,
    chevron = false,
    optionsLabel,
    onoptions,
    trailing,
  }: Props = $props();
</script>

<!--
  Form header (the mockups): 76 px with the title centred between the back button and an 84 px slot, full width of the
  screen (the content area has 18 px of side padding). The caller gives the screen no top padding.
-->
<header class:chevron>
  <button type="button" class="back" onclick={onback}>
    {#if chevron}<span class="chev"><Icon name="chevron" size={18} stroke={2.6} /></span>{/if}
    {backLabel}
  </button>
  {#if !chevron}
    {#if heading}<h1>{title}</h1>{:else}<div class="title">{title}</div>{/if}
    <div class="slot">
      {#if onoptions}
        <button type="button" class="options" aria-label={optionsLabel} onclick={onoptions}>
          <Icon name="sliders" size={22} />
        </button>
      {/if}
    </div>
  {:else if trailing}
    {@render trailing()}
  {/if}
</header>

<style>
  header {
    box-sizing: border-box;
    height: 4.75rem;
    margin: 0 -1.125rem;
    padding: 0.75rem 0.875rem 0 0.625rem;
    display: flex;
    align-items: center;
    justify-content: space-between;
  }
  /* The closing screens' header ("‹ Tableau" and a pill) is a plain 44 px row inside the content padding. */
  header.chevron {
    height: 2.75rem;
    margin: 0;
    padding: 0;
  }
  .back {
    min-width: var(--min-target);
    height: var(--min-target);
    border: 0;
    background: transparent;
    color: var(--violet-text);
    font-family: inherit;
    font-size: 1rem;
    font-weight: 700;
    padding: 0 0.625rem;
    cursor: pointer;
    display: inline-flex;
    align-items: center;
    gap: 0.125rem;
  }
  .chevron .back {
    padding: 0 0.625rem 0 0;
  }
  .chev {
    display: inline-flex;
    transform: rotate(180deg);
  }
  h1,
  .title {
    margin: 0;
    font-size: 1.125rem;
    font-weight: 700;
    text-align: center;
  }
  .slot {
    width: 5.25rem;
    display: flex;
    justify-content: flex-end;
  }
  .options {
    width: var(--min-target);
    height: var(--min-target);
    border: 0;
    background: transparent;
    color: var(--violet-text);
    cursor: pointer;
    display: grid;
    place-items: center;
  }
</style>
