<script lang="ts">
  import { untrack } from 'svelte';
  import {
    addMonths,
    clampedDay,
    daysInMonth,
    monthOf,
    startOfMonth,
    toDayNumber,
    type Day,
  } from '../../engine';
  import { formatMonthYear } from '../format-date';
  import Sheet from './Sheet.svelte';

  interface Props {
    open: boolean;
    title: string;
    closeLabel: string;
    /** The selected day; the sheet opens on its month. */
    value: Day;
    previousMonthLabel: string;
    nextMonthLabel: string;
    /** When set, a button clears the date (for optional dates such as "no end"). */
    clearLabel?: string;
    locale?: string;
    onselect: (day: Day) => void;
    onclear?: () => void;
    onclose: () => void;
  }
  let {
    open,
    title,
    closeLabel,
    value,
    previousMonthLabel,
    nextMonthLabel,
    clearLabel,
    locale = 'fr-FR',
    onselect,
    onclear,
    onclose,
  }: Props = $props();

  // Opens on the month of the selected day; later changes of `value` re-centre the sheet each time it opens.
  let shown = $state(monthOf(untrack(() => value)));
  $effect(() => {
    if (open) shown = monthOf(value);
  });

  const total = $derived(daysInMonth(Number(shown.slice(0, 4)), Number(shown.slice(5, 7))));
  /** Blank cells before the 1st so days sit under their weekday (Monday first). */
  const offset = $derived((((toDayNumber(startOfMonth(shown)) + 3) % 7) + 7) % 7);
  const blanks = $derived(Array.from({ length: offset }, (_, i) => i));
  const days = $derived(Array.from({ length: total }, (_, i) => i));
  const weekdays = $derived(
    Array.from({ length: 7 }, (_, i) =>
      new Intl.DateTimeFormat(locale, { weekday: 'narrow', timeZone: 'UTC' }).format(
        new Date(Date.UTC(2024, 0, 1 + i, 12)),
      ),
    ),
  );
</script>

<Sheet {open} {title} {closeLabel} {onclose}>
  <div class="nav">
    <button
      type="button"
      aria-label={previousMonthLabel}
      onclick={() => (shown = addMonths(shown, -1))}
    >
      ‹
    </button>
    <div class="month" aria-live="polite">{formatMonthYear(shown, locale)}</div>
    <button type="button" aria-label={nextMonthLabel} onclick={() => (shown = addMonths(shown, 1))}>
      ›
    </button>
  </div>
  <div class="grid" role="group" aria-label={formatMonthYear(shown, locale)}>
    {#each weekdays as w, i (i)}<span class="wd" aria-hidden="true">{w}</span>{/each}
    {#each blanks as b (b)}<span></span>{/each}
    {#each days as i (i)}
      {@const day = clampedDay(shown, i + 1)}
      <button
        type="button"
        aria-pressed={day === value}
        class:on={day === value}
        onclick={() => onselect(day)}
      >
        {i + 1}
      </button>
    {/each}
  </div>
  {#if clearLabel && onclear}<button type="button" class="clear" onclick={onclear}>
      {clearLabel}
    </button>{/if}
</Sheet>

<style>
  .nav {
    display: flex;
    align-items: center;
    justify-content: space-between;
  }
  .nav button {
    min-width: var(--min-target);
    min-height: var(--min-target);
    border: var(--border);
    border-radius: 12px;
    background: var(--card);
    color: var(--ink);
    font-size: 1.5rem;
    font-weight: 700;
    cursor: pointer;
  }
  .month {
    font-size: 1.0625rem;
    font-weight: 700;
  }
  .grid {
    display: grid;
    grid-template-columns: repeat(7, minmax(0, 1fr));
    gap: 4px;
  }
  .wd {
    text-align: center;
    font-size: 0.75rem;
    font-weight: 600;
    color: var(--text-secondary);
  }
  .grid button {
    min-width: 0;
    min-height: 2.75rem;
    border: 2px solid var(--border-color);
    border-radius: 0.625rem;
    background: var(--card);
    color: var(--ink);
    font-family: inherit;
    font-size: 0.9375rem;
    font-weight: 600;
    cursor: pointer;
    padding: 0;
  }
  .grid button.on {
    background: var(--violet);
    color: var(--on-violet);
    font-weight: 700;
  }
  .clear {
    min-height: var(--min-target);
    border: 2px dashed var(--border-color);
    border-radius: 1rem;
    background: transparent;
    color: var(--ink);
    font-family: inherit;
    font-size: 0.9375rem;
    font-weight: 700;
    cursor: pointer;
  }
</style>
