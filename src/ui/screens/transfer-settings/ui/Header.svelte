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

<!-- The mockups' header sits closer to the top and the edge than the screen content does. -->
<div class="header" class:titled={!!title}>
  <ScreenHeader {backLabel} {onback} {title} {right} />
</div>

<style>
  .header {
    margin: -0.625rem 0.125rem 0.625rem -0.5rem;
  }
  /* The form screens of the mockups keep their header inside the padded content: 22 px lower. */
  .titled {
    margin-top: 0.75rem;
  }
</style>
