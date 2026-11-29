<script lang="ts">
  import { router } from '../../app/router.svelte';
  import ItemForm from './ItemForm.svelte';
</script>

<!-- The form reads its route once, when it opens: a new path or month starts a fresh form. -->
{#key `${router.path}?${router.query.month ?? ''}`}
  <ItemForm />
{/key}
