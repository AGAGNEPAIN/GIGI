<script lang="ts">
  import { untrack } from 'svelte';
  import { EUR } from '../../../../engine';
  import { applyKey, entryToMinorUnits } from '../../../amount-entry';
  import { getApp } from '../../../app/app.svelte';
  import { router } from '../../../app/router.svelte';
  import ScreenFrame from '../ui/Frame.svelte';
  import CheckItem from '../ui/CheckItem.svelte';
  import FormField from '../ui/FormField.svelte';
  import FormHeader from '../ui/FormHeader.svelte';
  import {
    Amount,
    Button,
    Card,
    DateSheet,
    Keypad,
    MoneyField,
    PickerField,
    Sheet,
  } from '../../../components';
  import { formatAmount } from '../../../format';
  import { formatDayWithYear } from '../../../format-date';
  import { LOCALE, m } from '../msg';
  import Footer from '../ui/Footer.svelte';
  import Note from '../ui/Note.svelte';
  import { amountToText, currencySymbol } from '../ui/amount-text';
  import {
    buildScenario,
    currentAmount,
    formLiving,
    periodKey,
    removeChange,
    scenarioFormValues,
    setChange,
    toggleRemove,
    validateScenarioForm,
  } from './scenario-model';

  const app = getApp();
  const isNew = $derived(router.path === '/settings/scenarios/new');
  const scenarios = $derived(app.data?.scenarios ?? []);
  const stored = $derived(isNew ? undefined : scenarios.find((s) => s.id === router.params.id));
  $effect(() => {
    if (app.status !== 'ready') return;
    if (!app.data) router.replace('/start');
    else if (!isNew && !stored) router.replace('/settings/scenarios');
  });

  let form = $state(untrack(() => scenarioFormValues(stored, router.query)));
  let sheet = $state<'change' | 'date' | 'delete' | undefined>(undefined);
  let failed = $state(false);
  const close = () => (sheet = undefined);

  const data = $derived(app.data);
  const items = $derived(data?.items ?? []);
  // Variable items, kept from older versions, count nowhere.
  const choices = $derived(items.filter((p) => p.type !== 'variable'));
  const currency = $derived(data?.budget.currency ?? EUR);
  const errors = $derived(validateScenarioForm(form));
  const living = $derived(data ? formLiving(data, form, app.today) : undefined);
  const labelOf = (id: string) => items.find((p) => p.id === id)?.label ?? id;

  // The "change an amount or a date" sheet: pick an item, type its new amount, say from when.
  let changeItem = $state<string | undefined>(undefined);
  let changeText = $state('');
  let changeFrom = $state(untrack(() => app.today));
  const changeUnits = $derived(entryToMinorUnits(changeText, currency.exponent));
  const changeValid = $derived(
    changeItem !== undefined && changeUnits !== undefined && changeUnits >= 0,
  );
  function openChange(): void {
    changeItem = undefined;
    changeText = '';
    changeFrom = app.today;
    sheet = 'change';
  }
  function pickItem(id: string): void {
    changeItem = id;
    const item = items.find((p) => p.id === id);
    const existing = form.changes.find((c) => c.itemId === id);
    changeText = amountToText(
      existing?.amount ?? (item ? currentAmount(item, app.today) : 0),
      currency.exponent,
    );
  }
  function addChange(): void {
    if (!changeValid || changeItem === undefined || changeUnits === undefined) return;
    form = setChange(form, {
      itemId: changeItem,
      amount: changeUnits,
      effectiveFrom: changeFrom,
    });
    close();
  }

  async function save(): Promise<void> {
    if (errors.length > 0) return;
    failed = false;
    const built = buildScenario(
      form,
      stored,
      items.map((p) => p.id),
      scenarios.map((s) => s.id),
    );
    try {
      await app.update((d) => ({
        ...d,
        scenarios: stored
          ? d.scenarios.map((s) => (s.id === built.id ? built : s))
          : [...d.scenarios, built],
      }));
      router.go('/settings/scenarios');
    } catch {
      failed = true;
    }
  }

  async function remove(): Promise<void> {
    if (!stored) return;
    await app.update((d) => ({ ...d, scenarios: d.scenarios.filter((s) => s.id !== stored.id) }));
    close();
    router.go('/settings/scenarios');
  }
</script>

