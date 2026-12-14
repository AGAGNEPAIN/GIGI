<script lang="ts" generics="T extends string">
  import Icon, { type IconName } from './Icon.svelte';
  interface Props {
    label: string;
    tabs: { id: T; label: string; icon: IconName }[];
    current: T;
    onselect?: (id: T) => void;
  }
  let { label, tabs, current, onselect }: Props = $props();
</script>

<nav aria-label={label}>
  {#each tabs as t (t.id)}
    <button
      type="button"
      aria-current={current === t.id ? 'page' : undefined}
      class:on={current === t.id}
      onclick={() => onselect?.(t.id)}
    >
      <Icon name={t.icon} />{t.label}
    </button>
  {/each}
</nav>

<style>
  nav {
    flex: none;
    box-sizing: content-box;
    height: 4.75rem;
    background: var(--card);
    border-top: var(--border);
    display: flex;
    align-items: center;
    padding: 0 8px;
    gap: 4px;
  }
  button {
    flex: 1;
    height: 3.5rem;
    border: 2px solid transparent;
    border-radius: 1rem;
    background: transparent;
    color: var(--text-secondary);
    display: flex;
    flex-direction: column;
    align-items: center;
    justify-content: center;
    gap: 2px;
    font-family: inherit;
    font-size: 0.75rem;
    font-weight: 600;
    cursor: pointer;
  }
  button.on {
    border-color: var(--border-color);
    background: var(--yellow);
    color: var(--on-accent);
    font-weight: 700;
  }
  @media (prefers-reduced-motion: no-preference) {
    button.on > :global(svg) {
      animation: tab-bounce 460ms cubic-bezier(0.3, 1.6, 0.5, 1);
    }
    button.on {
      animation: tab-squish 300ms ease-out;
    }
    @keyframes tab-bounce {
      0% {
        transform: translateY(0) scale(1);
      }
      30% {
        transform: translateY(-7px) scale(1.2) rotate(-6deg);
      }
      60% {
        transform: translateY(1px) scale(0.95) rotate(3deg);
      }
      100% {
        transform: translateY(0) scale(1);
      }
    }
    @keyframes tab-squish {
      from {
        transform: scale(0.94);
      }
    }
  }
</style>
