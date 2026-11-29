<script lang="ts">
  import { untrack } from 'svelte';
  import { EUR } from '../../../../engine';
  import { getApp } from '../../../app/app.svelte';
  import { router } from '../../../app/router.svelte';
  import ScreenFrame from '../ui/Frame.svelte';
  import ScreenHeader from '../ui/Header.svelte';
  import {
    Button,
    Card,
    CheckRow,
    DateSheet,
    Field,
    PickerField,
    Segmented,
    Sheet,
  } from '../../../components';
  import { formatAmount } from '../../../format';
  import { formatDayWithYear } from '../../../format-date';
  import { extrasUpdate, readExtras } from '../extras';
  import { LOCALE, m, mp } from '../msg';
  import Footer from '../ui/Footer.svelte';
  import Note from '../ui/Note.svelte';
  import {
    buildEvent,
    NoItemsError,
    eventFormValues,
    itemChoices,
    namesOf,
    selectedFor,
    toggleItem,
    validateEventForm,
    type EventMode,
  } from './event-model';

  const app = getApp();
  const isNew = $derived(router.path === '/settings/events/new');
  const extras = $derived(readExtras(app.settings));
  const stored = $derived(
    isNew
      ? undefined
      : (app.data?.events.find((e) => e.id === router.params.id) ??
          extras.disabledEvents.find((e) => e.id === router.params.id)),
  );
  const parked = $derived(!isNew && extras.disabledEvents.some((e) => e.id === router.params.id));
  $effect(() => {
    if (app.status !== 'ready') return;
    if (!app.data) router.replace('/start');
    else if (!isNew && !stored) router.replace('/settings/events');
  });

  let form = $state(untrack(() => eventFormValues(stored, app.today, router.query)));
  let sheet = $state<'date' | 'end' | 'delete' | undefined>(undefined);
  let failed = $state<'write' | 'no-items' | undefined>(undefined);
  const close = () => (sheet = undefined);

  const items = $derived(app.data?.items ?? []);
  const currency = $derived(app.data?.budget.currency ?? EUR);
  const choices = $derived(itemChoices(items, app.today));
  const selected = $derived(selectedFor(form));
  const errors = $derived(validateEventForm(form));
  const modeOptions = $derived([
    { value: 'activate' as const, label: m('events.form.activate') },
    { value: 'stop' as const, label: m('events.form.stop') },
  ]);

  /** One sentence per effect: "Le 1er mars 2027, « Nouveau loyer » s’active." */
  const sentences = $derived(
    (['activate', 'stop'] as const).flatMap((mode) => {
      const ids = mode === 'activate' ? form.activates : form.stops;
      const names = namesOf(ids, items);
      if (names.length === 0) return [];
      return [
        mp(`events.form.sentence.${mode}`, names.length, {
          date: formatDayWithYear(form.date, LOCALE),
          names: names.join(', '),
        }),
      ];
    }),
  );

  async function save(): Promise<void> {
    if (errors.length > 0 || !app.data) return;
    failed = undefined;
    try {
      const built = buildEvent(
        form,
        stored,
        items.map((p) => p.id),
        [...app.data.events, ...extras.disabledEvents].map((e) => e.id),
      );
      if (parked) {
        await app.updateSettings(
          extrasUpdate({
            disabledEvents: extras.disabledEvents.map((e) => (e.id === built.id ? built : e)),
          }),
        );
      } else {
        await app.update((d) => ({
          ...d,
          events: stored
            ? d.events.map((e) => (e.id === built.id ? built : e))
            : [...d.events, built],
        }));
      }
      router.go('/settings/events');
    } catch (e) {
      failed = e instanceof NoItemsError ? 'no-items' : 'write';
    }
  }

  async function remove(): Promise<void> {
    if (!stored) return;
    if (parked)
      await app.updateSettings(
        extrasUpdate({ disabledEvents: extras.disabledEvents.filter((e) => e.id !== stored.id) }),
      );
    else await app.update((d) => ({ ...d, events: d.events.filter((e) => e.id !== stored.id) }));
    close();
    router.go('/settings/events');
  }
</script>

