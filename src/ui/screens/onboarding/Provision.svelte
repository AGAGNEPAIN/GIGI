<script lang="ts">
  import { Card, DateSheet } from '../../components';
  import { formatAmount } from '../../format';
  import { formatDayWithYear } from '../../format-date';
  import { t } from '../../i18n/index.svelte';
  import AmountInput from './AmountInput.svelte';
  import Note from './Note.svelte';
  import OnboardingFrame from './OnboardingFrame.svelte';
  import { latestEarlierDay, validateStep } from './onboarding-state';
  import { getSession } from './session.svelte';
  import { currencySymbol, provisionEstimate, textToUnits, unitsToGroupedText } from './view-model';

  const session = getSession();
  const currency = $derived(session.state.currency);
  const locale = $derived(session.state.numberFormat);
  const latest = $derived(latestEarlierDay(session.today));

  let text = $state(
    unitsToGroupedText(session.state.earlier?.amount ?? null, session.state.currency.exponent),
  );
  let date = $state(session.state.earlier?.date ?? latestEarlierDay(session.today));
  let picking = $state(false);
  let showEarlier = $state(session.state.earlier !== null);
  let living = $state(
    unitsToGroupedText(session.state.livingMonthly ?? null, session.state.currency.exponent),
  );
  function syncLiving() {
    const amount = textToUnits(living, currency.exponent);
    session.change((s) => {
      const next = { ...s };
      delete next.livingMonthly;
      return amount === undefined || amount < 0 ? next : { ...next, livingMonthly: amount };
    });
  }

  const monthlyFromDaily = (perDay: number) => Math.round((perDay * 365) / 12);
  // The estimate only suggests an amount: nothing is filled in without a tap.
  function suggest(perDay: number) {
    const amount = monthlyFromDaily(perDay);
    living = unitsToGroupedText(amount, currency.exponent);
    session.change((s) => ({ ...s, livingMonthly: amount }));
  }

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
  skipLabel={t('onboarding.provision.skip')}
  hint={tooRecent ? t('onboarding.provision.hintDate') : t('onboarding.provision.hintAmount')}
>
  <AmountInput
    label={t('onboarding.provision.living')}
    bind:value={living}
    symbol={currencySymbol(currency, locale)}
    oninput={syncLiving}
  />
  <Note>{t('onboarding.provision.livingNote')}</Note>
  <button
    type="button"
    class="more"
    aria-expanded={showEarlier}
    onclick={() => (showEarlier = !showEarlier)}
  >
    {t('onboarding.provision.estimateFrom')}
  </button>
  {#if showEarlier}
    <AmountInput
      label={t('onboarding.provision.label')}
      bind:value={text}
      symbol={currencySymbol(currency, locale)}
      oninput={sync}
    />
    <button type="button" class="date" onclick={() => (picking = true)}>
      <span>{t('onboarding.provision.date')}</span>
      <span class="pill">{formatDayWithYear(date)}</span>
    </button>
    <Note>{t('onboarding.provision.note')}</Note>
    {#if estimate.kind === 'ready'}
      <Card tone="yellow" radius={16} shadow={4} padding="0.75rem 0.875rem">
        <span class="caption">{t('onboarding.provision.estimate')}</span>
        <span class="rate">
          {t('onboarding.provision.perDay', {
            amount: formatAmount(estimate.perDay, currency, locale),
          })}
        </span>
        <button type="button" class="use" onclick={() => suggest(estimate.perDay)}>
          {t('onboarding.provision.use', {
            amount: formatAmount(monthlyFromDaily(estimate.perDay), currency, locale),
          })}
        </button>
      </Card>
    {/if}
  {/if}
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
  .date {
    min-height: 3.75rem;
    background: var(--card);
    color: var(--ink);
    border: var(--border);
    border-radius: 1.125rem;
    padding: 0 1rem;
    display: flex;
    align-items: center;
    justify-content: space-between;
    cursor: pointer;
    font-family: inherit;
    font-size: 1rem;
    font-weight: 600;
  }
  .pill {
    background: var(--yellow);
    color: var(--on-accent);
    border: 2px solid var(--border-color);
    border-radius: 0.625rem;
    padding: 2px 0.625rem;
    font-weight: 700;
  }
  .caption {
    display: block;
    font-size: 0.8125rem;
    font-weight: 600;
    color: var(--on-accent);
  }
  .more {
    align-self: flex-start;
    min-height: var(--min-target);
    border: 0;
    background: transparent;
    color: var(--violet-text);
    font-family: inherit;
    font-size: 0.9375rem;
    font-weight: 600;
    cursor: pointer;
    padding: 0;
  }
  .use {
    margin-top: 0.5rem;
    min-height: var(--min-target);
    border: var(--border);
    border-radius: 999px;
    background: var(--card);
    color: var(--ink);
    font-family: inherit;
    font-weight: 700;
    padding: 0 1rem;
    cursor: pointer;
  }
  .rate {
    font-size: 1.5rem;
    font-weight: 700;
    letter-spacing: -0.02em;
  }
</style>
