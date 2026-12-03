<script lang="ts">
  import { Button, Card, SectionTitle } from '../../components';
  import { formatAmount } from '../../format';
  import { t } from '../../i18n/index.svelte';
  import EntrySheet from './EntrySheet.svelte';
  import OnboardingFrame from './OnboardingFrame.svelte';
  import ToggleRow from './ToggleRow.svelte';
  import { detailText } from './labels';
  import {
    fixedPerMonth,
    removeCharge,
    setEnd,
    upsertCharge,
    withNewId,
    validateStep,
    type ChargeEntry,
  } from './onboarding-state';
  import { getSession } from './session.svelte';
  import {
    CATEGORY_ORDER,
    FIXED_TEMPLATES,
    OTHER_FIXED_CATEGORY,
    categoryKey,
    type Template,
  } from './templates';

  const session = getSession();
  const currency = $derived(session.state.currency);
  const locale = $derived(session.state.numberFormat);

  /** What the sheet edits: a template row, an existing free charge, or a new free charge. */
  type Target = { template: Template } | { charge: ChargeEntry } | 'new';
  let target = $state<Target | undefined>();
  /** Bumped when the sheet is closed without saving, so the checkboxes show the real state again. */
  let rev = $state(0);

  const byTemplate = (id: string) => session.state.charges.find((c) => c.templateId === id);
  const pendingDay = $derived(session.state.charges.filter((c) => c.needsDay === true));
  const freeCharges = $derived(
    session.state.charges.filter((c) => !c.templateId && c.needsDay !== true),
  );
  const detail = (c: ChargeEntry) =>
    c.needsDay
      ? `${formatAmount(c.amount, currency, locale)} · ${t('onboarding.fixed.dayMissing')}`
      : detailText(formatAmount(c.amount, currency, locale), c.day, c.periodicity);

  const existing = $derived(
    target === undefined || target === 'new'
      ? undefined
      : 'template' in target
        ? byTemplate(target.template.id)
        : target.charge,
  );
  const initial = $derived.by(() => {
    if (existing) return { ...existing, end: session.state.ends[existing.id] };
    const label =
      target && target !== 'new' && 'template' in target ? t(target.template.label) : '';
    return { label, amount: null, day: 1 };
  });
  const title = $derived(
    target && target !== 'new' && 'template' in target
      ? t(target.template.label)
      : existing
        ? existing.label
        : t('onboarding.fixed.newTitle'),
  );
  const issues = $derived(validateStep('fixed-charges', session.state, session.today));

  function close() {
    target = undefined;
    rev++;
  }
</script>

<OnboardingFrame
  screen="OnboardingFixedCharges"
  step="fixed-charges"
  title={t('onboarding.fixed.title')}
  subtitle={t('onboarding.fixed.lead')}
  canContinue={issues.length === 0}
  hint={issues.includes('charge-day-missing') ? t('onboarding.fixed.hintDay') : undefined}
>
  {#key rev}
    {#if pendingDay.length > 0}
      <SectionTitle>{t('onboarding.fixed.importedTitle')}</SectionTitle>
      <Card radius={22} padding="0">
        {#each pendingDay as charge, i (charge.id)}
          <ToggleRow
            first={i === 0}
            label={charge.label}
            checked
            detail={detail(charge)}
            ontoggle={() => session.change((s) => removeCharge(s, charge.id))}
            onedit={() => (target = { charge })}
          />
        {/each}
      </Card>
    {/if}
    {#each CATEGORY_ORDER as category (category)}
      <SectionTitle>{t(categoryKey(category))}</SectionTitle>
      <Card radius={22} padding="0">
        {#each FIXED_TEMPLATES.filter((x) => x.category === category) as template, i (template.id)}
          {@const charge = byTemplate(template.id)}
          <ToggleRow
            first={i === 0}
            label={t(template.label)}
            checked={charge !== undefined}
            detail={charge ? detail(charge) : t('onboarding.toFill')}
            muted={!charge}
            ontoggle={(on) => {
              if (!on && charge) session.change((s) => removeCharge(s, charge.id));
              else if (on) target = { template };
              else rev++;
            }}
            onedit={() => (target = { template })}
          />
        {/each}
      </Card>
    {/each}
    {#if freeCharges.length > 0}
      <SectionTitle>{t(OTHER_FIXED_CATEGORY)}</SectionTitle>
      <Card radius={22} padding="0">
        {#each freeCharges as charge, i (charge.id)}
          <ToggleRow
            first={i === 0}
            label={charge.label}
            checked
            detail={detail(charge)}
            ontoggle={() => session.change((s) => removeCharge(s, charge.id))}
            onedit={() => (target = { charge })}
          />
        {/each}
      </Card>
    {/if}
  {/key}
  <Button variant="dashed" size="md" onclick={() => (target = 'new')}>
    {t('onboarding.fixed.add')}
  </Button>

  {#snippet summary()}
    <span class="total-label">{t('onboarding.fixed.total')}</span>
    <span class="total">
      {formatAmount(fixedPerMonth(session.state), currency, locale)}
      <span class="per">{t('onboarding.perMonth')}</span>
    </span>
  {/snippet}
</OnboardingFrame>

<EntrySheet
  open={target !== undefined}
  kind="charge"
  {title}
  labelEditable={target === 'new' || (target !== undefined && 'charge' in target)}
  {initial}
  {currency}
  {locale}
  removable={existing !== undefined}
  onsave={(v) => {
    const template =
      target && target !== 'new' && 'template' in target ? target.template : undefined;
    session.change((s) => {
      const fresh = existing ? undefined : withNewId(s);
      const id = existing?.id ?? fresh!.id;
      const next = upsertCharge(fresh?.state ?? s, {
        id,
        ...(template ? { templateId: template.id } : {}),
        label: v.label,
        category: template
          ? t(categoryKey(template.category))
          : (existing?.category ?? t(OTHER_FIXED_CATEGORY)),
        amount: v.amount,
        day: v.day,
        periodicity: v.periodicity,
        ...(v.month !== undefined ? { month: v.month } : {}),
      });
      return setEnd(next, id, v.end);
    });
    target = undefined;
    rev++;
  }}
  onremove={() => {
    if (existing) {
      const id = existing.id;
      session.change((s) => removeCharge(s, id));
    }
    target = undefined;
    rev++;
  }}
  onclose={close}
/>

<style>
  .total-label {
    font-size: 0.9375rem;
    font-weight: 500;
    color: var(--text-secondary);
  }
  .total {
    font-size: 1.5rem;
    font-weight: 700;
    letter-spacing: -0.02em;
    background: var(--yellow);
    color: var(--on-accent);
    border: 2px solid var(--border-color);
    border-radius: 0.75rem;
    padding: 0.125rem 0.625rem;
    white-space: nowrap;
  }
  .per {
    font-size: 0.8125rem;
    font-weight: 600;
  }
</style>
