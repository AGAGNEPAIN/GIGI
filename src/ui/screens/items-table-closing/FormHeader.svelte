<script lang="ts">
  import { Icon } from '../../components';
  interface Props {
    backLabel: string;
    onback: () => void;
    /** Centered title. A heading (h1) only when `heading` is set: some screens have their own h1 below. */
    title: string;
    heading?: boolean;
    /** Shows a chevron before the back label ("‹ Tableau"). */
    chevron?: boolean;
  }
  let { backLabel, onback, title, heading = false, chevron = false }: Props = $props();
</script>

<header class:lifted={chevron}>
  <button type="button" class="back" onclick={onback}>
    {#if chevron}<span class="chev"><Icon name="chevron" size={18} stroke={2.6} /></span>{/if}
    {backLabel}
  </button>
  {#if heading}<h1>{title}</h1>{:else}<div class="title">{title}</div>{/if}
  <div class="spacer"></div>
</header>

<style>
  header {
    min-height: 2.75rem;
    display: grid;
    grid-template-columns: minmax(5.25rem, auto) 1fr minmax(5.25rem, auto);
    align-items: center;
    gap: 0.25rem;
    /* Measured on the mockups: the form headers are 76 px tall, with 10 px before the first field ... */
    margin-bottom: 0.5rem;
  }
  /* ... and the closing screen's header ("‹ Tableau") sits 10 px higher, with no extra space. */
  header.lifted {
    margin-top: -0.625rem;
    margin-bottom: 0;
  }
  .back {
    justify-self: start;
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
    display: inline-flex;
    align-items: center;
    gap: 0.125rem;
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
</style>
