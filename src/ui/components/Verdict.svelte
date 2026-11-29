<script lang="ts">
  import type { Snippet } from 'svelte';
  import Icon from './Icon.svelte';
  interface Props {
    verdict: 'yes' | 'tight' | 'no';
    /** The verdict word ("Non"): colour, icon and word always go together. */
    title: string;
    children?: Snippet;
  }
  let { verdict, title, children }: Props = $props();
</script>

<div class="verdict {verdict}" role="group" aria-label={title}>
  <div class="icon" aria-hidden="true">
    {#if verdict === 'yes'}<Icon
        name="check"
        size={30}
        stroke={3}
      />{:else if verdict === 'no'}<Icon name="cross" size={30} stroke={3} />{:else}<span
        class="bang"
      >
        !
      </span>{/if}
  </div>
  <div class="text">
    <div class="title">{title}</div>
    {#if children}<div class="detail">{@render children()}</div>{/if}
  </div>
</div>

<style>
  .verdict {
    border: var(--border);
    border-radius: 24px;
    box-shadow: var(--shadow-5);
    padding: 1rem 1.125rem;
    display: flex;
    gap: 0.875rem;
    align-items: center;
    color: var(--on-accent);
  }
  .yes {
    background: var(--mint);
  }
  .tight {
    background: var(--yellow);
  }
  .no {
    background: var(--coral);
  }
  .icon {
    width: 3.5rem;
    height: 3.5rem;
    border-radius: 50%;
    background: #14121f;
    display: flex;
    align-items: center;
    justify-content: center;
    flex: none;
  }
  .yes .icon {
    color: var(--mint);
  }
  .tight .icon {
    color: var(--yellow);
  }
  .no .icon {
    color: var(--coral);
  }
  .bang {
    font-size: 1.875rem;
    font-weight: 700;
    line-height: 1;
  }
  .text {
    min-width: 0;
    display: flex;
    flex-direction: column;
    gap: 2px;
  }
  .title {
    font-size: 2.5rem;
    font-weight: 700;
    line-height: 1;
    letter-spacing: -0.03em;
  }
  /* The mockups: 40 px for "Oui" and "Non", 32 px for "Oui, mais juste" (which wraps onto two lines otherwise). */
  .tight .title {
    font-size: 2rem;
    line-height: 1.05;
  }
  .detail {
    font-size: 0.9375rem;
    font-weight: 500;
    line-height: 1.3;
  }
</style>
