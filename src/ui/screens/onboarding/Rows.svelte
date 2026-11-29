<script lang="ts">
  import { Card, Icon } from '../../components';

  interface Row {
    id: string;
    label: string;
    detail: string;
    /** Dimmed detail (nothing set yet). */
    muted?: boolean;
  }
  interface Props {
    rows: Row[];
    onselect: (id: string) => void;
    /** Shows a chevron after the detail (the row opens something). */
    chevron?: boolean;
    /** Marks the selected row. */
    selected?: string;
    /** Minimum height of a row, in rem (the mockups use 3.125 to 4). */
    height?: number;
    /** The offset shadow of the card (some mockups draw the list flat). */
    shadow?: boolean;
    /** Tints the selected row (a list that edits the picked row below; the mockup of the loans shows none). */
    highlight?: boolean;
  }
  let {
    rows,
    onselect,
    chevron = false,
    selected,
    height = 3.125,
    shadow = true,
    highlight = true,
  }: Props = $props();
</script>

{#if rows.length > 0}
  <Card radius={22} padding="0" shadow={shadow ? 4 : 0}>
    <div class="list">
      {#each rows as row, i (row.id)}
        <button
          type="button"
          class:first={i === 0}
          class:on={highlight && selected === row.id}
          style:min-height="{height}rem"
          aria-pressed={selected === undefined ? undefined : selected === row.id}
          onclick={() => onselect(row.id)}
        >
          <span class="label">{row.label}</span>
          <span class="detail" class:muted={row.muted}>
            {row.detail}{#if chevron}<Icon name="chevron" size={16} stroke={2.4} />{/if}
          </span>
        </button>
      {/each}
    </div>
  </Card>
{/if}

<style>
  .list {
    border-radius: 19px;
    overflow: hidden;
  }
  button {
    width: 100%;
    border: 0;
    border-top: 2px solid var(--separator);
    background: transparent;
    color: var(--ink);
    display: flex;
    align-items: center;
    justify-content: space-between;
    flex-wrap: wrap;
    gap: 0.125rem 0.625rem;
    padding: 0.25rem 1rem;
    font-family: inherit;
    text-align: left;
    cursor: pointer;
  }
  button.first {
    border-top: 0;
  }
  button.on {
    background: var(--surface-2);
  }
  .label {
    flex: 1 1 6rem;
    min-width: 0;
    font-size: 1rem;
    font-weight: 600;
    overflow-wrap: anywhere;
  }
  .detail {
    display: inline-flex;
    align-items: center;
    gap: 0.375rem;
    font-size: 1rem;
    font-weight: 700;
    text-align: right;
  }
  .detail.muted {
    font-weight: 500;
    color: var(--text-secondary);
  }
</style>
