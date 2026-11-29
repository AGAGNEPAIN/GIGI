<script lang="ts">
  import { dayOfMonthOf, monthOf } from '../../../engine';
  import ScreenFrame from '../../app/ScreenFrame.svelte';
  import { getApp } from '../../app/app.svelte';
  import { router } from '../../app/router.svelte';
  import { Badge, Banner, Card, StatTile } from '../../components';
  import Amount from '../../components/Amount.svelte';
  import { formatAmount } from '../../format';
  import { formatDay, formatMonthShort, formatWeekdayDay } from '../../format-date';
  import { t } from '../../i18n/index.svelte';
  import BackLink from './BackLink.svelte';
  import FitAmount from './FitAmount.svelte';
  import { incomeWordKey } from './income';
  import { wholeUnits } from './money-text';
  import ScreenBody from './ScreenBody.svelte';
  import { agoText } from './text';
  import { todayModel, todayParts } from './today-model';

  const app = getApp();
  const data = $derived(app.data);
  const model = $derived(data ? todayModel(data, app.today) : undefined);
  const currency = $derived(data?.budget.currency ?? { code: 'EUR', exponent: 2 });
  const negativeWord = $derived(t('common.negativeWord'));
  const exponent = $derived(currency.exponent);
  let detailOpen = $state(false);
  const parts = $derived(model ? todayParts(model, exponent) : undefined);
</script>

<ScreenFrame
  screen="Today"
  tab="home"
  state={model
    ? model.staleBalanceDays !== undefined
      ? 'ready stale-balance'
      : 'ready'
    : 'no-balance'}
