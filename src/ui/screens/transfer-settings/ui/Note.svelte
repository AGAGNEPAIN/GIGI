<script lang="ts">
  import type { Snippet } from 'svelte';
  interface Props {
    /** Spoken role: a note is plain text; "status" announces a result. */
    role?: 'status' | 'alert';
    /** dashed: explanation; yellow: something still to do. */
    tone?: 'dashed' | 'yellow';
    children: Snippet;
  }
  let { role, tone = 'dashed', children }: Props = $props();
</script>

<!-- Explanatory box of the mockups. -->
<div class="note {tone}" {role}>{@render children()}</div>

<style>
  .note {
    background: var(--card);
    border: 2.5px dashed var(--border-color);
    border-radius: 1rem;
    padding: 0.75rem 0.875rem;
    font-size: 0.875rem;
    font-weight: 500;
    line-height: 1.4;
    color: var(--ink);
    overflow-wrap: anywhere;
  }
  .yellow {
    background: var(--yellow);
    color: var(--on-accent);
    border: var(--border);
    font-weight: 600;
  }
</style>
