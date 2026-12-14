<script lang="ts">
  import { Button } from '../../components';
  import { formatAmount } from '../../format';
  import { t } from '../../i18n/index.svelte';
  import EntrySheet from './EntrySheet.svelte';
  import OnboardingFrame from './OnboardingFrame.svelte';
  import Rows from './Rows.svelte';
  import {
    proposedMonthStartDay,
    removeIncome,
    upsertIncome,
    validateStep,
    type IncomeEntry,
  } from './onboarding-state';
  import { getSession } from './session.svelte';
  import { detailText } from './labels';

  const session = getSession();
  const currency = $derived(session.state.currency);
  const locale = $derived(session.state.numberFormat);
  let editing = $state<string | 'new' | undefined>();

  const current = $derived(session.state.incomes.find((e) => e.id === editing));
  const initial = $derived(
    current
      ? { ...current }
      : {
          label: session.state.incomes.length === 0 ? t('onboarding.income.defaultLabel') : '',
          amount: null,
          day: 1,
          type: session.state.incomes.length === 0 ? ('base' as const) : ('bonus' as const),
        },
  );
  const issues = $derived(validateStep('income', session.state, session.today));
  const salaryDay = $derived(proposedMonthStartDay(session.state));
  const startsOnSalary = $derived(session.state.monthStart.mode === 'salary');
  function setSalaryStart(on: boolean) {
    session.change((s) => ({
      ...s,
      monthStart: { mode: on ? 'salary' : 'first', day: on ? (salaryDay ?? 1) : 1 },
    }));
  }
</script>

<OnboardingFrame
  screen="OnboardingIncome"
  step="income"
  title={t('onboarding.income.title')}
  subtitle={t('onboarding.income.lead')}
  canContinue={issues.length === 0}
  hint={t('onboarding.income.hint')}
>
  <Rows
    rows={session.state.incomes.map((e: IncomeEntry) => ({
      id: e.id,
      label: e.label,
      detail: detailText(formatAmount(e.amount, currency, locale), e.day, e.periodicity),
    }))}
    onselect={(id) => (editing = id)}
  />
  <Button variant="dashed" size="md" onclick={() => (editing = 'new')}>
    {session.state.incomes.length === 0
      ? t('onboarding.income.addFirst')
      : t('onboarding.income.add')}
  </Button>
  {#if salaryDay !== undefined && salaryDay !== 1}
    <label class="start">
      <input
        type="checkbox"
        checked={startsOnSalary}
        onchange={(e) => setSalaryStart(e.currentTarget.checked)}
      />
      <span class="text">
        <span class="name">{t('onboarding.income.startOnSalary')}</span>
        <span class="sub">{t('onboarding.income.startOnSalarySub', { day: salaryDay })}</span>
      </span>
    </label>
  {/if}
</OnboardingFrame>

<EntrySheet
  open={editing !== undefined}
  kind="income"
  title={current ? current.label : t('onboarding.income.sheetTitle')}
  labelEditable
  {initial}
  {currency}
  {locale}
  removable={current !== undefined}
  onsave={(v) => {
    session.change((s) => upsertIncome(s, { ...v, id: current?.id }));
    editing = undefined;
  }}
  onremove={() => {
    if (current) session.change((s) => removeIncome(s, current.id));
    editing = undefined;
  }}
  onclose={() => (editing = undefined)}
/>

<style>
  .start {
    display: flex;
    align-items: center;
    gap: 0.75rem;
    min-height: var(--min-target);
    padding: 0.5rem 0;
    cursor: pointer;
  }
  /* No browser margin: the box lines up with the cards' left edge. */
  .start input {
    margin: 0;
    width: 1.5rem;
    height: 1.5rem;
    flex: none;
    accent-color: var(--violet-text);
  }
  .text {
    display: flex;
    flex-direction: column;
  }
  .name {
    font-size: 1rem;
    font-weight: 600;
  }
  .sub {
    font-size: 0.8125rem;
    font-weight: 500;
    color: var(--text-secondary);
  }
</style>
