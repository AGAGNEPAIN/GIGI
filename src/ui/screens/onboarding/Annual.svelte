<script lang="ts">
  import {
    Button,
    Card,
    DayGrid,
    Field,
    MoneyField,
    OptionSheet,
    PickerField,
    Sheet,
    Toggle,
  } from '../../components';
  import { monthOf } from '../../../engine';
  import { formatAmount } from '../../format';
  import { t } from '../../i18n/index.svelte';
  import Note from './Note.svelte';
  import OnboardingFrame from './OnboardingFrame.svelte';
  import Rows from './Rows.svelte';
  import { dayLabel, uiLocale } from './labels';
  import { okAmount, removeAnnual, upsertAnnual, validateStep } from './onboarding-state';
  import { getSession } from './session.svelte';
  import { ANNUAL_CATEGORY } from './templates';
  import {
    currencySymbol,
    monthName,
    spreadPreview,
    textToUnits,
    unitsToText,
    type SpreadPreview,
  } from './view-model';

  const session = getSession();
  const currency = $derived(session.state.currency);
  const locale = $derived(session.state.numberFormat);
  const monthNo = Number(monthOf(session.today).slice(5, 7));

  // The form edits one expense at a time: a new one, or one picked from the list.
  let editingId = $state<string | undefined>();
  let label = $state('');
  let amountText = $state('');
  let month = $state(monthNo);
  let day = $state(1);
  let spread = $state(false);
  let installments = $state(10);
  let picking = $state<'month' | 'day' | undefined>();

  const amount = $derived(textToUnits(amountText, currency.exponent));
  const blank = $derived(label.trim() === '' && amountText.trim() === '');
  const filled = $derived(label.trim() !== '' && amount !== undefined && okAmount(amount));
  const tooLarge = $derived(amount !== undefined && amount > 0 && !okAmount(amount));
  const preview = $derived<SpreadPreview | undefined>(
    spread && amount !== undefined
      ? spreadPreview({ amount, month, day, spread: installments }, session.today, currency)
      : undefined,
  );
  const monthText = (m: number) => monthName(`2000-${String(m).padStart(2, '0')}`, uiLocale());
  const months = Array.from({ length: 12 }, (_, i) => i + 1);
  const issues = $derived(validateStep('annual', session.state, session.today));

  function reset() {
    editingId = undefined;
    label = '';
    amountText = '';
    month = monthNo;
    day = 1;
    spread = false;
    installments = 10;
  }
  function load(id: string) {
    const e = session.state.annuals.find((x) => x.id === id);
    if (!e) return;
    editingId = id;
    label = e.label;
    amountText = unitsToText(e.amount, currency.exponent);
    month = e.month;
    day = e.day;
    spread = e.spread !== null;
    installments = e.spread ?? 10;
  }
  /** Saves the form as an expense (when it is complete) and clears it. */
  function commit() {
    if (!filled || amount === undefined) return;
    const id = editingId;
    const entry = {
      id,
      label: label.trim(),
      category: t(ANNUAL_CATEGORY),
      amount,
      month,
      day,
      spread: spread ? installments : null,
    };
    session.change((s) => upsertAnnual(s, entry));
    reset();
  }
  async function proceed() {
    if (filled) commit();
    await session.next('annual');
  }
  /** Back keeps a filled form: it is committed as an expense before leaving (an incomplete one is dropped). */
  async function back() {
    if (filled) commit();
    await session.back('annual');
  }
  /** "Passer" discards the form that was not committed, and the invalid expenses. */
  async function skip() {
    reset();
    await session.skip('annual');
  }
</script>

<OnboardingFrame
  screen="OnboardingAnnual"
  step="annual"
  title={t('onboarding.annual.title')}
  subtitle={t('onboarding.annual.lead')}
  canContinue={(blank || filled) && issues.length === 0}
  hint={t('onboarding.annual.hint')}
  oncontinue={proceed}
  onskip={skip}
  onback={back}
