<script lang="ts">
  import { router } from '../../app/router.svelte';
  import { queryKey } from './query';
  import CheckpointSaved from './CheckpointSaved.svelte';

  // The screen reads its starting values from the query once: a new query on the same path starts it again.
  const key = $derived(queryKey(router.query));
</script>

{#key key}
  <CheckpointSaved />
{/key}