<ScreenFrame screen="ScenarioForm" state={isNew ? 'new' : 'edit'} top={0.75} gap={0.75}>
  <FormHeader
    backLabel={m('common.cancel')}
    onback={() => router.go('/settings/scenarios')}
    title={isNew ? m('scenarios.form.new') : m('scenarios.form.edit')}
  />

  <FormField label={m('scenarios.form.name')} bind:value={form.name} />
  <Card radius={22} shadow={0} padding="0 1rem">
    <div class="start">
      <span class="start-title">{m('scenarios.form.start')}</span>
      <span class="start-sub">{m('scenarios.form.startSub')}</span>
    </div>
  </Card>

  <h2 class="group">{m('scenarios.form.changes')}</h2>
  <Card radius={22} padding="0">
    {#each choices as p, i (p.id)}
      <CheckItem
        first={i === 0}
        label={m('scenarios.form.remove', { label: p.label })}
        checked={form.remove.includes(p.id)}
        detail={m(`scenarios.form.per.${periodKey(p.periodicity)}`, {
          amount: formatAmount(currentAmount(p, app.today), currency, LOCALE),
          n: p.n ?? 1,
        })}
        onchange={(on) => (form = toggleRemove(form, p.id, on))}
      />
    {/each}
    {#each form.changes as c (c.itemId)}
      <CheckItem
        label={m('scenarios.form.changed', { label: labelOf(c.itemId) })}
        checked
        detail={c.effectiveFrom
          ? m('scenarios.form.changedFrom', {
              amount: formatAmount(c.amount ?? 0, currency, LOCALE),
              date: formatDayWithYear(c.effectiveFrom, LOCALE),
            })
          : formatAmount(c.amount ?? 0, currency, LOCALE)}
        onchange={() => (form = removeChange(form, c.itemId))}
      />
    {/each}
  </Card>
  <Button variant="dashed" size="md" onclick={openChange}>{m('scenarios.form.change')}</Button>

  <Card radius={22} shadow={0} padding="0 1rem">
    <div class="low">
      <span>{m('scenarios.form.living')}</span>
      <span class="low-value" data-testid="form-living">
        {#if living === undefined}
          {m('scenarios.noLiving')}
        {:else}
          <Amount units={living} {currency} negativeWord={m('common.negativeWord')} />
        {/if}
      </span>
    </div>
  </Card>
  {#if failed}<Note role="alert">{m('scenarios.error.save')}</Note>{/if}

  {#snippet footer()}
    <Footer bare>
      <Button disabled={errors.length > 0} onclick={save}>
        {isNew ? m('scenarios.form.create') : m('common.save')}
      </Button>
      {#if stored}
        <Button variant="secondary" size="md" onclick={() => (sheet = 'delete')}>
          {m('scenarios.delete')}
        </Button>
      {/if}
    </Footer>
  {/snippet}
</ScreenFrame>

<Sheet
  open={sheet === 'change'}
  title={m('scenarios.change.title')}
  closeLabel={m('common.close')}
  onclose={() => {
    // Opening the date sheet closes this one programmatically: only a real close clears the state.
    if (sheet === 'change') close();
  }}
>
  <div class="pick" role="group" aria-label={m('scenarios.change.item')}>
    {#each choices as p (p.id)}
      <button
        type="button"
        aria-pressed={changeItem === p.id}
        class:on={changeItem === p.id}
        onclick={() => pickItem(p.id)}
      >
        {p.label}
      </button>
    {/each}
  </div>
  {#if changeItem !== undefined}
    <MoneyField
      label={m('scenarios.change.amount')}
      variant="compact"
      keypad
      currencySymbol={currencySymbol(currency)}
      bind:value={changeText}
    />
    <Keypad
      minusLabel={m('amount.minus')}
      backspaceLabel={m('amount.backspace')}
      decimalLabel={m('amount.decimal')}
      onpress={(key) => (changeText = applyKey(changeText, key, currency.exponent))}
    />
    <PickerField
      label={m('scenarios.change.from')}
      value={formatDayWithYear(changeFrom, LOCALE)}
      onclick={() => (sheet = 'date')}
    />
  {/if}
  <Button disabled={!changeValid} onclick={addChange}>{m('scenarios.change.add')}</Button>
</Sheet>

<DateSheet
  open={sheet === 'date'}
  title={m('scenarios.change.from')}
  closeLabel={m('common.close')}
  previousMonthLabel={m('scenarios.date.previous')}
  nextMonthLabel={m('scenarios.date.next')}
  value={changeFrom}
  onselect={(day) => {
    changeFrom = day;
    sheet = 'change';
  }}
  onclose={() => (sheet = 'change')}
/>

<Sheet
  open={sheet === 'delete'}
  title={m('scenarios.delete.title')}
  closeLabel={m('common.close')}
  onclose={close}
>
  <p class="hint">{m('scenarios.delete.body')}</p>
  <button data-cue="delete" type="button" class="confirm" onclick={remove}>
    {m('scenarios.delete.confirm')}
  </button>
  <Button variant="link" onclick={close}>{m('common.cancel')}</Button>
</Sheet>

<style>
  .group {
    margin: 0 0 -0.25rem;
    font-size: 0.9375rem;
    font-weight: 700;
  }
  .start {
    min-height: 3.5rem;
    display: flex;
    flex-direction: column;
    justify-content: center;
  }
  .start-title {
    font-size: 0.9375rem;
    font-weight: 600;
  }
  .start-sub,
  .hint {
    margin: 0;
    font-size: 0.8125rem;
    font-weight: 500;
    color: var(--text-secondary);
  }
  .low {
    display: flex;
    align-items: center;
    justify-content: space-between;
    gap: 0.75rem;
    min-height: 3.25rem;
    font-size: 0.9375rem;
    font-weight: 600;
  }
  .low-value {
    font-size: 1.25rem;
    font-weight: 700;
    white-space: nowrap;
    background: var(--mint);
    color: var(--on-accent);
    border: 2px solid var(--border-color);
    border-radius: 0.625rem;
    padding: 0.125rem 0.5rem;
  }
  .pick {
    display: flex;
    flex-wrap: wrap;
    gap: 0.5rem;
  }
  .pick button {
    min-height: var(--min-target);
    border: 2px solid var(--border-color);
    border-radius: 0.75rem;
    background: var(--card);
    color: var(--ink);
    font-family: inherit;
    font-size: 0.9375rem;
    font-weight: 600;
    padding: 0 0.75rem;
    cursor: pointer;
  }
  .pick button.on {
    background: var(--violet);
    color: var(--on-violet);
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
