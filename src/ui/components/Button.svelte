<script lang="ts">
  import type { Snippet } from 'svelte';
  interface Props {
    variant?: 'primary' | 'secondary' | 'dashed' | 'link' | 'chip';
    size?: 'lg' | 'md' | 'sm';
    type?: 'button' | 'submit';
    disabled?: boolean;
    pressed?: boolean;
    current?: 'page' | undefined;
    ariaLabel?: string;
    /** Another sound than the one its look implies (`delete` for a destructive confirmation). */
    cue?: string;
    onclick?: (e: MouseEvent) => void;
    children: Snippet;
  }
  let {
    variant = 'primary',
    size = 'lg',
    type = 'button',
    disabled = false,
    pressed,
    current,
    ariaLabel,
    cue,
    onclick,
    children,
  }: Props = $props();
</script>

<button
  {type}
  {disabled}
  class="btn {variant} {size}"
  aria-label={ariaLabel}
  aria-pressed={pressed}
  aria-current={current}
  data-cue={cue}
  {onclick}
>
  {@render children()}
</button>

<style>
  .btn {
    border: var(--border);
    border-radius: 1rem;
    font-family: inherit;
    font-weight: 700;
    cursor: pointer;
    display: inline-flex;
    align-items: center;
    justify-content: center;
    gap: 0.5rem;
  }
  .btn:disabled {
    opacity: 0.5;
    cursor: not-allowed;
  }
  .lg {
    min-height: 3.375rem;
    font-size: 1.0625rem;
    width: 100%;
    box-shadow: var(--shadow-4);
  }
  .md {
    min-height: 3rem;
    font-size: 1rem;
    width: 100%;
    box-shadow: var(--shadow-4);
  }
  .sm {
    min-height: 2.75rem;
    font-size: 0.875rem;
    padding: 0 0.75rem;
    border-width: 2px;
    border-radius: 0.75rem;
    box-shadow: none;
  }
  .primary {
    background: var(--violet);
    color: var(--on-violet);
  }
  .secondary,
  .chip {
    background: var(--card);
    color: var(--ink);
  }
  .dashed {
    background: transparent;
    color: var(--ink);
    border-style: dashed;
    box-shadow: none;
    font-size: 0.9375rem;
  }
  .link {
    border: 0;
    background: transparent;
    color: var(--violet-text);
    box-shadow: none;
    min-height: var(--min-target);
    width: auto;
    padding: 0 0.5rem;
    font-size: 0.9375rem;
  }
</style>
