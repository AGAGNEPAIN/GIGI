<script lang="ts">
  import { Button, Card, OptionSheet, PickerField } from '../../components';
  import { formatAmount } from '../../format';
  import { t } from '../../i18n/index.svelte';
  import Note from './Note.svelte';
  import OnboardingFrame from './OnboardingFrame.svelte';
  import Rows from './Rows.svelte';
  import { setEnd, validateStep } from './onboarding-state';
  import { getSession } from './session.svelte';
  import { uiLocale } from './labels';
  import { endParts, endYears, monthName, pickEnd } from './view-model';

  const session = getSession();
  const currency = $derived(session.state.currency);
  const locale = $derived(session.state.numberFormat);
  let selected = $state<string | undefined>();
  let picking = $state<'month' | 'year' | undefined>();

  const chosen = $derived(session.state.charges.find((c) => c.id === selected));
  const end = $derived(chosen ? session.state.ends[chosen.id] : undefined);
  const parts = $derived(endParts(end));
  const issues = $derived(validateStep('loans', session.state, session.today));
  const months = Array.from({ length: 12 }, (_, i) => i + 1);

  const endText = (day: string | undefined) => {
    const p = endParts(day);
    return p
      ? t('onboarding.loans.endsOn', {
          month: monthName(
            `${p.year}-${String(p.month).padStart(2, '0')}`,
            uiLocale(),
          ).toLowerCase(),
          year: p.year,
        })
      : t('onboarding.loans.noEnd');
  };

  function pick(part: { month?: number; year?: number }) {
    if (!chosen) return;
    const id = chosen.id;
    session.change((s) => setEnd(s, id, pickEnd(s.ends[id], part, session.today)));
    picking = undefined;
  }
</script>

<OnboardingFrame
  screen="OnboardingLoans"
  step="loans"
  title={t('onboarding.loans.title')}
  subtitle={t('onboarding.loans.lead')}
  canContinue={issues.length === 0}
  hint={t('onboarding.loans.hint')}
>
  {#if session.state.charges.length === 0}
    <Note>{t('onboarding.loans.empty')}</Note>
  {:else}
    <Rows
      chevron
      {selected}
      rows={session.state.charges.map((c) => ({
        id: c.id,
        label: t('onboarding.loans.rowLabel', {
          label: c.label,
          amount: formatAmount(c.amount, currency, locale),
        }),
        detail: endText(session.state.ends[c.id]),
        muted: session.state.ends[c.id] === undefined,
      }))}
      onselect={(id) => (selected = id)}
    />
  {/if}

  {#if chosen}
    <Card radius={22} padding="0.875rem 1rem">
      <div class="end">
        <h2>{t('onboarding.loans.endOf', { label: chosen.label.toLowerCase() })}</h2>
        <div class="pickers">
          <PickerField
            label={t('onboarding.loans.month')}
            value={parts
              ? monthName(`${parts.year}-${String(parts.month).padStart(2, '0')}`, uiLocale())
              : t('onboarding.loans.choose')}
            empty={!parts}
            onclick={() => (picking = 'month')}
          />
          <PickerField
            label={t('onboarding.loans.year')}
            value={parts ? String(parts.year) : t('onboarding.loans.choose')}
            empty={!parts}
            onclick={() => (picking = 'year')}
          />
        </div>
        {#if parts}
          <Button
            variant="link"
            onclick={() => {
              const id = chosen.id;
              session.change((s) => setEnd(s, id, undefined));
            }}
          >
            {t('onboarding.loans.noEnd')}
          </Button>
        {/if}
      </div>
    </Card>
  {/if}

  <Note>{t('onboarding.loans.note')}</Note>
</OnboardingFrame>

<OptionSheet
  open={picking === 'month'}
  title={t('onboarding.loans.month')}
  closeLabel={t('common.close')}
  options={months.map((m) => ({
    value: String(m),
    label: monthName(`2000-${String(m).padStart(2, '0')}`, uiLocale()),
  }))}
  value={parts ? String(parts.month) : undefined}
  onselect={(v) => pick({ month: Number(v) })}
  onclose={() => (picking = undefined)}
/>
<OptionSheet
  open={picking === 'year'}
  title={t('onboarding.loans.year')}
  closeLabel={t('common.close')}
  options={endYears(session.today).map((y) => ({ value: String(y), label: String(y) }))}
  value={parts ? String(parts.year) : undefined}
  onselect={(v) => pick({ year: Number(v) })}
  onclose={() => (picking = undefined)}
/>

<style>
  .end {
    display: flex;
    flex-direction: column;
    gap: 0.625rem;
  }
  h2 {
    margin: 0;
    font-size: 1rem;
    font-weight: 700;
  }
  .pickers {
    display: grid;
    grid-template-columns: repeat(2, minmax(0, 1fr));
    gap: 0.75rem;
  }
</style>
