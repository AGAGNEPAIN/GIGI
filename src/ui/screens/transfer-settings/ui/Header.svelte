<script lang="ts">
  import type { Snippet } from 'svelte';
  import { ScreenHeader } from '../../../components';
  interface Props {
    backLabel?: string;
    onback?: () => void;
    title?: string;
    right?: Snippet;
  }
  let { backLabel, onback, title, right }: Props = $props();
</script>

<!-- The mockups' header: 44 px high, 10 px from the edges (the content is 18 px from them), 20 px above the title. -->
<div class="header" class:titled={!!title}>
  <ScreenHeader {backLabel} {onback} {title} {right} />
</div>

<style>
  .header {
    margin: 0 0.125rem 0.375rem -0.5rem;
  }
  /* A titled header (form screens) is set by its screen. */
  .titled {
    margin-bottom: 0.625rem;
  }
</style>
