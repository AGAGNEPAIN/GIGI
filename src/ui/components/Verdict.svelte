<script lang="ts">
  import type { Snippet } from 'svelte';
  import { burst, cue, shake, wiggle } from '../feedback';
  import Icon from './Icon.svelte';
  interface Props {
    verdict: 'yes' | 'tight' | 'no';
    /** The verdict word ("Non"): colour, icon and word always go together. */
    title: string;
    children?: Snippet;
  }
  let { verdict, title, children }: Props = $props();
  let root: HTMLElement | undefined = $state();
  let iconEl: HTMLElement | undefined = $state();

  // The verdict lands like a stamp (and is heard): a happy chime for "Oui", a wobble for "Oui, mais juste",
  // a low drop and a shake for "Non". It replays whenever the verdict changes.
  $effect(() => {
    const v = verdict;
    if (!root || !iconEl) return;
    cue(v === 'yes' ? 'verdictYes' : v === 'tight' ? 'verdictTight' : 'verdictNo');
    wiggle(
      root,
      [
        { transform: 'scale(1.18) rotate(-2.5deg)', opacity: 0 },
        { transform: 'scale(0.96) rotate(0.8deg)', opacity: 1, offset: 0.55 },
        { transform: 'scale(1) rotate(0)', opacity: 1 },
      ],
      { duration: 380, easing: 'cubic-bezier(0.2, 0.9, 0.3, 1.2)' },
    );
    wiggle(
      iconEl,
      [
        { transform: 'scale(0) rotate(-90deg)' },
        { transform: 'scale(1.2) rotate(8deg)', offset: 0.6 },
        { transform: 'scale(1) rotate(0)' },
      ],
      { duration: 460, delay: 120, easing: 'cubic-bezier(0.3, 1.4, 0.5, 1)', fill: 'backwards' },
    );
    if (v === 'no') setTimeout(() => root && shake(root), 380);
    if (v === 'yes') setTimeout(() => iconEl && burst({ from: iconEl, count: 14, power: 90 }), 260);
  });
</script>

<div bind:this={root} class="verdict {verdict}" role="group" aria-label={title}>
  <div bind:this={iconEl} class="icon" aria-hidden="true">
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
