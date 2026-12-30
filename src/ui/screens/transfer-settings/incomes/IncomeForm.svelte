<script lang="ts">
  import { untrack } from 'svelte';
  import {
    alignMonthStart,
    EUR,
    forgetIncome,
    removeArrival,
    type Month,
  } from '../../../../engine';
  import { parseAmount } from '../../../../import-export';
  import { getApp } from '../../../app/app.svelte';
  import { router } from '../../../app/router.svelte';
  import ScreenFrame from '../ui/Frame.svelte';
  import FormField from '../ui/FormField.svelte';
  import FormHeader from '../ui/FormHeader.svelte';
  import FormPicker from '../ui/FormPicker.svelte';
  import FormSegmented from '../ui/FormSegmented.svelte';
  import { Button, Card, DateSheet, DayGrid, OptionSheet, Sheet } from '../../../components';
  import { formatAmount } from '../../../format';
  import { formatDayWithYear, formatMonthShort } from '../../../format-date';
  import { LOCALE, m } from '../msg';
  import Footer from '../ui/Footer.svelte';
  import Note from '../ui/Note.svelte';
  import { amountToText, currencySymbol } from '../ui/amount-text';
  import { dayText } from '../ui/day-text';
  import {
    buildIncome,
    historyLines,
    incomeAmountAlert,
    incomeFormValues,
    incomeHistory,
    proposedEarliest,
    validateIncomeForm,
    withPeriodicity,
    withType,
    type IncomePeriodicity,
    type IncomeType,
  } from './income-model';

  const app = getApp();
  const isNew = $derived(router.path === '/settings/incomes/new');
  // The last segment, not `router.params`: the flow map's concrete path is listed as an exact route (see index.ts).
  const incomeId = $derived(router.path.split('/').at(-1));
  const existing = $derived(isNew ? undefined : app.data?.incomes.find((r) => r.id === incomeId));
  // Opened from the monthly table (`?back=table`), the form leads back to it; otherwise to the list of incomes.
  const returnTo = untrack(() => (router.query.back === 'table' ? '/table' : '/settings/incomes'));
  $effect(() => {
    if (app.status !== 'ready') return;
    if (!app.data) router.replace('/start');
    else if (!isNew && !existing) router.replace(returnTo);
  });

  const currency = $derived(app.data?.budget.currency ?? EUR);
  // The form starts from the stored income (or empty) and is edited locally until "Enregistrer".
  let form = $state(untrack(() => incomeFormValues(existing, app.today)));
  let amountText = $state(
    untrack(() => (form.amount === undefined ? '' : amountToText(form.amount, currency.exponent))),
  );
  type SheetName = 'type' | 'periodicity' | 'day' | 'earliest' | 'start' | 'end' | 'delete';
  let sheet = $state<SheetName | undefined>(undefined);
  let failed = $state(false);

  const amount = $derived(parseAmount(amountText, currency.exponent));
  const values = $derived({ ...form, amount });
  const errors = $derived(validateIncomeForm(values));
  const history = $derived(
    existing ? incomeHistory(existing, app.today, undefined, app.data?.budget.periodStartDay) : [],
  );
  const alert = $derived(incomeAmountAlert(history, amount));
  const lines = $derived(existing ? historyLines(existing) : []);
  const oneOff = $derived(form.periodicity === 'one-off');

  const typeOptions = $derived([
    { value: 'base' as const, label: m('incomes.type.base') },
    { value: 'bonus' as const, label: m('incomes.type.bonus') },
    { value: 'one-off' as const, label: m('incomes.type.oneOff') },
  ]);
  const typeLabel = $derived(typeOptions.find((o) => o.value === form.type)?.label ?? '');
  const periodicityOptions = $derived(
    (['monthly', 'quarterly', 'yearly', 'one-off'] as const).map((p) => ({
      value: p,
      label: m(`incomes.periodicity.${p}`),
    })),
  );
  const periodicityLabel = $derived(
    form.periodicity === 'every-n-months'
      ? m('incomes.periodicity.every', { n: form.n ?? 1 })
      : m(`incomes.periodicity.${form.periodicity}`),
  );
  const monthText = (month: string) => `${formatMonthShort(month, LOCALE)} ${month.slice(0, 4)}`;
  const varying = $derived(!oneOff && form.earliestDay !== undefined);
  const whenOptions = $derived([
    { value: 'fixed' as const, label: m('incomes.form.fixedDay') },
    { value: 'varies' as const, label: m('incomes.form.varies') },
  ]);
  /** The last days it really arrived, newest first: an arrival confirmed by mistake is undone here. */
  const arrivals = $derived(
    (app.data?.arrivals ?? [])
      .filter((a) => a.incomeId === existing?.id)
      .sort((a, b) => (a.date < b.date ? 1 : -1))
      .slice(0, 3),
  );
  const undoArrival = (month: Month) =>
    app.update((d) => (existing ? removeArrival(d, existing.id, month) : d));
  const close = () => (sheet = undefined);

  async function save(): Promise<void> {
    if (errors.length > 0) return;
    failed = false;
    try {
      await app.update((d) => {
        const built = buildIncome(
          values,
          existing,
          app.today,
          d.incomes.map((r) => r.id),
          d.budget.periodStartDay,
        );
        return alignMonthStart({
          ...d,
          incomes: existing
            ? d.incomes.map((r) => (r.id === existing.id ? built : r))
            : [...d.incomes, built],
        });
      });
      router.go(returnTo);
    } catch {
      failed = true;
    }
  }

  async function remove(): Promise<void> {
    if (!existing) return;
    await app.update((d) => forgetIncome(d, existing.id));
    close();
    router.go(returnTo);
  }
