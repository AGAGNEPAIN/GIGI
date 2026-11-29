<script lang="ts">
  import { getApp } from '../../../app/app.svelte';
  import { router } from '../../../app/router.svelte';
  import ScreenFrame from '../ui/Frame.svelte';
  import { Button, Card, Icon } from '../../../components';
  import { formatDayWithYear, formatMonthYear } from '../../../format-date';
  import { extrasUpdate, readExtras } from '../extras';
  import { LOCALE, m, mp } from '../msg';
  import Hero from '../ui/Hero.svelte';
  import ListRow from '../ui/ListRow.svelte';
  import Note from '../ui/Note.svelte';
  import Switch from '../ui/Switch.svelte';
  import { eventRows, setEventEnabled, type EventRow, type EventWhen } from './event-model';

  const app = getApp();
  $effect(() => {
    if (app.status === 'ready' && !app.data) router.replace('/start');
  });

  const extras = $derived(readExtras(app.settings));
  const rows = $derived(app.data ? eventRows(app.data, extras.disabledEvents, app.today) : []);
  let failed = $state(false);

  function whenText(w: EventWhen): string {
    switch (w.kind) {
      case 'from':
        return m('events.when.from', { date: formatDayWithYear(w.date, LOCALE) });
      case 'until':
        return m('events.when.until', { month: formatMonthYear(w.month, LOCALE).toLowerCase() });
      case 'during':
        return formatMonthYear(w.month, LOCALE);
      case 'range':
        return m('events.when.range', {
          from: formatDayWithYear(w.from, LOCALE),
          to: formatDayWithYear(w.to, LOCALE),
        });
    }
  }

  /** The parked copy is written before an event leaves the budget, and the budget before the copy is dropped: never lost. */
  async function toggle(row: EventRow, enabled: boolean): Promise<void> {
    if (!app.data) return;
    failed = false;
    const next = setEventEnabled(app.data, extras.disabledEvents, row.id, enabled);
    try {
      if (enabled) {
        await app.update(() => next.data);
        await app.updateSettings(extrasUpdate({ disabledEvents: next.parked }));
      } else {
        await app.updateSettings(extrasUpdate({ disabledEvents: next.parked }));
        await app.update(() => next.data);
      }
    } catch {
      failed = true;
    }
  }
</script>

<ScreenFrame screen="Events" tab="settings">
  <div class="back">
    <button type="button" onclick={() => router.go('/settings')}>
      <span class="flip"><Icon name="chevron" size={16} stroke={2.6} /></span>
      {m('events.back')}
    </button>
  </div>
  <Hero title={m('events.title')} subtitle={m('events.subtitle')} />

  {#if rows.length > 0}
    <Card radius={20} shadow={0} padding="0">
      {#each rows as row, i (row.id)}
        <ListRow
          first={i === 0}
          chevron={false}
          title={row.name}
          sub={`${whenText(row.when)} · ${mp('events.linked', row.linked)}`}
          onclick={() => router.go(`/settings/events/${row.id}`)}
        >
          {#snippet extra()}
            <Switch
              label={m('events.switch', { name: row.name })}
              checked={row.enabled}
              onchange={(on) => toggle(row, on)}
            />
          {/snippet}
        </ListRow>
      {/each}
    </Card>
  {/if}
  {#if failed}<Note role="alert">{m('events.failed')}</Note>{/if}
  <Note>{m('events.example')}</Note>
  <div class="push">
    <Button onclick={() => router.go('/settings/events/new')}>
      <Icon name="plus" size={18} stroke={2.6} />
      {m('events.new')}
    </Button>
  </div>
</ScreenFrame>

<style>
  .push {
    margin-top: auto;
  }
  .back button {
    min-height: var(--min-target);
    border: 0;
    background: transparent;
    color: var(--violet-text);
    font-family: inherit;
    font-size: 1rem;
    font-weight: 700;
    display: flex;
    align-items: center;
    gap: 0.25rem;
    padding: 0;
    cursor: pointer;
  }
  .flip {
    display: inline-flex;
    transform: scaleX(-1);
  }
</style>