<ScreenFrame screen="EventForm" state={isNew ? 'new' : 'edit'}>
  <ScreenHeader
    backLabel={m('common.cancel')}
    onback={() => router.go('/settings/events')}
    title={isNew ? m('events.form.new') : m('events.form.edit')}
  />

  <Field size="lg" label={m('events.form.name')} bind:value={form.name} />
  <Segmented
    label={m('events.form.effect')}
    options={modeOptions}
    value={form.mode}
    onchange={(mode: EventMode) => (form = { ...form, mode })}
  />
  <div class="pair">
    <PickerField
      label={m('events.form.date')}
      value={formatDayWithYear(form.date, LOCALE)}
      onclick={() => (sheet = 'date')}
    />
    <PickerField
      label={m('events.form.end')}
      value={form.end ? formatDayWithYear(form.end, LOCALE) : m('events.form.noEnd')}
      empty={form.end === undefined}
      onclick={() => (sheet = 'end')}
    />
  </div>

  <h2 class="group">{m('events.form.items')}</h2>
  <Card radius={20} shadow={0} padding="0">
    {#each choices as c, i (c.id)}
      <CheckRow
        first={i === 0}
        label={c.label}
        checked={selected.includes(c.id)}
        detail={c.day === undefined
          ? m('events.form.itemVariable', { amount: formatAmount(c.amount, currency, LOCALE) })
          : m('events.form.itemDetail', {
              amount: formatAmount(c.amount, currency, LOCALE),
              day: c.day,
            })}
        muted
        onchange={(on) => (form = toggleItem(form, c.id, on))}
      />
    {/each}
  </Card>

  {#if sentences.length > 0}
    <div class="sentences" data-testid="event-sentences">
      {#each sentences as s (s)}<p>{s}</p>{/each}
    </div>
  {/if}
  {#if errors.includes('end')}<Note role="alert">{m('events.error.end')}</Note>{/if}
  {#if failed}<Note role="alert">
      {failed === 'no-items' ? m('events.refused') : m('events.error.save')}
    </Note>{/if}

  {#snippet footer()}
    <Footer bare>
      <Button disabled={errors.length > 0} onclick={save}>
        {isNew ? m('events.form.create') : m('common.save')}
      </Button>
      {#if stored}
        <Button variant="secondary" size="md" onclick={() => (sheet = 'delete')}>
          {m('events.delete')}
        </Button>
      {/if}
    </Footer>
  {/snippet}
</ScreenFrame>

<DateSheet
  open={sheet === 'date'}
  title={m('events.form.date')}
  closeLabel={m('common.close')}
  previousMonthLabel={m('events.date.previous')}
  nextMonthLabel={m('events.date.next')}
  value={form.date}
  onselect={(day) => {
    form.date = day;
    close();
  }}
  onclose={close}
/>
<DateSheet
  open={sheet === 'end'}
  title={m('events.form.end')}
  closeLabel={m('common.close')}
  previousMonthLabel={m('events.date.previous')}
  nextMonthLabel={m('events.date.next')}
  clearLabel={m('events.form.noEnd')}
  value={form.end ?? form.date}
  onselect={(day) => {
    form.end = day;
    close();
  }}
  onclear={() => {
    form.end = undefined;
    close();
  }}
  onclose={close}
/>
<Sheet
  open={sheet === 'delete'}
  title={m('events.delete.title')}
  closeLabel={m('common.close')}
  onclose={close}
>
  <p class="hint">{m('events.delete.body')}</p>
  <button type="button" class="confirm" onclick={remove}>{m('events.delete.confirm')}</button>
  <Button variant="link" onclick={close}>{m('common.cancel')}</Button>
</Sheet>

<style>
  .pair {
    display: grid;
    grid-template-columns: repeat(auto-fit, minmax(9.5rem, 1fr));
    gap: 0.625rem;
  }
  .group {
    margin: 0;
    font-size: 0.9375rem;
    font-weight: 700;
  }
  .sentences {
    display: flex;
    flex-direction: column;
    gap: 0.25rem;
  }
  .sentences p,
  .hint {
    margin: 0;
    font-size: 0.875rem;
    font-weight: 500;
    line-height: 1.4;
    color: var(--text-secondary);
  }
  .confirm {
    min-height: 3.375rem;
    border: var(--border);
    border-radius: 1rem;
    background: var(--coral);
    color: var(--on-accent);
    box-shadow: var(--shadow-4);
    font-family: inherit;
    font-size: 1.0625rem;
    font-weight: 700;
    cursor: pointer;
  }
</style>