>
  <ScreenBody gap={0.75}>
    <div class="back">
      <BackLink label={t('hcs.back.home')} onclick={() => router.go('/home')} />
    </div>
    <div class="title-row">
      <h1>{t('hcs.today.title')}</h1>
      <Badge>{formatWeekdayDay(app.today)}</Badge>
    </div>

    {#if model}
      {#if model.staleBalanceDays !== undefined}
        <Banner
          tone="warning"
          actionLabel={t('hcs.home.staleBalanceAction')}
          onaction={() => router.go('/checkpoint')}
        >
          {t('hcs.home.staleBalance', { ago: agoText(model.staleBalanceDays) })}
        </Banner>
      {/if}
      <Card
        tone={model.roomPerDay > 0 && !model.belowMinimum ? 'mint' : 'coral'}
        radius={26}
        shadow={5}
        padding="1.125rem 1.25rem"
        element="section"
      >
        <div class="hero">
          <p class="label">{t('hcs.today.canSpend')}</p>
          <div class="amount-row">
            <FitAmount units={parts?.ceiling ?? 0} {currency} {negativeWord} max="3.75rem" inline />
            <span class="per-day">{t('hcs.perDay')}</span>
          </div>
          <p class="sub">
            {model.nextIncome
              ? t('hcs.today.until', {
                  income: t(incomeWordKey(model.nextIncome.type)),
                  date: formatDay(model.nextIncome.date),
                })
              : t('hcs.today.untilNone')}
          </p>
        </div>
      </Card>

      {#if model.belowMinimum}
        <p class="note" role="status">
          {t('hcs.today.belowMinimum', { date: formatDay(model.lowPoint.date) })}
        </p>
      {:else if model.provisionActive}
        <div class="detail">
          <button
            type="button"
            class="detail-link"
            aria-expanded={detailOpen}
            aria-controls="today-detail"
            onclick={() => (detailOpen = !detailOpen)}
          >
            {detailOpen ? t('hcs.today.detailHide') : t('hcs.today.detail')}
          </button>
          {#if detailOpen}
            <p id="today-detail" class="note">
              {t('hcs.today.detailBody', {
                rate: formatAmount(parts?.rate ?? 0, currency),
                room: formatAmount(parts?.room ?? 0, currency),
              })}
            </p>
          {/if}
        </div>
      {:else}
        <p class="note">{t('hcs.today.notEstimated')}</p>
      {/if}

      <div class="tiles">
        <StatTile
          label={t('hcs.today.endOfMonth')}
          sub={t('hcs.onDay', { date: formatDay(model.endOfMonth.date) })}
        >
          <FitAmount
            units={wholeUnits(model.endOfMonth.balance, exponent)}
            {currency}
            {negativeWord}
            max="1.75rem"
          />
        </StatTile>
        <StatTile
          label={t('hcs.today.lowPoint')}
          sub={t('hcs.onDay', { date: formatDay(model.lowPoint.date) })}
        >
          <FitAmount
            units={wholeUnits(model.lowPoint.balance, exponent)}
            {currency}
            {negativeWord}
            max="1.75rem"
          />
        </StatTile>
      </div>

      <section class="upcoming">
        <h2>{t('hcs.today.upcoming')}</h2>
        {#if model.upcoming.length > 0}
          <Card radius={22} shadow={0} padding="0" element="div">
            <ul>
              {#each model.upcoming as u (u.date + u.itemId)}
                <li>
                  <span class="date" aria-hidden="true">
                    <span class="day">{dayOfMonthOf(u.date)}</span>
                    <span class="month">{formatMonthShort(monthOf(u.date))}</span>
                  </span>
                  <span class="what">
                    <span class="sr">{formatDay(u.date)}</span>
                    {u.label}
                  </span>
                  <span class="value"><Amount units={u.amount} {currency} {negativeWord} /></span>
                </li>
              {/each}
            </ul>
          </Card>
        {:else}
          <p class="note">{t('hcs.today.noUpcoming')}</p>
        {/if}
      </section>
    {:else}
      <p class="note">{t('hcs.noBalance.body')}</p>
    {/if}
  </ScreenBody>
</ScreenFrame>

<style>
  .back {
    margin: -0.5rem 0 -0.25rem;
  }
  .title-row {
    display: flex;
    align-items: center;
    justify-content: space-between;
    gap: 0.5rem;
    min-height: 2.25rem;
  }
  h1 {
    margin: 0;
    font-size: 1.75rem;
    font-weight: 700;
  }
  .hero {
    display: flex;
    flex-direction: column;
    gap: 2px;
    min-width: 0;
  }
  .label {
    margin: 0;
    font-size: 1rem;
    font-weight: 600;
  }
  .amount-row {
    display: flex;
    align-items: baseline;
    gap: 0.5rem;
    min-width: 0;
  }
  .per-day {
    font-size: 1.375rem;
    font-weight: 600;
  }
  .sub {
    margin: 0;
    font-size: 0.9375rem;
    font-weight: 500;
  }
  .note {
    margin: 0;
    font-size: 0.8125rem;
    font-weight: 500;
    color: var(--text-secondary);
    padding: 0 2px;
  }
  .detail {
    display: flex;
    flex-direction: column;
    gap: 0.25rem;
  }
  .detail-link {
    align-self: flex-start;
    min-height: 2.75rem;
    padding: 0 2px;
    background: none;
    border: 0;
    font: inherit;
    font-size: 0.875rem;
    font-weight: 600;
    color: var(--ink);
    text-decoration: underline;
    cursor: pointer;
  }
  .tiles {
    display: grid;
    grid-template-columns: minmax(0, 1fr) minmax(0, 1fr);
    gap: 0.75rem;
  }
  .upcoming {
    display: flex;
    flex-direction: column;
    gap: 0.5rem;
  }
  h2 {
    margin: 0;
    font-size: 1rem;
    font-weight: 700;
  }
  ul {
    list-style: none;
    margin: 0;
    padding: 0;
  }
  li {
    min-height: 4rem;
    padding: 0 1rem;
    display: flex;
    align-items: center;
    gap: 0.75rem;
    border-top: 2px solid var(--separator);
  }
  li:first-child {
    border-top: 0;
  }
  .date {
    width: 2.75rem;
    height: 2.75rem;
    flex: none;
    display: flex;
    flex-direction: column;
    align-items: center;
    justify-content: center;
    background: var(--yellow);
    color: var(--on-accent);
    border: 2px solid var(--border-color);
    border-radius: 12px;
    line-height: 1;
  }
  .day {
    font-size: 1.0625rem;
    font-weight: 700;
  }
  .month {
    font-size: 0.625rem;
    font-weight: 600;
  }
  .what {
    flex: 1;
    min-width: 0;
    font-size: 1rem;
    font-weight: 600;
  }
  .value {
    font-size: 1rem;
    font-weight: 700;
  }
  .sr {
    position: absolute;
    width: 1px;
    height: 1px;
    overflow: hidden;
    clip-path: inset(50%);
    white-space: nowrap;
  }
</style>
