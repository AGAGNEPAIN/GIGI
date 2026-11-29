<script lang="ts">
  import { Card } from '../../../components';
  import type { Snippet } from 'svelte';
  interface Props {
    name: string;
    /** Second line: size, date or version. */
    detail?: string;
    /** "ok" = a check on the chip, "problem" = a warning on the chip. */
    tone?: 'file' | 'problem';
    children?: Snippet;
  }
  let { name, detail, tone = 'file', children }: Props = $props();
</script>

<Card radius={22} padding="0" shadow={4}>
  <div class="file">
    <span class="chip" class:problem={tone === 'problem'} aria-hidden="true">
      {#if tone === 'problem'}
        <svg
          width="24"
          height="24"
          viewBox="0 0 24 24"
          fill="none"
          stroke="currentColor"
          stroke-width="2.2"
          stroke-linecap="round"
          stroke-linejoin="round"
        >
          <path d="M12 3l10 18H2z" /><path d="M12 10v5M12 18v.5" />
        </svg>
      {:else}
        <svg
          width="24"
          height="24"
          viewBox="0 0 24 24"
          fill="none"
          stroke="currentColor"
          stroke-width="2.2"
          stroke-linecap="round"
          stroke-linejoin="round"
        >
          <path d="M6 3h8l4 4v14H6z" /><path d="M14 3v4h4M9 13h6M9 17h6" />
        </svg>
      {/if}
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
    width: 2.75rem;
    height: 2.75rem;
    flex: none;
    border-radius: 0.75rem;
    background: var(--surface-2);
    border: 2px solid var(--border-color);
    display: flex;
    align-items: center;
    justify-content: center;
    color: var(--violet-text);
  }
  .chip.problem {
    background: var(--coral-light);
    color: #14121f;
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
