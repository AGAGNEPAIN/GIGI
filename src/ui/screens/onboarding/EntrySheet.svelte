<script lang="ts">
  import { untrack } from 'svelte';
  import type { Currency } from '../../../engine';
  import {
    Button,
    DateSheet,
    DayGrid,
    Field,
    MoneyField,
    OptionSheet,
    PickerField,
    Segmented,
    Sheet,
  } from '../../components';
  import type { Day } from '../../../engine';
  import { formatDayWithYear } from '../../format-date';
  import { t } from '../../i18n/index.svelte';
  import { isMonthNumber, okAmount, type EntryPeriodicity } from './onboarding-state';
  import { uiLocale } from './labels';
  import { getSession } from './session.svelte';
  import {
    currencySymbol,
    monthName,
    textToUnits,
    unitsToText,
    type EntryValue,
  } from './view-model';

  interface Props {
    open: boolean;
    /** What is being edited: an income, a fixed charge or a monthly envelope (no day, no periodicity). */
    kind: 'income' | 'charge' | 'variable';
    title: string;
    /** Free entries have an editable label; template entries keep theirs. */
    labelEditable: boolean;
    initial: Partial<Omit<EntryValue, 'amount'>> & {
      label: string;
      amount: number | null;
      day: number;
    };
    currency: Currency;
    locale: string;
    removable?: boolean;
    onsave: (value: EntryValue) => void;
    onremove?: () => void;
    onclose: () => void;
  }
  let {
    open,
    kind,
    title,
    labelEditable,
    initial,
    currency,
    locale,
    removable = false,
    onsave,
    onremove,
    onclose,
  }: Props = $props();

  const session = getSession();
  let label = $state('');
  let amountText = $state('');
  let day = $state(1);
  let periodicity = $state<EntryPeriodicity>('monthly');
  let type = $state<'base' | 'bonus'>('base');
  /** Month of the next due date (1 to 12), asked when the periodicity is not monthly. */
  let month = $state<number | undefined>();
  let pickingMonth = $state(false);
  /** Optional last day of a fixed charge (a loan or a limited subscription). */
  let end = $state<Day | undefined>();
  let pickingEnd = $state(false);

  // Each time the sheet opens, the form starts from the entry being edited.
  $effect(() => {
    if (!open) return;
    untrack(() => {
      label = initial.label;
      amountText = unitsToText(initial.amount, currency.exponent);
      day = initial.day;
      periodicity = initial.periodicity ?? 'monthly';
      type = initial.type ?? 'base';
      month = isMonthNumber(initial.month) ? initial.month : undefined;
      pickingMonth = false;
      end = initial.end;
      pickingEnd = false;
    });
  });

  const amount = $derived(textToUnits(amountText, currency.exponent));
  const tooLarge = $derived(amount !== undefined && amount > 0 && !okAmount(amount));
  const monthRequired = $derived(kind !== 'variable' && periodicity !== 'monthly');
  const monthText = (m: number) => monthName(`2000-${String(m).padStart(2, '0')}`, uiLocale());
  const valid = $derived(
    label.trim() !== '' &&
      amount !== undefined &&
      okAmount(amount) &&
      (!monthRequired || isMonthNumber(month)),
  );

  function save() {
    if (!valid || amount === undefined) return;
    onsave({
      label: label.trim(),
      amount,
      day,
      periodicity,
      type,
      ...(monthRequired && month !== undefined ? { month } : {}),
      ...(kind === 'charge' && end !== undefined ? { end } : {}),
    });
  }
</script>

<Sheet {open} {title} closeLabel={t('common.close')} {onclose}>
  <form
    class="form"
    onsubmit={(e) => {
      e.preventDefault();
      save();
    }}
  >
    {#if labelEditable}
      <Field label={t('onboarding.entry.label')} bind:value={label} />
    {/if}
    <MoneyField
      label={kind === 'variable'
        ? t('onboarding.entry.amountPerMonth')
        : t('onboarding.entry.amount')}
      bind:value={amountText}
      currencySymbol={currencySymbol(currency, locale)}
      variant="compact"
    />
    {#if tooLarge}<p class="error" role="alert">{t('onboarding.entry.amountTooLarge')}</p>{/if}
    {#if kind !== 'variable'}
      <DayGrid
        label={kind === 'income' ? t('onboarding.entry.incomeDay') : t('onboarding.entry.day')}
        bind:value={day}
      />
      <Segmented
        label={t('onboarding.entry.periodicity')}
        bind:value={periodicity}
        options={[
          { value: 'monthly', label: t('onboarding.entry.monthly') },
          { value: 'quarterly', label: t('onboarding.entry.quarterly') },
          { value: 'yearly', label: t('onboarding.entry.yearly') },
        ]}
      />
    {/if}
    {#if monthRequired}
      <PickerField
        label={t('onboarding.entry.dueMonth')}
        value={month === undefined ? t('onboarding.entry.dueMonthPlaceholder') : monthText(month)}
        empty={month === undefined}
        onclick={() => (pickingMonth = true)}
      />
    {/if}
    {#if kind === 'charge'}
      <PickerField
        label={t('onboarding.entry.end')}
        value={end === undefined ? t('onboarding.entry.endNone') : formatDayWithYear(end)}
        empty={end === undefined}
        onclick={() => (pickingEnd = true)}
      />
      {#if end !== undefined}
        <Button variant="link" onclick={() => (end = undefined)}>
          {t('onboarding.entry.endClear')}
        </Button>
      {/if}
    {/if}
    {#if kind === 'income'}
      <Segmented
        label={t('onboarding.entry.incomeType')}
        bind:value={type}
        options={[
          { value: 'base', label: t('onboarding.entry.base') },
          { value: 'bonus', label: t('onboarding.entry.bonus') },
        ]}
      />
    {/if}
    <Button type="submit" disabled={!valid}>{t('common.save')}</Button>
    {#if removable && onremove}
      <Button variant="link" onclick={onremove}>{t('common.delete')}</Button>
    {/if}
  </form>
</Sheet>
<OptionSheet
  open={open && pickingMonth}
  title={t('onboarding.entry.dueMonth')}
  closeLabel={t('common.close')}
  options={Array.from({ length: 12 }, (_, i) => ({
    value: String(i + 1),
    label: monthText(i + 1),
  }))}
  value={month === undefined ? undefined : String(month)}
  onselect={(v) => {
    month = Number(v);
    pickingMonth = false;
  }}
  onclose={() => (pickingMonth = false)}
/>

{#if open && kind === 'charge'}
  <DateSheet
    open={pickingEnd}
    title={t('onboarding.entry.end')}
    closeLabel={t('common.close')}
    value={end ?? session.today}
    previousMonthLabel={t('onboarding.sheet.previousMonth')}
    nextMonthLabel={t('onboarding.sheet.nextMonth')}
    onselect={(d) => {
      end = d;
      pickingEnd = false;
    }}
    onclose={() => (pickingEnd = false)}
  />
{/if}

<style>
  .form {
    display: flex;
    flex-direction: column;
    gap: 0.75rem;
  }
  .error {
    margin: -0.375rem 0 0;
    font-size: 0.875rem;
    font-weight: 600;
  }
</style>
