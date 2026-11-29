<script lang="ts">
  interface Props {
    name: 'edit' | 'delete';
    size?: number;
  }
  let { name, size = 22 }: Props = $props();
</script>

<!-- Icons of the checkpoint history (the shared icon set has no pencil or bin). Decorative: buttons carry the label. -->
<svg
  width={size}
  height={size}
  viewBox="0 0 24 24"
  fill="none"
  stroke="currentColor"
  stroke-width="2"
  stroke-linecap="round"
  stroke-linejoin="round"
  aria-hidden="true"
  focusable="false"
>
  {#if name === 'edit'}
    <path d="M4 20h4L19 9l-4-4L4 16z" /><path d="M13.5 6.5l4 4" />
  {:else}
    <path d="M5 7h14M10 7V5h4v2M7 7l1 12h8l1-12" /><path d="M10 11v5M14 11v5" />
  {/if}
</svg>
