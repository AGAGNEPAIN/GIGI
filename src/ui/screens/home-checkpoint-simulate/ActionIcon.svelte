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
    <path d="M4 20l1-4L16 5l3 3L8 19z" />
  {:else}
    <path d="M5 7h14M10 7V4h4v3M7 7l1 13h8l1-13" />
  {/if}
</svg>