>
  <Rows
    selected={editingId}
    rows={session.state.annuals.map((e) => ({
      id: e.id,
      label: e.label,
      detail: t(e.spread === null ? 'onboarding.annual.rowOnce' : 'onboarding.annual.rowSpread', {
        amount: formatAmount(e.amount, currency, locale),
        month: monthText(e.month).toLowerCase(),
        day: dayLabel(e.day),
        count: e.spread ?? 0,
      }),
    }))}
    onselect={load}
  />

  <Card radius={22} padding="0.875rem 1rem">
    <div class="form">
      <Field label={t('onboarding.entry.label')} bind:value={label} />
      <MoneyField
        label={t('onboarding.entry.amount')}
        bind:value={amountText}
        currencySymbol={currencySymbol(currency, locale)}
        variant="compact"
      />
      {#if tooLarge}<p class="error" role="alert">{t('onboarding.entry.amountTooLarge')}</p>{/if}
      <div class="two">
        <PickerField
          label={t('onboarding.annual.month')}
          value={monthText(month)}
          onclick={() => (picking = 'month')}
        />
        <PickerField
          label={t('onboarding.annual.day')}
          value={t('onboarding.annual.dayValue', { day: dayLabel(day) })}
          onclick={() => (picking = 'day')}
        />
      </div>
      <Toggle label={t('onboarding.annual.spread')} bind:checked={spread} />
      {#if spread}
        <div class="stepper">
          <span class="stepper-label" id="installments-label">
            {t('onboarding.annual.installments')}
          </span>
          <span class="controls" role="group" aria-labelledby="installments-label">
            <button
              type="button"
              aria-label={t('onboarding.annual.less')}
              disabled={installments <= 2}
              onclick={() => (installments = Math.max(2, installments - 1))}
            >
              −
            </button>
            <output>{installments}</output>
            <button
              type="button"
              aria-label={t('onboarding.annual.more')}
              disabled={installments >= 24}
              onclick={() => (installments = Math.min(24, installments + 1))}
            >
              +
            </button>
          </span>
        </div>
      {/if}
    </div>
  </Card>

  {#if preview}
    <Note>
      {t(preview.even ? 'onboarding.annual.previewEven' : 'onboarding.annual.previewUneven', {
        count: preview.count,
        amount: formatAmount(preview.perInstallment, currency, locale),
        from: monthName(preview.firstMonth, uiLocale()).toLowerCase(),
        to: monthName(preview.lastMonth, uiLocale()).toLowerCase(),
        total: formatAmount(preview.total, currency, locale),
      })}
    </Note>
  {/if}

  {#if filled}
    <Button variant="dashed" size="md" onclick={commit}>
      {editingId ? t('onboarding.annual.update') : t('onboarding.annual.add')}
    </Button>
  {/if}
  {#if editingId}
    <Button
      variant="link"
      onclick={() => {
        const id = editingId!;
        session.change((s) => removeAnnual(s, id));
        reset();
      }}
    >
      {t('common.delete')}
    </Button>
  {/if}
</OnboardingFrame>

<OptionSheet
  open={picking === 'month'}
  title={t('onboarding.annual.month')}
  closeLabel={t('common.close')}
  options={months.map((m) => ({ value: String(m), label: monthText(m) }))}
  value={String(month)}
  onselect={(v) => {
    month = Number(v);
    picking = undefined;
  }}
  onclose={() => (picking = undefined)}
/>
<Sheet
  open={picking === 'day'}
  title={t('onboarding.annual.day')}
  closeLabel={t('common.close')}
  onclose={() => (picking = undefined)}
>
  <DayGrid
    label={t('onboarding.entry.day')}
    bind:value={day}
    onchange={() => (picking = undefined)}
  />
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
  .two {
    display: grid;
    grid-template-columns: repeat(2, minmax(0, 1fr));
    gap: 0.75rem;
  }
  .stepper {
    display: flex;
    align-items: center;
    justify-content: space-between;
    gap: 0.75rem;
    min-height: var(--min-target);
  }
  .stepper-label {
    font-size: 1rem;
    font-weight: 600;
  }
  .controls {
    display: inline-flex;
    align-items: center;
    gap: 0.75rem;
  }
  .controls button {
    width: var(--min-target);
    height: var(--min-target);
    border: var(--border);
    border-radius: 0.75rem;
    background: var(--card);
    color: var(--ink);
    font-family: inherit;
    font-size: 1.25rem;
    font-weight: 700;
    cursor: pointer;
  }
  .controls button:disabled {
    opacity: 0.5;
    cursor: not-allowed;
  }
  output {
    min-width: 1.5rem;
    text-align: center;
    font-size: 1.125rem;
    font-weight: 700;
  }
</style>
