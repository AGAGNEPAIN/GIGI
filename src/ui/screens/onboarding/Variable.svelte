<script lang="ts">
  import { Button, Card } from '../../components';
  import { formatAmount } from '../../format';
  import { t } from '../../i18n/index.svelte';
  import EntrySheet from './EntrySheet.svelte';
  import Note from './Note.svelte';
  import OnboardingFrame from './OnboardingFrame.svelte';
  import ToggleRow from './ToggleRow.svelte';
  import {
    removeVariable,
    upsertVariable,
    validateStep,
    variablePerMonth,
    type VariableEntry,
  } from './onboarding-state';
  import { getSession } from './session.svelte';
  import { OTHER_VARIABLE_CATEGORY, VARIABLE_TEMPLATES, type VariableTemplate } from './templates';

  const session = getSession();
  const currency = $derived(session.state.currency);
  const locale = $derived(session.state.numberFormat);

  type Target = { template: VariableTemplate } | { entry: VariableEntry } | 'new';
  let target = $state<Target | undefined>();
  let rev = $state(0);

  const byTemplate = (id: string) => session.state.variables.find((c) => c.templateId === id);
  const freeEntries = $derived(session.state.variables.filter((c) => !c.templateId));
  const detail = (e: VariableEntry) =>
    t('onboarding.variable.perMonth', { amount: formatAmount(e.amount, currency, locale) });

  const isTemplate = (x: Target | undefined): x is { template: VariableTemplate } =>
    x !== undefined && x !== 'new' && 'template' in x;
  const existing = $derived(
    target === undefined || target === 'new'
      ? undefined
      : 'template' in target
        ? byTemplate(target.template.id)
        : target.entry,
  );
  const initial = $derived(
    existing
      ? { ...existing, day: 1 }
      : { label: isTemplate(target) ? t(target.template.label) : '', amount: null, day: 1 },
  );
  const title = $derived(
    isTemplate(target)
      ? t(target.template.label)
      : (existing?.label ?? t('onboarding.variable.newTitle')),
  );
  const labelEditable = $derived(
    target === 'new' || (typeof target === 'object' && 'entry' in target),
  );
  const issues = $derived(validateStep('variable', session.state, session.today));

  function close() {
    target = undefined;
    rev++;
  }
</script>

<OnboardingFrame
  screen="OnboardingVariable"
  step="variable"
  footGap={0.625}
  title={t('onboarding.variable.title')}
  subtitle={t('onboarding.variable.lead')}
  canContinue={issues.length === 0}
>
  {#key rev}
    <Card radius={22} padding="0">
      {#each VARIABLE_TEMPLATES as template, i (template.id)}
        {@const entry = byTemplate(template.id)}
        <ToggleRow
          first={i === 0}
          label={t(template.label)}
          checked={entry !== undefined}
          detail={entry ? detail(entry) : t('onboarding.toFill')}
          muted={!entry}
          ontoggle={(on) => {
            if (!on && entry) session.change((s) => removeVariable(s, entry.id));
            else if (on) target = { template };
            else rev++;
          }}
          onedit={() => (target = { template })}
        />
      {/each}
      {#each freeEntries as entry (entry.id)}
        <ToggleRow
          label={entry.label}
          checked
          detail={detail(entry)}
          ontoggle={() => session.change((s) => removeVariable(s, entry.id))}
          onedit={() => (target = { entry })}
        />
      {/each}
    </Card>
  {/key}
  <Button variant="dashed" size="md" onclick={() => (target = 'new')}>
    {t('onboarding.variable.add')}
  </Button>
  <Note>{t('onboarding.variable.note')}</Note>

  {#snippet summary()}
    <span class="total-label">{t('onboarding.variable.total')}</span>
    <span class="total">
      {formatAmount(variablePerMonth(session.state), currency, locale)}
      <span class="per">{t('onboarding.perMonth')}</span>
    </span>
  {/snippet}
</OnboardingFrame>

<EntrySheet
  open={target !== undefined}
  kind="variable"
  {title}
  {labelEditable}
  {initial}
  {currency}
  {locale}
  removable={existing !== undefined}
  onsave={(v) => {
    const template = isTemplate(target) ? target.template : undefined;
    session.change((s) =>
      upsertVariable(s, {
        id: existing?.id,
        ...(template ? { templateId: template.id } : {}),
        label: v.label,
        category: template
          ? t(template.category)
          : (existing?.category ?? t(OTHER_VARIABLE_CATEGORY)),
        amount: v.amount,
      }),
    );
    target = undefined;
    rev++;
  }}
  onremove={() => {
    if (existing) {
      const id = existing.id;
      session.change((s) => removeVariable(s, id));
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
