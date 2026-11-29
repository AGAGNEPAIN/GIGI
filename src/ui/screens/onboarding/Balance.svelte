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
</OnboardingFrame>
