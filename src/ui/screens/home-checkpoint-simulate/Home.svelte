<script lang="ts">
  import { onMount } from 'svelte';
  import { periodOf } from '../../../engine';
  import ScreenFrame from '../../app/ScreenFrame.svelte';
  import { getApp } from '../../app/app.svelte';
  import { router } from '../../app/router.svelte';
  import {
    Badge,
    Banner,
    Button,
    Card,
    Icon,
    LogoChip,
    ProgressBar,
    StatTile,
  } from '../../components';
  import { amountForScreenReader, formatAmount } from '../../format';
  import { formatDay, formatMonthYear } from '../../format-date';
  import { t } from '../../i18n/index.svelte';
  import { monthAxis } from './chart-labels';
  import { burst, cue, takeCelebration } from '../../feedback';
  import FitAmount from './FitAmount.svelte';
  import TraceChart from './TraceChart.svelte';
  import { homeStateTokens, homeView } from './home-model';
  import { incomeWordKey } from './income';
  import { wholeUnits } from './money-text';
  import { agoText } from './text';

  const app = getApp();
  const data = $derived(app.data);
  const view = $derived(
    data
      ? homeView(data, app.today, app.settings.lastBackupDay, app.settings.reminderDay)
      : undefined,
  );
  const currency = $derived(data?.budget.currency ?? { code: 'EUR', exponent: 2 });
  const negativeWord = $derived(t('common.negativeWord'));
  const banners = $derived(
    view !== undefined &&
      (view.reminderDue ||
        view.staleBalanceDays !== undefined ||
        view.staleBackupDays !== undefined),
  );
  const INVITE_KEY = 'gigi.livingInvite.dismissed';
  let inviteDismissed = $state(false);
  try {
    inviteDismissed = localStorage.getItem(INVITE_KEY) === '1';
  } catch {
    /* storage unavailable: the card just stays visible */
  }
  function dismissInvite() {
    inviteDismissed = true;
    try {
      localStorage.setItem(INVITE_KEY, '1');
    } catch {
      /* ignore */
    }
  }
  const tone = $derived(view?.overdraft ? 'coral' : 'yellow');

  const heroSub = $derived.by(() => {
    if (!view) return '';
    if (view.overdraft && view.nextIncome)
      return t('hcs.home.overdraft', {
        income: t(incomeWordKey(view.nextIncome.type)),
        date: formatDay(view.nextIncome.date),
      });
    return t('hcs.home.endOfMonth', { date: formatDay(view.endOfMonth.date) });
  });

  const curveLabel = $derived.by(() => {
    if (!view) return '';
    if (view.estimate) return t('hcs.home.curveLabel.estimate');
    if (view.riskyMonths.length === 0) return t('hcs.home.curveLabel.normal');
    return t('hcs.home.curveLabel.risk', {
      amount: amountForScreenReader(
        wholeUnits(view.lowPoint.balance, currency.exponent),
        currency,
        negativeWord,
      ),
      date: formatDay(view.lowPoint.date),
    });
  });

  const first = $derived(view?.riskyMonths[0]);
  // Drawing heights of the mockups: 100 (60 when the two banners take the room, 90 for an estimate); the zero line
  // sits 10 px above the bottom, 8 px for an estimate, and 34 px above it when a zone below zero is drawn.
  const chartHeight = $derived(view?.estimate ? 90 : 100);
  const zeroY = $derived(
    view && view.lowPoint.balance < 0
      ? Math.round(chartHeight * 0.66)
      : chartHeight - (view?.estimate ? 8 : 10),
  );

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
    <button type="button" class="link" onclick={() => router.go('/today')}>
      {t('hcs.home.todayLink')}
    </button>
    <Badge>
      {formatMonthYear(view ? view.month : periodOf(app.today, data?.budget.periodStartDay ?? 1))}
    </Badge>
  </div>

  {#if view}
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
    {#if view.estimate}
      <div class="estimate">
        <svg
          width="22"
          height="22"
          viewBox="0 0 24 24"
          fill="none"
          stroke="var(--violet-text)"
          stroke-width="2.4"
          stroke-linecap="round"
          stroke-linejoin="round"
          aria-hidden="true"
        >
          <circle cx="12" cy="12" r="9" /><path d="M12 11v5M12 8h.01" />
        </svg>
        <div>
          <strong>{t('hcs.home.estimate.title')}</strong>
          {t('hcs.home.estimate.body')}
        </div>
      </div>
    {/if}

    <Card
      {tone}
      radius={26}
      shadow={5}
      padding={banners
        ? '1.25rem 1.25rem 1.125rem'
        : view?.estimate
          ? '1.125rem 1.25rem'
          : '1.25rem 1.25rem 1.125rem'}
      element="section"
    >
      <div class="hero" bind:this={heroEl}>
        <div class="label-row">
          <h1>{t('hcs.home.remaining')}</h1>
          {#if view.estimate}<span class="chip">{t('hcs.home.estimateChip')}</span>{/if}
        </div>
        <FitAmount
          units={wholeUnits(view.endOfMonth.balance, currency.exponent)}
          {currency}
          {negativeWord}
          max={banners ? '3.75rem' : view.estimate ? '4rem' : '4.25rem'}
          tracking={-0.03}
          leading={1.02}
          intro
        />
        <p class="sub">{heroSub}</p>
        {#if first}
          <button
            type="button"
            class="risk"
            onclick={() => router.go(`/risky-month/${first.month}`)}
          >
            <Icon name="warning" size={16} stroke={2.6} />
            {t('hcs.home.riskBadge')}
          </button>
        {:else if !view.estimate}
          <div class="ok"><Badge tone="ok">{t('hcs.home.noRisk')}</Badge></div>
        {/if}
      </div>
    </Card>

    {#if !view.estimate}
      <div class="tiles">
        <StatTile
          label={t('hcs.home.lowPoint')}
          sub={t('hcs.onDay', { date: formatDay(view.lowPoint.date) })}
        >
          <FitAmount
            units={wholeUnits(view.lowPoint.balance, currency.exponent)}
            {currency}
            {negativeWord}
            max="1.75rem"
          />
        </StatTile>
        <StatTile
          label={t('hcs.home.lastBalance')}
          sub={t('hcs.onDay', { date: formatDay(view.lastBalance.date) })}
        >
          <FitAmount units={view.lastBalance.amount} {currency} {negativeWord} max="1.75rem" />
        </StatTile>
      </div>
    {/if}

    <Card radius={22} padding="0.75rem 0.875rem 0.5rem" element="section">
      <div class="curve-head" class:est={view.estimate}>
        <h2>{t('hcs.home.next12')}</h2>
        <button type="button" class="link small" onclick={() => router.go('/curve')}>
          {view.estimate ? t('hcs.home.estimateSeeCurve') : t('hcs.home.seeCurve')}
        </button>
      </div>
      <TraceChart
        height={chartHeight}
        displayHeight={banners ? 60 : undefined}
        {zeroY}
        zone={view.lowPoint.balance < 0}
        zoneLabel={{ text: t('hcs.curve.badge.zero'), size: 11, y: chartHeight - 4 }}
        series={[
          {
            values: view.points.map((p) => p.balance),
            style: view.estimate ? 'estimate' : 'main',
          },
        ]}
        label={curveLabel}
        xLabels={monthAxis(view.points)}
        markers={[
          {
            index: view.lowIndex,
            tone: view.lowPoint.balance < 0 ? 'coral' : 'yellow',
            text:
              view.lowPoint.balance < 0
                ? formatAmount(wholeUnits(view.lowPoint.balance, currency.exponent), currency)
                : undefined,
          },
        ]}
        area={!view.estimate && view.lowPoint.balance >= 0}
      />
    </Card>

    {#if view.living}
      {@const l = view.living}
      <Card radius={20} padding="0.625rem 0.875rem" element="section">
        <div class="living" class:over={l.remaining < 0}>
          <div class="living-head">
            <h2>{t('hcs.home.living.title')}</h2>
            <span>
              {t('hcs.home.living.spent', {
                spent: formatAmount(l.spent, currency, 'fr-FR', { decimals: false }),
                budget: formatAmount(l.budget, currency, 'fr-FR', { decimals: false }),
              })}
            </span>
          </div>
          <ProgressBar label={t('hcs.home.living.bar')} value={l.spent} max={l.budget} />
          <p>
            {#if l.remaining < 0}
              {t('hcs.home.living.over', {
                amount: formatAmount(-l.remaining, currency, 'fr-FR', { decimals: false }),
              })}
            {:else if l.daysLeft === 1}
              {t('hcs.home.living.leftOne', {
                amount: formatAmount(l.remaining, currency, 'fr-FR', { decimals: false }),
              })}
            {:else}
              {t('hcs.home.living.left', {
                amount: formatAmount(l.remaining, currency, 'fr-FR', { decimals: false }),
                count: l.daysLeft,
              })}
            {/if}
          </p>
        </div>
      </Card>
    {:else if view.inviteEnvelope && !inviteDismissed && !view.estimate}
      <Card tone="mint" radius={20} shadow={0} padding="0.625rem 1rem" element="section">
        <div class="invite">
          <h2>{t('hcs.home.invite.title')}</h2>
          <div class="invite-actions">
            <button type="button" class="link small" onclick={() => router.go('/settings')}>
              {t('hcs.home.invite.action')}
            </button>
            <button type="button" class="link small" onclick={dismissInvite}>
              {t('hcs.home.invite.dismiss')}
            </button>
          </div>
        </div>
      </Card>
    {/if}

    {#if view.savings && !view.estimate}
      {@const s = view.savings}
      <Card radius={20} padding="0.625rem 0.875rem" element="section">
        <div class="living" data-savings={s.amount < s.planned ? 'lowered' : 'usual'}>
          <div class="living-head">
            <h2>{t('hcs.home.savings.title')}</h2>
            <span>
              {t('hcs.home.savings.next', {
                amount: formatAmount(s.amount, currency, 'fr-FR', { decimals: false }),
                date: formatDay(s.date),
              })}
            </span>
          </div>
          <p>
            {t(s.amount < s.planned ? 'hcs.home.savings.lowered' : 'hcs.home.savings.usual', {
              amount: formatAmount(s.planned, currency, 'fr-FR', { decimals: false }),
            })}
          </p>
        </div>
      </Card>
    {/if}

    {#if view.estimate}
      <Card tone="mint" radius={20} shadow={0} padding="0.75rem 1rem" element="section">
        <div class="ask">
          <h2>{t('hcs.home.askBalance.title')}</h2>
          <p>{t('hcs.home.askBalance.body')}</p>
        </div>
      </Card>
    {/if}
  {:else}
    <Card tone="mint" radius={20} shadow={4} padding="0.75rem 1rem" element="section">
      <div class="ask">
        <h1>{t('hcs.noBalance.title')}</h1>
        <p>{t('hcs.noBalance.body')}</p>
      </div>
    </Card>
  {/if}

  <div class="actions">
    <Button size="lg" onclick={() => router.go('/checkpoint')}>{t('hcs.update')}</Button>
    <Button variant="secondary" size="md" onclick={() => router.go('/simulate')}>
      {t('hcs.canIAfford')}
    </Button>
  </div>
</ScreenFrame>

<style>
  .living {
    display: flex;
    flex-direction: column;
    gap: 6px;
  }
  .living-head {
    display: flex;
    justify-content: space-between;
    align-items: baseline;
    font-size: 0.8125rem;
    font-weight: 600;
  }
  .living-head h2 {
    margin: 0;
    font-size: 0.9375rem;
    font-weight: 700;
  }
  .living p {
    margin: 0;
    font-size: 0.8125rem;
    font-weight: 600;
  }
  .living.over :global(.fill) {
    background: var(--coral);
  }
  .invite {
    display: flex;
    align-items: center;
    justify-content: space-between;
    gap: 0.5rem;
  }
  .invite h2 {
    margin: 0;
    font-size: 0.9375rem;
    font-weight: 700;
  }
  .invite-actions {
    display: flex;
    gap: 0.5rem;
    flex: none;
  }
  .top {
    display: flex;
    align-items: center;
    height: 2.25rem;
  }
  .link {
    min-height: var(--min-target);
    border: 0;
    background: transparent;
    color: var(--violet-text);
    font-family: inherit;
    font-size: 0.875rem;
    font-weight: 700;
    padding: 0 0.375rem;
    cursor: pointer;
    margin-left: auto;
  }
  .link.small {
    font-size: 0.8125rem;
    margin: -0.625rem -0.375rem -0.625rem 0;
  }
  .hero {
    display: flex;
    flex-direction: column;
    gap: 2px;
    min-width: 0;
  }
  .label-row {
    display: flex;
    align-items: center;
    justify-content: space-between;
    gap: 0.5rem;
  }
  h1 {
    margin: 0;
    font-size: 1rem;
    font-weight: 600;
  }
  .chip {
    background: #fff;
    color: #14121f;
    border: 2px solid #14121f;
    border-radius: 999px;
    padding: 2px 10px;
    font-size: 0.75rem;
    font-weight: 700;
  }
  .sub {
    margin: 0;
    font-size: 0.9375rem;
    font-weight: 500;
  }
  .risk {
    align-self: flex-start;
    margin-top: 4px;
    min-height: var(--min-target);
    display: inline-flex;
    align-items: center;
    gap: 6px;
    background: #fff;
    color: #14121f;
    border: 2px solid var(--border-color);
    border-radius: 999px;
    padding: 0 12px 0 8px;
    font-family: inherit;
    font-size: 0.8125rem;
    font-weight: 700;
    cursor: pointer;
  }
  .ok {
    margin-top: 0.75rem;
    align-self: flex-start;
  }
  .estimate svg {
    flex: none;
    margin-top: 1px;
  }
  .estimate {
    display: flex;
    gap: 0.625rem;
    align-items: flex-start;
    background: var(--card);
    border: 2px dashed var(--border-color);
    border-radius: 18px;
    padding: 0.75rem 0.875rem;
    font-size: 0.875rem;
    font-weight: 500;
    line-height: 1.4;
  }
  .tiles {
    display: grid;
    grid-template-columns: minmax(0, 1fr) minmax(0, 1fr);
    gap: 0.75rem;
  }
  .curve-head {
    display: flex;
    justify-content: space-between;
    align-items: center;
    margin-bottom: 0.25rem;
  }
  .curve-head.est {
    align-items: baseline;
  }
  .curve-head.est .link.small {
    margin-top: -12px;
    margin-bottom: -12px;
  }
  h2 {
    margin: 0;
    font-size: 0.875rem;
    font-weight: 700;
  }
  .ask h2 {
    font-size: 1.0625rem;
  }
  .ask h1 {
    font-size: 1.0625rem;
    font-weight: 700;
  }
  .ask {
    display: flex;
    flex-direction: column;
    gap: 4px;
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
    margin-top: auto;
    padding-bottom: 0.75rem;
  }
</style>
