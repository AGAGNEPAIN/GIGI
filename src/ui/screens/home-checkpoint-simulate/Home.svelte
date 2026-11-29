<script lang="ts">
  import { monthOf } from '../../../engine';
  import ScreenFrame from '../../app/ScreenFrame.svelte';
  import { getApp } from '../../app/app.svelte';
  import { router } from '../../app/router.svelte';
  import {
    Badge,
    Banner,
    Button,
    Card,
    CashCurve,
    Icon,
    LogoChip,
    StatTile,
  } from '../../components';
  import { amountForScreenReader, formatAmount } from '../../format';
  import { formatDay, formatMonthYear } from '../../format-date';
  import { t } from '../../i18n/index.svelte';
  import { monthAxis } from './chart-labels';
  import CurveFrame from './CurveFrame.svelte';
  import FitAmount from './FitAmount.svelte';
  import { homeStateTokens, homeView } from './home-model';
  import { incomeWordKey } from './income';
  import { wholeUnits } from './money-text';
  import ScreenBody from './ScreenBody.svelte';
  import { agoText } from './text';

  const app = getApp();
  const data = $derived(app.data);
  const view = $derived(data ? homeView(data, app.today, app.settings.lastBackupDay) : undefined);
  const currency = $derived(data?.budget.currency ?? { code: 'EUR', exponent: 2 });
  const negativeWord = $derived(t('common.negativeWord'));
  const banners = $derived(
    view !== undefined &&
      (view.staleBalanceDays !== undefined || view.staleBackupDays !== undefined),
  );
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
</script>

<ScreenFrame screen="Home" tab="home" state={homeStateTokens(view)}>
  <ScreenBody gap={banners ? 0.5 : 0.875}>
    <div class="top">
      <LogoChip />
      <button type="button" class="link" onclick={() => router.go('/today')}>
        {t('hcs.home.todayLink')}
      </button>
      <Badge>{formatMonthYear(monthOf(view ? view.points[0]!.date : app.today))}</Badge>
    </div>

    {#if view}
      {#if view.staleBalanceDays !== undefined}
        <Banner
          tone="warning"
          actionLabel={t('hcs.home.staleBalanceAction')}
          onaction={() => router.go('/checkpoint')}
        >
          {t('hcs.home.staleBalance', { ago: agoText(view.staleBalanceDays) })}
        </Banner>
      {/if}
      {#if view.staleBackupDays !== undefined}
        <Banner
          actionLabel={t('hcs.home.staleBackupAction')}
          onaction={() => router.go('/settings')}
        >
          {t('hcs.home.staleBackup', { ago: agoText(view.staleBackupDays) })}
        </Banner>
      {/if}
      {#if view.estimate}
        <div class="estimate">
          <Icon name="warning" size={20} stroke={2.4} />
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
        padding={banners ? '1rem 1.25rem 1.125rem' : '1.25rem 1.25rem 1.125rem'}
        element="section"
      >
        <div class="hero">
          <div class="label-row">
            <h1>{t('hcs.home.remaining')}</h1>
            {#if view.estimate}<span class="chip">{t('hcs.home.estimateChip')}</span>{/if}
          </div>
          <FitAmount
            units={wholeUnits(view.endOfMonth.balance, currency.exponent)}
            {currency}
            {negativeWord}
            max={banners ? '3.75rem' : '4.25rem'}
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
        <div class="curve-head">
          <h2>{t('hcs.home.next12')}</h2>
          <button type="button" class="link small" onclick={() => router.go('/curve')}>
            {view.estimate ? t('hcs.home.estimateSeeCurve') : t('hcs.home.seeCurve')}
          </button>
        </div>
        <CurveFrame
          values={view.points.map((p) => p.balance)}
          height={100}
          zoneLabel={t('hcs.curve.badge.zero')}
          zeroLabel={formatAmount(0, currency)}
        >
          <CashCurve
            series={[
              {
                values: view.points.map((p) => p.balance),
                variant: view.estimate ? 'compare' : 'main',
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
            area={!view.estimate}
          />
        </CurveFrame>
      </Card>

      {#if view.estimate}
        <Card tone="mint" radius={20} shadow={4} padding="0.75rem 1rem" element="section">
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
  </ScreenBody>
</ScreenFrame>

<style>
  .top {
    display: flex;
    align-items: center;
    gap: 0.25rem;
    min-height: 2.25rem;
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
    background: var(--card);
    color: var(--ink);
    border: 2px solid var(--border-color);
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
    margin-top: 0.75rem;
    min-height: var(--min-target);
    display: inline-flex;
    align-items: center;
    gap: 6px;
    background: var(--card);
    color: var(--ink);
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
  .estimate :global(svg) {
    flex: none;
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
  .ask p {
    margin: 0.25rem 0 0;
    font-size: 0.875rem;
    font-weight: 500;
  }
  .actions {
    display: flex;
    flex-direction: column;
    gap: 0.75rem;
    margin-top: auto;
    padding-bottom: 0.75rem;
  }
</style>
