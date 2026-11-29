<script lang="ts">
  import { Card } from '../../../components';
  import type { Snippet } from 'svelte';
  interface Props {
    name: string;
    /** Second line: size, date or version. */
    detail?: string;
    children?: Snippet;
  }
  let { name, detail, children }: Props = $props();
</script>

<Card radius={22} padding="0" shadow={4}>
  <div class="file">
    <span class="chip" aria-hidden="true">
      <svg
        width="22"
        height="22"
        viewBox="0 0 24 24"
        fill="none"
        stroke="currentColor"
        stroke-width="2.2"
        stroke-linecap="round"
        stroke-linejoin="round"
      >
        <path d="M14 3H7a2 2 0 00-2 2v14a2 2 0 002 2h10a2 2 0 002-2V8z" />
        <path d="M14 3v5h5M9 13h6M9 17h6" />
      </svg>
    </span>
    <span class="text">
      <span class="name">{name}</span>
      {#if detail}<span class="detail">{detail}</span>{/if}
    </span>
  </div>
  {#if children}{@render children()}{/if}
</Card>

<style>
  .file {
    display: flex;
    align-items: center;
    gap: 0.75rem;
    padding: 0.75rem 1rem;
  }
  .chip {
    width: 3rem;
    height: 3rem;
    flex: none;
    border-radius: 0.75rem;
    background: var(--surface-2);
    border: 2px solid var(--border-color);
    display: flex;
    align-items: center;
    justify-content: center;
    color: var(--violet-text);
  }
  .text {
    min-width: 0;
    display: flex;
    flex-direction: column;
  }
  .name {
    font-size: 1rem;
    font-weight: 700;
    overflow-wrap: anywhere;
  }
  .detail {
    font-size: 0.8125rem;
    font-weight: 500;
    color: var(--text-secondary);
  }
</style>
