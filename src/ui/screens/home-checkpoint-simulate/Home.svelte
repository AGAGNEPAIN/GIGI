<script lang="ts">
  import { onMount } from 'svelte';
  import { periodOf, type ExpectedPay } from '../../../engine';
  import ScreenFrame from '../../app/ScreenFrame.svelte';
  import { getApp } from '../../app/app.svelte';
  import { router } from '../../app/router.svelte';
  import { Badge, Banner, Button, Card, Icon, LogoChip } from '../../components';
  import { formatAmount } from '../../format';
  import { formatDay, formatMonthYear } from '../../format-date';
  import { t } from '../../i18n/index.svelte';
  import { burst, cue, takeCelebration } from '../../feedback';
  import { homeStateTokens, homeView } from './home-model';
  import LivingHero from './LivingHero.svelte';
  import { wholeUnits } from './money-text';
  import { agoText } from './text';
  import UpcomingRows from './UpcomingRows.svelte';
  import { upcoming } from './living-model';
  import { incomeWordKey } from './income';
  import SyncNotice from '../../app/SyncNotice.svelte';
  import { getSync } from '../../app/sync.svelte';
  import PayArrival from './PayArrival.svelte';
  import { tp } from '../../i18n/index.svelte';

  const app = getApp();
  const sync = getSync();
  const data = $derived(app.data);
  const view = $derived(
    data
      ? homeView(data, app.today, app.settings.lastBackupDay, app.settings.reminderDay)
      : undefined,
  );
  const currency = $derived(data?.budget.currency ?? { code: 'EUR', exponent: 2 });
  const banners = $derived(
    view !== undefined &&
      (sync.needsUser ||
        view.reminderDue ||
        view.staleBalanceDays !== undefined ||
        view.staleBackupDays !== undefined),
  );

  /** The sum behind the headline, on one line: "Solde du 27 déc. : 1 975 €", "− 887 € de charges". */
  const sum = $derived.by(() => {
    if (!view) return '';
    const { rows: r, now } = view.living;
    // Each term stays in one piece when the line wraps.
    const part = (key: string, units: number) =>
      units === 0
        ? []
        : [
            `${units < 0 ? '−' : '+'} ${t(key, { amount: formatAmount(Math.abs(units), currency) })}`.replaceAll(
              ' ',
              '\u00a0',
            ),
          ];
    return [
      t('hcs.home.sum.balance', {
        date: formatDay(now.balance.date),
        amount: formatAmount(r.balance, currency),
      }),
      ...part('hcs.home.sum.income', r.income),
      ...part('hcs.home.sum.charges', 0 - r.charges),
      ...part('hcs.home.sum.savings', 0 - r.savings),
      ...part('hcs.home.sum.minBalance', 0 - r.minBalance),
    ].join(' ');
  });
  const next = $derived(view && data ? upcoming(data, view.living.now) : undefined);
  let arriving = $state<ExpectedPay | undefined>(undefined);
  const word = (pay: ExpectedPay) => t(incomeWordKey(pay.type));

  const months = $derived(view?.months);
  const whole = (units: number) => wholeUnits(units, currency.exponent);
  const usualLeft = $derived(whole(months?.usual.left ?? 0));
  const usualNote = $derived.by(() => {
    if (!months) return '';
    const { charges, savings } = months.usual;
    const amounts = {
      charges: formatAmount(charges, currency),
      savings: formatAmount(savings, currency),
    };
    if (usualLeft < 0)
      return t(savings > 0 ? 'hcs.home.next.shortWithSavings' : 'hcs.home.next.short', amounts);
    return t(savings > 0 ? 'hcs.home.next.afterWithSavings' : 'hcs.home.next.after', amounts);
  });

  let heroEl: HTMLElement | undefined = $state();
  // The first visit after the onboarding is a small party.
  onMount(() => {
    if (takeCelebration() !== 'welcome') return;
    cue('fanfare');
    setTimeout(() => heroEl && burst({ from: heroEl, count: 36, power: 190 }), 250);
  });
</script>

<ScreenFrame
  screen="Home"
  tab="home"
  state={homeStateTokens(view)}
  gap={banners ? 0.5 : 0.875}
  top={banners ? 0.875 : 1.5}
