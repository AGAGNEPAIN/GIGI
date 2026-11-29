<script lang="ts">
  import Icon from './Icon.svelte';
  interface Props {
    label: string;
    value?: string;
    first?: boolean;
    onclick?: () => void;
  }
  let { label, value, first = false, onclick }: Props = $props();
</script>

<button type="button" class:first {onclick}>
  <span>{label}</span>
  <span class="value">
    {#if value}{value}{/if}<Icon name="chevron" size={16} stroke={2.4} />
  </span>
</button>

<style>
  button {
    width: 100%;
    min-height: 3rem;
    border: 0;
    border-top: 2px solid var(--separator);
    background: transparent;
    color: inherit;
    display: flex;
    align-items: center;
    justify-content: space-between;
    padding: 0 1rem;
    font-family: inherit;
    font-size: 0.9375rem;
    font-weight: 600;
    cursor: pointer;
    text-align: left;
  }
  .first {
    border-top: 0;
  }
  .value {
    display: flex;
    align-items: center;
    gap: 6px;
    font-weight: 500;
    color: var(--text-secondary);
  }
</style>
