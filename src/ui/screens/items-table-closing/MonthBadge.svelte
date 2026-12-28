<script lang="ts">
  import { Icon } from '../../components';
  import { mt } from './t';
  import type { TableColumn } from './table-model';

  /** What a month is: closed, under way, to come or past. */
  let { column }: { column: TableColumn } = $props();
  const kind = $derived(
    column.cellStatus === 'closed' ? 'closed' : column.isToday ? 'current' : column.cellStatus,
  );
</script>

<span class="badge {kind}">
  {#if kind === 'closed'}<Icon name="lock" size={11} stroke={2.6} />{/if}{mt(`table.badge.${kind}`)}
</span>

<style>
  .badge {
    display: inline-flex;
    align-items: center;
    gap: 0.25rem;
    font-size: 0.6875rem;
    font-weight: 700;
    white-space: nowrap;
    color: var(--ink);
  }
  .current {
    color: var(--violet-text);
  }
  .planned {
    color: var(--text-secondary);
    font-weight: 600;
  }
</style>
