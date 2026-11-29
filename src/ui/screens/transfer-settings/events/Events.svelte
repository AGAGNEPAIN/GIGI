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
  import {
    eventRows,
    setEventEnabled,
    type EventRow,
    type EventToggle,
    type EventWhen,
  } from './event-model';

  const app = getApp();
  $effect(() => {
    if (app.status === 'ready' && !app.data) router.replace('/start');
  });

  const extras = $derived(readExtras(app.settings));
  const rows = $derived(app.data ? eventRows(app.data, extras.disabledEvents, app.today) : []);
  let busy = $state(false);
  let failed = $state<'write' | 'refused' | undefined>(undefined);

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

  /**
   * One toggle at a time (the switches are disabled while one runs), computed from the state at the moment of the
   * write. The event is first written where it goes, then removed from where it was; if the second write fails
   * the first is undone, so it is never in both lists nor in neither.
   */
  async function toggle(row: EventRow, enabled: boolean): Promise<void> {
    if (busy || !app.data) return;
    busy = true;
    failed = undefined;
    const before = readExtras(app.settings).disabledEvents;
    try {
      if (enabled) {
        let outcome: EventToggle | undefined;
        await app.update((d) => {
          outcome = setEventEnabled(d, readExtras(app.settings).disabledEvents, row.id, true);
          return outcome.data;
        });
        if (outcome?.refused) {
          failed = 'refused';
          return;
        }
        try {
          await app.updateSettings(extrasUpdate({ disabledEvents: outcome!.parked }));
        } catch (e) {
          await app.update((d) => ({ ...d, events: d.events.filter((x) => x.id !== row.id) }));
          throw e;
        }
      } else {
        const next = setEventEnabled(app.data, before, row.id, false);
        await app.updateSettings(extrasUpdate({ disabledEvents: next.parked }));
        try {
          await app.update((d) => ({ ...d, events: d.events.filter((x) => x.id !== row.id) }));
        } catch (e) {
          await app.updateSettings(extrasUpdate({ disabledEvents: before }));
          throw e;
        }
      }
    } catch {
      failed = 'write';
      try {
        await app.updateSettings(extrasUpdate({ disabledEvents: before }));
      } catch {
        // storage is unavailable: the message above is all we can show
      }
    } finally {
      busy = false;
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
              disabled={busy}
              onchange={(on) => toggle(row, on)}
            />
          {/snippet}
        </ListRow>
      {/each}
    </Card>
  {/if}
  {#if failed}<Note role="alert">
      {failed === 'refused' ? m('events.refused') : m('events.failed')}
    </Note>{/if}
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
