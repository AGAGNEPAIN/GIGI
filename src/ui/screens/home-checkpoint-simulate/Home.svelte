<script lang="ts">
  import { onMount } from 'svelte';
  import { periodOf } from '../../../engine';
  import ScreenFrame from '../../app/ScreenFrame.svelte';
  import { getApp } from '../../app/app.svelte';
  import { router } from '../../app/router.svelte';
  import { Badge, Banner, Button, Card, Icon, LogoChip, StatTile } from '../../components';
  import { amountForScreenReader, formatAmount } from '../../format';
  import { formatDay, formatMonthName, formatMonthShort, formatMonthYear } from '../../format-date';
  import { t } from '../../i18n/index.svelte';
  import { burst, cue, takeCelebration } from '../../feedback';
  import FitAmount from './FitAmount.svelte';
  import MonthBars from './MonthBars.svelte';
  import { homeStateTokens, homeView } from './home-model';
  import { incomeWordKey } from './income';
  import { tightestIndex, trendOf } from './month-lows';
  import { wholeUnits } from './money-text';
  import { agoText } from './text';
  import { todayParts } from './today-model';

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
  const tone = $derived(view?.overdraft || view?.today.belowMinimum ? 'coral' : 'yellow');
  const parts = $derived(view ? todayParts(view.today, currency.exponent) : undefined);

  const heroSub = $derived.by(() => {
    const income = view?.today.nextIncome;
    return income
      ? t('hcs.today.until', {
          income: t(incomeWordKey(income.type)),
          date: formatDay(income.date),
        })
      : t('hcs.today.untilNone');
  });

  const TREND_KEYS = {
    none: 'hcs.home.months.none',
    rising: 'hcs.home.months.rising',
    falling: 'hcs.home.months.falling',
  } as const;
  let selectedMonth: number | undefined = $state();
  const bars = $derived(
    (view?.months ?? []).map((m) => {
      const units = wholeUnits(m.balance, currency.exponent);
      return {
        value: units,
        name: formatMonthName(m.month),
        letter: formatMonthShort(m.month).charAt(0).toUpperCase(),
        amount: formatAmount(units, currency),
        spoken: amountForScreenReader(units, currency, negativeWord),
        date: formatDay(m.date),
      };
    }),
  );
  const balances = $derived(bars.map((b) => b.value));
  const tightest = $derived(tightestIndex(balances));
  const monthsLabel = $derived(
    t(view?.estimate ? 'hcs.home.months.labelEstimate' : 'hcs.home.months.label', {
      list: bars.map((b) => `${b.name} ${b.spoken}`).join(', '),
    }),
  );
  const monthsNote = $derived.by(() => {
    const chosen = selectedMonth === undefined ? undefined : bars[selectedMonth];
    if (chosen)
      return t('hcs.home.months.one', {
        month: chosen.name.charAt(0).toUpperCase() + chosen.name.slice(1),
        amount: chosen.amount,
        date: chosen.date,
      });
    const low = bars[tightest];
    if (!low) return '';
    return t(TREND_KEYS[trendOf(balances)], {
      amount: low.amount,
      month: low.name,
      first: bars[0]!.amount,
    });
  });

  const first = $derived(view?.riskyMonths[0]);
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
          <h1>{t('hcs.today.left')}</h1>
          {#if view.estimate}<span class="chip">{t('hcs.home.estimateChip')}</span>{/if}
          <button type="button" class="detail" onclick={() => router.go('/today?detail=1')}>
            {t('hcs.today.detail')}
          </button>
        </div>
        <FitAmount
          units={parts?.headline ?? 0}
          {currency}
          {negativeWord}
          max={banners ? '3.75rem' : view.estimate ? '4rem' : '4.25rem'}
          tracking={-0.03}
          leading={1.02}
          intro
        />
        <p class="sub">{heroSub}</p>
        <p class="basis">
          {parts && parts.perDay > 0
            ? t('hcs.today.perDay', {
                amount: formatAmount(parts.perDay, currency),
                date: formatDay(view.today.balanceDate),
              })
            : t('hcs.today.basis', { date: formatDay(view.today.balanceDate) })}
        </p>
        {#if view.overdraft && view.today.nextIncome}
          <p class="warn">
            {t('hcs.home.overdraft', {
              income: t(incomeWordKey(view.today.nextIncome.type)),
              date: formatDay(view.today.nextIncome.date),
            })}
          </p>
        {/if}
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
          label={t('hcs.today.endOfMonth')}
          sub={t('hcs.onDay', { date: formatDay(view.today.endOfMonth.date) })}
        >
          <FitAmount
            units={wholeUnits(view.today.endOfMonth.balance, currency.exponent)}
            {currency}
            {negativeWord}
            max="1.75rem"
          />
        </StatTile>
      </div>
    {/if}

    <Card radius={22} padding="0.75rem 0.875rem 0.5rem" element="section">
      <h2>
        {t(
          view.today.nextIncome?.type === 'base'
            ? 'hcs.home.months.beforeSalary'
            : 'hcs.home.months.lowest',
        )}
      </h2>
      <div class="months-sub">
        <span>{t('hcs.home.months.sub', { count: bars.length })}</span>
        <button type="button" class="link small" onclick={() => router.go('/curve')}>
          {view.estimate ? t('hcs.home.estimateSeeCurve') : t('hcs.home.seeCurve')}
        </button>
      </div>
      <MonthBars
        {bars}
        label={monthsLabel}
        highlight={tightest}
        selected={selectedMonth}
        estimate={view.estimate}
        height={banners ? 104 : 130}
        onselect={(i) => (selectedMonth = selectedMonth === i ? undefined : i)}
      />
      <p class="months-note" aria-live="polite">{monthsNote}</p>
    </Card>

    {#if view.inviteEnvelope && !inviteDismissed && !view.estimate}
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
        <div class="info" data-savings={s.amount < s.planned ? 'lowered' : 'usual'}>
          <div class="info-head">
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
  .info {
    display: flex;
    flex-direction: column;
    gap: 6px;
  }
  .info-head {
    display: flex;
    justify-content: space-between;
    align-items: baseline;
    font-size: 0.8125rem;
    font-weight: 600;
  }
  .info-head h2 {
    margin: 0;
    font-size: 0.9375rem;
    font-weight: 700;
  }
  .info p {
    margin: 0;
    font-size: 0.8125rem;
    font-weight: 600;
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
    position: relative;
    display: flex;
    flex-direction: column;
    gap: 2px;
    min-width: 0;
  }
  .label-row {
    display: flex;
    align-items: center;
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
  .basis,
  .warn {
    margin: 0;
    font-size: 0.8125rem;
    font-weight: 500;
  }
  .warn {
    font-weight: 700;
  }
  .detail {
    flex: none;
    min-height: var(--min-target);
    margin: -0.75rem -0.375rem -0.75rem auto;
    padding: 0 0.375rem;
    border: 0;
    background: none;
    color: inherit;
    font: inherit;
    font-size: 0.8125rem;
    font-weight: 700;
    text-decoration: underline;
    cursor: pointer;
  }
  /* The whole card opens the detail; the risk badge stays above this layer. */
  .detail::after {
    content: '';
    position: absolute;
    inset: -1.25rem;
  }
  .risk {
    position: relative;
    z-index: 1;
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
  .months-sub {
    display: flex;
    justify-content: space-between;
    align-items: center;
    margin: 2px 0 0.375rem;
    font-size: 0.8125rem;
    font-weight: 500;
    color: var(--text-secondary);
  }
  .months-note {
    /* Room for two lines: choosing a month never moves what is below. */
    min-height: 2.7em;
    text-wrap: pretty;
    margin: 0.375rem 0 0.25rem;
    font-size: 0.8125rem;
    font-weight: 600;
    line-height: 1.35;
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