>
  <div class="top">
    <LogoChip />
    <Badge>
      {formatMonthYear(view ? view.month : periodOf(app.today, data?.budget.periodStartDay ?? 1))}
    </Badge>
  </div>

  {#if view}
    <SyncNotice />
    {#if view.reminderDue}
      <Banner actionLabel={t('hcs.home.reminderAction')} onaction={() => router.go('/checkpoint')}>
        {t('hcs.home.reminder')}
      </Banner>
    {:else if view.staleBalanceDays !== undefined}
      <Banner
        tone="warning"
        actionLabel={t('hcs.home.staleBalanceAction')}
        onaction={() => router.go('/checkpoint')}
      >
        {t('hcs.home.staleBalance', { ago: agoText(view.staleBalanceDays) })}
      </Banner>
    {/if}
    {#if view.staleBackupDays !== undefined}
      <Banner actionLabel={t('hcs.home.staleBackupAction')} onaction={() => router.go('/settings')}>
        {t('hcs.home.staleBackup', { ago: agoText(view.staleBackupDays) })}
      </Banner>
    {/if}

    <Card
      tone={view.living.left < 0 ? 'coral' : 'yellow'}
      radius={26}
      raised
      padding="1.125rem 1.25rem"
      element="section"
    >
      <div bind:this={heroEl}>
        <LivingHero
          living={view.living}
          {currency}
          heading="h1"
          max={banners ? '3.75rem' : '4.25rem'}
          intro
          timeline
        />
        <p class="sum">{sum}</p>
        {#if view.living.oldBalanceDays !== undefined}
          <p class="sum">{t('hcs.home.from.old')}</p>
        {/if}
      </div>
    </Card>

    {#if view.pay}
      {@const pay = view.pay}
      <Card
        tone={pay.lateDays > 0 ? 'coral' : 'mint'}
        radius={22}
        padding="0.75rem 1rem"
        element="section"
      >
        <h2>
          {pay.lateDays > 0
            ? tp('hcs.home.pay.late', pay.lateDays, { income: pay.label })
            : t('hcs.home.pay.title', { income: word(pay) })}
        </h2>
        <p class="expected">
          {pay.lateDays > 0
            ? t('hcs.home.pay.latest', { date: formatDay(pay.due) })
            : t('hcs.home.pay.between', {
                from: formatDay(pay.earliest),
                to: formatDay(pay.due),
              })}
          {#if pay.lateDays > 0 && pay.paidWith.length > 0}
            {t('hcs.home.pay.waiting')}
          {/if}
        </p>
        <Button size="sm" onclick={() => (arriving = pay)}>{t('hcs.home.pay.action')}</Button>
      </Card>
    {/if}

    <Card radius={22} padding="0.75rem 1rem 0.25rem" element="section">
      <div class="head">
        <h2>
          {t(view.living.now.late ? 'hcs.home.upcoming.titleLate' : 'hcs.home.upcoming.title')}
        </h2>
        <button type="button" class="link" onclick={() => router.go('/today')}>
          {t('hcs.home.from.detail')}
        </button>
      </div>
      {#if next && (next.next.length > 0 || next.pay)}
        <UpcomingRows upcoming={next} today={app.today} {currency} onpay={(p) => (arriving = p)} />
      {:else}
        <p class="none">{t('hcs.home.upcoming.none')}</p>
      {/if}
    </Card>

    {@render actions()}

    {#if months}
      <Card radius={22} padding="0.75rem 1rem" element="section">
        <h2>{t('hcs.home.next.title')}</h2>
        <div class="usual" data-testid="usual-month">
          <strong>{formatAmount(Math.abs(usualLeft), currency)}</strong>
          <span>{t(usualLeft < 0 ? 'hcs.home.next.perMonthShort' : 'hcs.home.next.perMonth')}</span>
        </div>
        <p class="note">{usualNote}</p>
        {#if months.tight}
          {@const tight = months.tight}
          <button
            type="button"
            class="tight"
            class:risk={tight.left < 0}
            onclick={() => router.go(`/month/${tight.month}`)}
          >
            {#if tight.left < 0}<Icon name="warning" size={20} stroke={2.6} />{/if}
            <span class="what">
              <strong>
                {t(tight.left < 0 ? 'hcs.home.next.risk' : 'hcs.home.next.tight', {
                  month: formatMonthYear(tight.month).toLowerCase(),
                })}
              </strong>
              {#if months.reason}
                <span>
                  {t('hcs.home.next.reason', {
                    label: months.reason.label,
                    amount: formatAmount(Math.abs(months.reason.amount), currency),
                  })}
                </span>
              {/if}
              {#if months.short > 1}
                <span>{t('hcs.home.next.riskCount', { count: months.short })}</span>
              {/if}
            </span>
            <strong class="value">{formatAmount(whole(tight.left), currency)}</strong>
            <Icon name="chevron" size={16} stroke={2.6} />
          </button>
        {/if}
      </Card>
    {/if}
  {:else}
    <Card tone="mint" radius={20} raised padding="0.75rem 1rem" element="section">
      <div class="ask">
        <h1>{t('hcs.noBalance.title')}</h1>
        <p>{t('hcs.noBalance.body')}</p>
      </div>
    </Card>
    {@render actions()}
  {/if}
</ScreenFrame>

{#snippet actions()}
  <div class="actions">
    <Button size="lg" onclick={() => router.go('/checkpoint')}>{t('hcs.update')}</Button>
    <Button variant="secondary" size="md" onclick={() => router.go('/simulate')}>
      {t('hcs.canIAfford')}
    </Button>
  </div>
{/snippet}

<PayArrival pay={arriving} onclose={() => (arriving = undefined)} />

<style>
  .top {
    display: flex;
    align-items: center;
    justify-content: space-between;
    height: 2.25rem;
  }
  .head {
    display: flex;
    align-items: center;
    justify-content: space-between;
    gap: 0.5rem;
  }
  .link {
    flex: none;
    min-height: var(--min-target);
    margin: -0.625rem -0.375rem -0.625rem 0;
    border: 0;
    background: transparent;
    color: var(--violet-text);
    font-family: inherit;
    font-size: 0.8125rem;
    font-weight: 700;
    padding: 0 0.375rem;
    cursor: pointer;
  }
  h2 {
    margin: 0;
    font-size: 0.9375rem;
    font-weight: 700;
  }
  .none,
  .note {
    margin: 0;
    font-size: 0.8125rem;
    font-weight: 500;
    line-height: 1.4;
    color: var(--text-secondary);
  }
  .expected {
    margin: 0 0 0.625rem;
    font-size: 0.875rem;
    font-weight: 500;
    line-height: 1.4;
  }
  .none {
    padding: 0.25rem 0 0.5rem;
  }
  .sum {
    margin: 0.5rem 0 0;
    font-size: 0.8125rem;
    font-weight: 500;
    line-height: 1.4;
  }
  .usual {
    display: flex;
    flex-wrap: wrap;
    align-items: baseline;
    gap: 0 0.5rem;
    font-size: 1.0625rem;
    font-weight: 700;
  }
  .usual strong {
    font-size: 1.875rem;
    letter-spacing: -0.02em;
  }
  .note {
    font-size: 0.875rem;
  }
  .tight {
    width: 100%;
    min-height: var(--min-target);
    display: flex;
    align-items: center;
    gap: 0.625rem;
    margin-top: 0.625rem;
    padding: 0.5rem 0 0;
    border: 0;
    border-top: 2px solid var(--separator);
    background: transparent;
    color: var(--ink);
    font-family: inherit;
    font-size: 0.875rem;
    text-align: left;
    cursor: pointer;
  }
  .tight.risk {
    padding: 0.5rem 0.625rem;
    border: 0;
    border-radius: 14px;
    background: var(--coral);
    color: var(--on-accent);
  }
  .what {
    flex: 1;
    min-width: 0;
    display: flex;
    flex-direction: column;
    line-height: 1.3;
    font-weight: 500;
    overflow-wrap: anywhere;
  }
  .value {
    flex: none;
    font-size: 1rem;
  }
  .ask {
    display: flex;
    flex-direction: column;
    gap: 4px;
  }
  .ask h1 {
    margin: 0;
    font-size: 1.0625rem;
    font-weight: 700;
  }
  .ask p {
    margin: 0;
    font-size: 0.875rem;
    font-weight: 500;
    line-height: 1.4;
  }
  .actions {
    display: flex;
    flex-direction: column;
    gap: 0.75rem;
    padding-bottom: 0.25rem;
  }
</style>
