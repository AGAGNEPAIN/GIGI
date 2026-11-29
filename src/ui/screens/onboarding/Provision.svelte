<script lang="ts">
  import { Card, DateSheet, PickerField } from '../../components';
  import { formatAmount } from '../../format';
  import { formatDayWithYear } from '../../format-date';
  import { t } from '../../i18n/index.svelte';
  import AmountInput from './AmountInput.svelte';
  import Note from './Note.svelte';
  import OnboardingFrame from './OnboardingFrame.svelte';
  import { latestEarlierDay, validateStep } from './onboarding-state';
  import { getSession } from './session.svelte';
  import { currencySymbol, provisionEstimate, textToUnits, unitsToText } from './view-model';

  const session = getSession();
  const currency = $derived(session.state.currency);
  const locale = $derived(session.state.numberFormat);
  const latest = $derived(latestEarlierDay(session.today));

  let text = $state(
    unitsToText(session.state.earlier?.amount ?? null, session.state.currency.exponent),
  );
  let date = $state(session.state.earlier?.date ?? latestEarlierDay(session.today));
  let picking = $state(false);

  // The answer is the amount and the date together; without an amount there is no earlier balance.
  function sync() {
    const amount = textToUnits(text, currency.exponent);
    session.change((s) => ({ ...s, earlier: amount === undefined ? null : { amount, date } }));
  }

  const typed = $derived(text.trim() !== '');
  const issues = $derived(validateStep('provision', session.state, session.today));
  const estimate = $derived(provisionEstimate(session.state, session.today));
  const tooRecent = $derived(typed && date > latest);
  const canContinue = $derived(!typed || (issues.length === 0 && session.state.earlier !== null));
</script>

<OnboardingFrame
  screen="OnboardingProvision"
  step="provision"
  title={t('onboarding.provision.title')}
  subtitle={t('onboarding.provision.lead')}
  {canContinue}
  hint={tooRecent ? t('onboarding.provision.hintDate') : t('onboarding.provision.hintAmount')}
>
  <AmountInput
    label={t('onboarding.provision.label')}
    bind:value={text}
    symbol={currencySymbol(currency, locale)}
    size="md"
    oninput={sync}
  />
  <PickerField
    label={t('onboarding.provision.date')}
    value={formatDayWithYear(date)}
    onclick={() => (picking = true)}
  />
  {#if estimate.kind === 'ready'}
    <Card tone="yellow" radius={16} shadow={4} padding="0.75rem 0.875rem">
      <span class="caption">{t('onboarding.provision.estimate')}</span>
      <span class="rate">
        {t('onboarding.provision.perDay', {
          amount: formatAmount(estimate.perDay, currency, locale),
        })}
      </span>
    </Card>
  {/if}
  <Note>{t('onboarding.provision.note')}</Note>
</OnboardingFrame>

<DateSheet
  open={picking}
  title={t('onboarding.provision.date')}
  closeLabel={t('common.close')}
  value={date}
  previousMonthLabel={t('onboarding.sheet.previousMonth')}
  nextMonthLabel={t('onboarding.sheet.nextMonth')}
  onselect={(d) => {
    date = d;
    picking = false;
    sync();
  }}
  onclose={() => (picking = false)}
/>

<style>
  .caption {
    display: block;
    font-size: 0.8125rem;
    font-weight: 600;
    color: var(--on-accent);
  }
  .rate {
    font-size: 1.5rem;
    font-weight: 700;
    letter-spacing: -0.02em;
  }
</style>
