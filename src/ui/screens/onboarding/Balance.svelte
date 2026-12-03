<script lang="ts">
  import { t } from '../../i18n/index.svelte';
  import AmountInput from './AmountInput.svelte';
  import Note from './Note.svelte';
  import OnboardingFrame from './OnboardingFrame.svelte';
  import { validateStep } from './onboarding-state';
  import { getSession } from './session.svelte';
  import { currencySymbol, textToUnits, unitsToGroupedText } from './view-model';

  const session = getSession();
  const currency = $derived(session.state.currency);
  let text = $state(unitsToGroupedText(session.state.balance, session.state.currency.exponent));
  const valid = $derived(validateStep('balance', session.state, session.today).length === 0);

  function typed(value: string) {
    const amount = textToUnits(value, currency.exponent);
    session.change((s) => ({ ...s, balance: amount ?? null }));
  }
</script>

<OnboardingFrame
  screen="OnboardingBalance"
  step="balance"
  title={t('onboarding.balance.title')}
  subtitle={t('onboarding.balance.lead')}
  canContinue={valid}
  hint={t('onboarding.balance.hint')}
>
  <AmountInput
    label={t('onboarding.balance.label')}
    bind:value={text}
    symbol={currencySymbol(currency, session.state.numberFormat)}
    oninput={typed}
  />
  <Note>{t('onboarding.balance.note')}</Note>
  <Note>{t('onboarding.balance.monthly')}</Note>
  <button type="button" class="chip" onclick={() => void session.go('language')}>
    {t('onboarding.balance.chip', {
      currency: session.state.currency.code,
      language: t(`onboarding.language.name.${session.state.language}`),
    })}
  </button>
</OnboardingFrame>

<style>
  .chip {
    align-self: flex-start;
    min-height: var(--min-target);
    padding: 0 1rem;
    border: var(--border);
    border-radius: 999px;
    background: var(--card);
    color: var(--ink);
    font-family: inherit;
    font-size: 0.9375rem;
    font-weight: 600;
    cursor: pointer;
  }
</style>