</script>

<ScreenFrame screen="IncomeForm" state={isNew ? 'new' : 'edit'} top={0.75} gap={0.75}>
  <FormHeader
    backLabel={m('common.cancel')}
    onback={() => router.go(returnTo)}
    title={isNew ? m('incomes.form.new') : m('incomes.form.edit')}
  />

  <div class="head">
    <FormField label={m('incomes.form.label')} bind:value={form.label} />
    <FormPicker label={m('incomes.form.type')} value={typeLabel} onclick={() => (sheet = 'type')} />
  </div>
  <FormSegmented
    label={m('incomes.form.typeGroup')}
    options={typeOptions}
    value={form.type}
    onchange={(type: IncomeType) => (form = withType(form, type))}
  />
  <div class="pair">
    <FormField
      label={m('incomes.form.amount')}
      suffix={currencySymbol(currency)}
      bind:value={amountText}
    />
    <FormPicker
      label={m('incomes.form.periodicity')}
      value={periodicityLabel}
      onclick={() => (sheet = 'periodicity')}
    />
  </div>
  {#if !oneOff}
    <h2 class="when">{m('incomes.form.when')}</h2>
    <FormSegmented
      label={m('incomes.form.when')}
      options={whenOptions}
      value={varying ? 'varies' : 'fixed'}
      onchange={(when: 'fixed' | 'varies') =>
        (form = {
          ...form,
          earliestDay:
            when === 'fixed' ? undefined : (form.earliestDay ?? proposedEarliest(form.day)),
        })}
    />
  {/if}
  <div class="pair">
    {#if varying}
      <FormPicker
        label={m('incomes.form.earliest')}
        value={m('incomes.form.dayValue', { day: form.earliestDay ?? form.day })}
        onclick={() => (sheet = 'earliest')}
      />
    {/if}
    {#if !oneOff}
      <FormPicker
        label={m(varying ? 'incomes.form.latest' : 'incomes.form.day')}
        value={m('incomes.form.dayValue', { day: form.day })}
        onclick={() => (sheet = 'day')}
      />
    {/if}
    <FormPicker
      label={oneOff ? m('incomes.form.date') : m('incomes.form.start')}
      value={dayText(form.start, LOCALE)}
      onclick={() => (sheet = 'start')}
    />
  </div>

  {#if alert}
    <div class="alert" role="status" data-testid="amount-alert" data-direction={alert.direction}>
      {m(`incomes.alert.${alert.direction}`, {
        median: formatAmount(alert.median, currency, LOCALE),
      })}
    </div>
  {:else}
    <Note>{m(varying ? 'incomes.form.variesHint' : 'incomes.form.hint')}</Note>
  {/if}
  {#if errors.includes('end')}<Note role="alert">{m('incomes.error.end')}</Note>{/if}
  {#if failed}<Note role="alert">{m('incomes.error.save')}</Note>{/if}

  {#if lines.length > 1}
    <Card radius={22} padding="0.625rem 1rem">
      <h2 class="history-title">{m('incomes.history')}</h2>
      {#each lines as line (line.from)}
        <div class="line">
          <span class="line-amount">{formatAmount(line.amount, currency, LOCALE)}</span>
          <span class="line-range">
            {#if line.to === undefined}
              {m('incomes.history.since', { from: monthText(line.from) })}
            {:else if line.to === line.from}
              {m('incomes.history.in', { from: monthText(line.from) })}
            {:else}
              {m('incomes.history.between', { from: monthText(line.from), to: monthText(line.to) })}
            {/if}
          </span>
        </div>
      {/each}
    </Card>
  {/if}

  {#if arrivals.length > 0}
    <Card radius={22} padding="0.625rem 1rem">
      <h2 class="history-title">{m('incomes.arrivals')}</h2>
      {#each arrivals as a (a.month)}
        <div class="line arrival">
          <span>{formatDayWithYear(a.date, LOCALE)}</span>
          <button
            type="button"
            aria-label={m('incomes.arrivals.undoLabel', {
              date: formatDayWithYear(a.date, LOCALE),
            })}
            onclick={() => undoArrival(a.month)}
          >
            {m('incomes.arrivals.undo')}
          </button>
        </div>
      {/each}
    </Card>
  {/if}

  {#if !oneOff}
    <div class="end">
      <FormPicker
        label={m('incomes.form.end')}
        value={form.end ? dayText(form.end, LOCALE) : m('incomes.form.noEnd')}
        onclick={() => (sheet = 'end')}
      />
    </div>
  {/if}

  {#snippet footer()}
    <Footer bare>
      <Button disabled={errors.length > 0} onclick={save}>{m('common.save')}</Button>
      {#if existing}
        <Button variant="secondary" size="md" onclick={() => (sheet = 'delete')}>
          {m('incomes.delete')}
        </Button>
      {/if}
    </Footer>
  {/snippet}
</ScreenFrame>

<OptionSheet
  open={sheet === 'type'}
  title={m('incomes.form.type')}
  closeLabel={m('common.close')}
  options={typeOptions}
  value={form.type}
  onselect={(type: IncomeType) => {
    form = withType(form, type);
    close();
  }}
  onclose={close}
/>

<OptionSheet
  open={sheet === 'periodicity'}
  title={m('incomes.form.periodicity')}
  closeLabel={m('common.close')}
  options={periodicityOptions}
  value={form.periodicity === 'every-n-months' ? undefined : form.periodicity}
  onselect={(p: IncomePeriodicity) => {
    form = withPeriodicity(form, p);
    close();
  }}
  onclose={close}
/>

<Sheet
  open={sheet === 'earliest'}
  title={m('incomes.form.earliest')}
  closeLabel={m('common.close')}
  onclose={close}
>
  <DayGrid
    label={m('incomes.form.earliest')}
    value={form.earliestDay ?? form.day}
    onchange={(day) => {
      form.earliestDay = day;
      close();
    }}
  />
</Sheet>

<Sheet
  open={sheet === 'day'}
  title={m(varying ? 'incomes.form.latest' : 'incomes.form.day')}
  closeLabel={m('common.close')}
  onclose={close}
>
  <DayGrid
    label={m(varying ? 'incomes.form.latest' : 'incomes.form.day')}
    value={form.day}
    onchange={(day) => {
      form.day = day;
      close();
    }}
  />
</Sheet>

<DateSheet
  open={sheet === 'start'}
  title={oneOff ? m('incomes.form.date') : m('incomes.form.start')}
  closeLabel={m('common.close')}
  previousMonthLabel={m('incomes.date.previous')}
  nextMonthLabel={m('incomes.date.next')}
  value={form.start}
  onselect={(day) => {
    form.start = day;
    close();
  }}
  onclose={close}
/>
<DateSheet
  open={sheet === 'end'}
  title={m('incomes.form.end')}
  closeLabel={m('common.close')}
  previousMonthLabel={m('incomes.date.previous')}
  nextMonthLabel={m('incomes.date.next')}
  clearLabel={m('incomes.form.noEnd')}
  value={form.end ?? form.start}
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
  title={m('incomes.delete.title')}
  closeLabel={m('common.close')}
  onclose={close}
>
  <p class="hint">{m('incomes.delete.body')}</p>
  <button data-cue="delete" type="button" class="confirm" onclick={remove}>
    {m('incomes.delete.confirm')}
  </button>
  <Button variant="link" onclick={close}>{m('common.cancel')}</Button>
</Sheet>

<style>
  .pair {
    display: grid;
    grid-template-columns: repeat(auto-fit, minmax(9.5rem, 1fr));
    gap: 0.625rem;
  }
  .head {
    display: grid;
    grid-template-columns: minmax(0, 1.3fr) minmax(0, 1fr);
    gap: 0.625rem;
  }
  .end {
    display: grid;
    grid-template-columns: minmax(0, 1fr) minmax(0, 1fr);
    gap: 0.625rem;
  }
  .hint {
    margin: 0;
    font-size: 0.8125rem;
    font-weight: 500;
    line-height: 1.4;
    color: var(--text-secondary);
  }
  .alert {
    border: 1.5px dashed var(--border-color);
    border-radius: 0.875rem;
    background: var(--yellow);
    color: var(--on-accent);
    padding: 0.5rem 0.75rem;
    font-size: 0.8125rem;
    font-weight: 600;
    line-height: 1.35;
  }
  .when {
    margin: 0.25rem 0 -0.25rem;
    font-size: 0.9375rem;
    font-weight: 700;
  }
  .arrival {
    align-items: center;
  }
  .arrival button {
    min-height: var(--min-target);
    margin-right: -0.375rem;
    padding: 0 0.375rem;
    border: 0;
    background: transparent;
    color: var(--violet-text);
    font: inherit;
    font-weight: 700;
    cursor: pointer;
  }
  .history-title {
    margin: 0 0 0.375rem;
    font-size: 0.875rem;
    font-weight: 700;
  }
  .line {
    display: flex;
    justify-content: space-between;
    gap: 0.75rem;
    font-size: 0.875rem;
    font-weight: 600;
  }
  .line + .line {
    padding-top: 0.25rem;
  }
  .line-range {
    font-weight: 500;
    color: var(--text-secondary);
    text-align: right;
  }
  .confirm {
    min-height: 3.375rem;
    border: var(--outline);
    border-radius: 1rem;
    background: var(--coral);
    color: var(--on-accent);
    box-shadow: var(--shadow);
    font-family: inherit;
    font-size: 1.0625rem;
    font-weight: 700;
    cursor: pointer;
  }
</style>
