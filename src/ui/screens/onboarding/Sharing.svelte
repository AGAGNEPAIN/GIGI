<script lang="ts">
  import { Button, Card, Field, OptionSheet, Toggle } from '../../components';
  import { formatAmount } from '../../format';
  import { t } from '../../i18n/index.svelte';
  import Note from './Note.svelte';
  import OnboardingFrame from './OnboardingFrame.svelte';
  import Rows from './Rows.svelte';
  import { ofLabel } from './labels';
  import { setShare, shareableItems, validateStep } from './onboarding-state';
  import { getSession } from './session.svelte';
  import { MY_SHARE_PERCENTS, myParts, myShareBp } from './view-model';

  const session = getSession();
  const currency = $derived(session.state.currency);
  const locale = $derived(session.state.numberFormat);
  const sharing = $derived(session.state.sharing);
  let editing = $state<string | undefined>();
  let adding = $state(false);

  const items = $derived(shareableItems(session.state));
  const shared = $derived(
    sharing.shares.flatMap((x) => {
      const item = items.find((i) => i.id === x.itemId);
      return item ? [{ share: x, item }] : [];
    }),
  );
  const unshared = $derived(items.filter((i) => !sharing.shares.some((x) => x.itemId === i.id)));
  const issues = $derived(validateStep('sharing', session.state, session.today));
  const parts = $derived(myParts(session.state));
  /** "Loyer ou crédit" reads "de loyer" in the sentence: only the first name of a generic label is kept. */
  const mainName = (label: string) => label.split(/\s+ou\s+/)[0] ?? label;
  const percent = (bp: number) => `${bp / 100}`.replace('.', ',');

  const rateOptions = [
    ...MY_SHARE_PERCENTS.map((p) => ({
      value: String(10000 - p * 100),
      label: t('onboarding.sharing.myShare', { percent: p }),
    })),
    { value: 'none', label: t('onboarding.sharing.stop') },
  ];
</script>

<OnboardingFrame
  screen="OnboardingSharing"
  step="sharing"
  title={t('onboarding.sharing.title')}
  subtitle={t('onboarding.sharing.lead')}
  canContinue={issues.length === 0}
  hint={issues.includes('share-person-missing') ? t('onboarding.sharing.hintPerson') : undefined}
>
  <Card radius={22} padding="0 1rem">
    <div class="toggle">
      <Toggle
        label={t('onboarding.sharing.toggle')}
        checked={sharing.enabled}
        onchange={(on) => session.change((s) => ({ ...s, sharing: { ...s.sharing, enabled: on } }))}
      />
    </div>
  </Card>

  {#if sharing.enabled}
    <Field
      label={t('onboarding.sharing.person')}
      value={sharing.person}
      onchange={(v) => session.change((s) => ({ ...s, sharing: { ...s.sharing, person: v } }))}
    />
    <Rows
      chevron
      shadow={false}
      rows={shared.map(({ share, item }) => ({
        id: item.id,
        label: item.label,
        detail: t('onboarding.sharing.myShare', { percent: percent(myShareBp(share)) }),
      }))}
      onselect={(id) => (editing = id)}
    />
    {#if unshared.length > 0}
      <Button variant="dashed" size="md" onclick={() => (adding = true)}>
        {shared.length === 0 ? t('onboarding.sharing.addFirst') : t('onboarding.sharing.add')}
      </Button>
    {:else if items.length === 0}
      <Note>{t('onboarding.sharing.empty')}</Note>
    {/if}
    {#if parts.length > 0}
      <Note tone="yellow">
        {t('onboarding.sharing.summary', {
          list: parts
            .map((p) => `${formatAmount(p.amount, currency, locale)} ${ofLabel(mainName(p.label))}`)
            .join(t('onboarding.sharing.and')),
        })}
      </Note>
    {/if}
  {/if}
</OnboardingFrame>

<OptionSheet
  open={editing !== undefined}
  title={t('onboarding.sharing.rateTitle')}
  closeLabel={t('common.close')}
  options={rateOptions}
  value={(() => {
    const x = sharing.shares.find((s) => s.itemId === editing);
    return x ? String(x.otherRateBp) : undefined;
  })()}
  onselect={(v) => {
    const id = editing;
    if (id) session.change((s) => setShare(s, id, v === 'none' ? undefined : Number(v)));
    editing = undefined;
  }}
  onclose={() => (editing = undefined)}
/>
<OptionSheet
  open={adding}
  title={t('onboarding.sharing.itemTitle')}
  closeLabel={t('common.close')}
  options={unshared.map((i) => ({
    value: i.id,
    label: i.label,
    hint: formatAmount(i.amount, currency, locale),
  }))}
  onselect={(id) => {
    session.change((s) => setShare(s, id, 5000));
    adding = false;
  }}
  onclose={() => (adding = false)}
/>

<style>
  .toggle :global(.row) {
    min-height: 3.5rem;
    font-size: 1rem;
  }
</style>
