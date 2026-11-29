<script lang="ts">
  import { Card, OptionSheet } from '../../components';
  import { formatAmount } from '../../format';
  import { t } from '../../i18n/index.svelte';
  import Note from './Note.svelte';
  import OnboardingFrame from './OnboardingFrame.svelte';
  import Rows from './Rows.svelte';
  import { CURRENCIES, LANGUAGES, NUMBER_FORMATS, hasAnyAmount } from './onboarding-state';
  import { getSession } from './session.svelte';

  const session = getSession();
  type Which = 'language' | 'currency' | 'format';
  let open = $state<Which | undefined>();
  // The currency of an existing budget cannot change, nor once an amount has been typed (nothing converts it).
  const locked = $derived(session.app.hasBudget || hasAnyAmount(session.state));

  // "always": French would otherwise write four digits without a group ("1234,56"); the mockup shows "1 234,56".
  const always = 'always' as unknown as boolean;
  const sample = (locale: string) =>
    new Intl.NumberFormat(locale, { minimumFractionDigits: 2, useGrouping: always })
      .format(1234.56)
      .replace(/[\u202f\u00a0]/g, ' ');
  const preview = $derived(
    formatAmount(123456, session.state.currency, session.state.numberFormat, { decimals: true }),
  );
  const currencyName = (code: string) => t(`onboarding.currency.${code}`);

  async function proceed() {
    await session.app.updateSettings({ language: session.state.language });
    await session.next('language');
  }
</script>

<OnboardingFrame
  screen="OnboardingLanguage"
  step="language"
  title={t('onboarding.language.title')}
  subtitle={t('onboarding.language.lead')}
  oncontinue={proceed}
>
  <Rows
    chevron
    height={3.5}
    rows={[
      {
        id: 'language',
        label: t('onboarding.language.language'),
        detail: t(`onboarding.language.name.${session.state.language}`),
      },
      {
        id: 'currency',
        label: t('onboarding.language.currency'),
        detail: currencyName(session.state.currency.code),
      },
      {
        id: 'format',
        label: t('onboarding.language.format'),
        detail: sample(session.state.numberFormat),
      },
    ]}
    onselect={(id) => {
      if (id === 'currency' && locked) return;
      open = id as Which;
    }}
  />

  <Card tone="yellow" radius={16} shadow={0} padding="0.75rem 0.875rem">
    <div class="sample">
      <span class="caption">{t('onboarding.language.preview')}</span>
      <span class="preview">{preview}</span>
    </div>
  </Card>

  <Note>{t('onboarding.language.note')}</Note>
  {#if locked}<Note>{t('onboarding.language.currencyLocked')}</Note>{/if}
</OnboardingFrame>

<OptionSheet
  open={open === 'language'}
  title={t('onboarding.language.language')}
  closeLabel={t('common.close')}
  options={LANGUAGES.map((l) => ({ value: l, label: t(`onboarding.language.name.${l}`) }))}
  value={session.state.language as (typeof LANGUAGES)[number]}
  onselect={(v) => {
    session.change((s) => ({ ...s, language: v }));
    open = undefined;
  }}
  onclose={() => (open = undefined)}
/>
<OptionSheet
  open={open === 'currency'}
  title={t('onboarding.language.currency')}
  closeLabel={t('common.close')}
  options={CURRENCIES.map((c) => ({ value: c.code, label: currencyName(c.code) }))}
  value={session.state.currency.code}
  onselect={(code) => {
    session.change((s) => ({ ...s, currency: CURRENCIES.find((c) => c.code === code)! }));
    open = undefined;
  }}
  onclose={() => (open = undefined)}
/>
<OptionSheet
  open={open === 'format'}
  title={t('onboarding.language.format')}
  closeLabel={t('common.close')}
  options={NUMBER_FORMATS.map((f) => ({ value: f, label: sample(f) }))}
  value={session.state.numberFormat as (typeof NUMBER_FORMATS)[number]}
  onselect={(v) => {
    session.change((s) => ({ ...s, numberFormat: v }));
    open = undefined;
  }}
  onclose={() => (open = undefined)}
/>

<style>
  .sample {
    font-size: 0.875rem;
    font-weight: 500;
    line-height: 1.4;
  }
  .caption {
    display: block;
    font-size: 0.8125rem;
    font-weight: 600;
    /* Grey on yellow in both themes, as in the mockups (the themed secondary text is too pale on yellow). */
    color: #4a4658;
  }
  .preview {
    font-size: 1.75rem;
    font-weight: 700;
    letter-spacing: -0.02em;
  }
</style>
