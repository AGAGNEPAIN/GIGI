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
</style>
