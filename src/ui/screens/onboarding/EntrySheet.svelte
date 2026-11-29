<script lang="ts">
  import { untrack } from 'svelte';
  import type { Currency } from '../../../engine';
  import { Button, DayGrid, Field, MoneyField, Segmented, Sheet } from '../../components';
  import { t } from '../../i18n/index.svelte';
  import { okAmount, type EntryPeriodicity } from './onboarding-state';
  import { currencySymbol, textToUnits, unitsToText, type EntryValue } from './view-model';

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

  let label = $state('');
  let amountText = $state('');
  let day = $state(1);
  let periodicity = $state<EntryPeriodicity>('monthly');
  let type = $state<'base' | 'bonus'>('base');

  // Each time the sheet opens, the form starts from the entry being edited.
  $effect(() => {
    if (!open) return;
    untrack(() => {
      label = initial.label;
      amountText = unitsToText(initial.amount, currency.exponent);
      day = initial.day;
      periodicity = initial.periodicity ?? 'monthly';
      type = initial.type ?? 'base';
    });
  });

  const amount = $derived(textToUnits(amountText, currency.exponent));
  const tooLarge = $derived(amount !== undefined && amount > 0 && !okAmount(amount));
  const valid = $derived(label.trim() !== '' && amount !== undefined && okAmount(amount));

  function save() {
    if (!valid || amount === undefined) return;
    onsave({ label: label.trim(), amount, day, periodicity, type });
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
