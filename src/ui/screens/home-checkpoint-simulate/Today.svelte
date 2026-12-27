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
  import { agoText } from './text';
  import { todayModel, todayParts } from './today-model';

  const app = getApp();
  const data = $derived(app.data);
  const model = $derived(data ? todayModel(data, app.today) : undefined);
  const currency = $derived(data?.budget.currency ?? { code: 'EUR', exponent: 2 });
  const negativeWord = $derived(t('common.negativeWord'));
  const exponent = $derived(currency.exponent);
  // The headline of the home screen links here for its calculation.
  let detailOpen = $state(router.query.detail === '1');
  const parts = $derived(model ? todayParts(model, exponent) : undefined);
  const headlineText = $derived(formatAmount(parts?.headline ?? 0, currency));
  /** The rows of the calculation, then what the result is made of. Empty rows are left out. */
  const rows = $derived.by(() => {
    if (!model || !parts) return { sum: [], split: [] };
    const estimated = model.balanceDate < app.today;
    return {
      sum: [
        {
          key: estimated ? 'hcs.today.detail.balanceEstimated' : 'hcs.today.detail.balance',
          units: parts.balance,
        },
        { key: 'hcs.today.detail.charges', units: 0 - parts.charges },
        { key: 'hcs.today.detail.minBalance', units: 0 - parts.minBalance },
      ].filter((r, i) => i === 0 || r.units !== 0),
      split: [
        { key: 'hcs.today.detail.variable', units: parts.variable },
        { key: 'hcs.today.detail.untracked', units: parts.untracked },
        {
          key: parts.spare < 0 ? 'hcs.today.detail.short' : 'hcs.today.detail.spare',
          units: parts.spare,
        },
      ].filter((r) => r.units !== 0),
    };
  });
  /** The mockup lists the next four due dates. */
  const UPCOMING_SHOWN = 4;
</script>

<ScreenFrame
  screen="Today"
  tab="home"
  state={model
    ? model.staleBalanceDays !== undefined
      ? 'ready stale-balance'
      : 'ready'
    : 'no-balance'}
  gap={0.75}
  top={0.625}
>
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
      tone={model.belowMinimum ? 'coral' : 'mint'}
      radius={26}
      shadow={5}
      padding="1.125rem 1.25rem"
      element="section"
    >
      <div class="hero">
        <div class="label-row">
          <p class="label">{t('hcs.today.left')}</p>
          <button
            type="button"
            class="detail-link"
            aria-expanded={detailOpen}
            aria-controls="today-detail"
            onclick={() => (detailOpen = !detailOpen)}
          >
            {detailOpen ? t('hcs.today.detailHide') : t('hcs.today.detail')}
          </button>
        </div>
        <div class="amount-line" style:--n={headlineText.length}>
          <span class="num"><Amount units={parts?.headline ?? 0} {currency} {negativeWord} /></span>
        </div>
        <p class="sub">
          {model.nextIncome
            ? t('hcs.today.until', {
                income: t(incomeWordKey(model.nextIncome.type)),
                date: formatDay(model.nextIncome.date),
              })
            : t('hcs.today.untilNone')}
        </p>
        <p class="basis">
          {parts && parts.perDay > 0
            ? t('hcs.today.perDay', {
                amount: formatAmount(parts.perDay, currency),
                date: formatDay(model.balanceDate),
              })
            : t('hcs.today.basis', { date: formatDay(model.balanceDate) })}
        </p>
        <div id="today-detail" hidden={!detailOpen}>
          <dl>
            {#each rows.sum as row (row.key)}
              <div>
                <dt>{t(row.key)}</dt>
                <dd><Amount units={row.units} {currency} {negativeWord} /></dd>
              </div>
            {/each}
            <div class="total">
              <dt>{t('hcs.today.detail.left')}</dt>
              <dd><Amount units={parts?.left ?? 0} {currency} {negativeWord} /></dd>
            </div>
            {#each rows.split as row (row.key)}
              <div class="part">
                <dt>{t(row.key)}</dt>
                <dd><Amount units={row.units} {currency} {negativeWord} /></dd>
              </div>
            {/each}
          </dl>
        </div>
      </div>
    </Card>

    {#if model.belowMinimum}
      <p class="note" role="status">
        {t('hcs.today.belowMinimum', { date: formatDay(model.lowPoint.date) })}
      </p>
    {:else if !model.provisionActive}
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
            {#each model.upcoming.slice(0, UPCOMING_SHOWN) as u (u.date + u.itemId)}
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
</ScreenFrame>

<style>
  .back {
    display: flex;
    align-items: center;
    height: 2.75rem;
  }
  .title-row {
    display: flex;
    align-items: center;
    justify-content: space-between;
    gap: 0.5rem;
    height: 2.25rem;
  }
  h1 {
    margin: 0;
    font-size: 1.75rem;
    font-weight: 700;
    letter-spacing: -0.02em;
  }
  .hero {
    display: flex;
    flex-direction: column;
    gap: 2px;
    min-width: 0;
    container-type: inline-size;
  }
  .label-row {
    display: flex;
    align-items: center;
    justify-content: space-between;
    gap: 0.5rem;
  }
  .label {
    margin: 0;
    font-size: 1rem;
    font-weight: 600;
  }
  .amount-line {
    /* The amount shrinks to the width of the card. */
    font-size: min(3.75rem, calc(100cqw / (var(--n) * 0.64)));
    font-weight: 700;
    line-height: 1.02;
    letter-spacing: -0.03em;
    white-space: nowrap;
  }
  .sub {
    margin: 0;
    font-size: 0.9375rem;
    font-weight: 500;
  }
  .basis {
    margin: 0.25rem 0 0;
    font-size: 0.8125rem;
    font-weight: 500;
  }
  dl {
    margin: 0.625rem 0 0;
    padding-top: 0.5rem;
    border-top: 2px solid currentColor;
    font-size: 0.875rem;
    font-weight: 600;
  }
  dl > div {
    display: flex;
    justify-content: space-between;
    align-items: baseline;
    gap: 0.75rem;
    padding: 0.1875rem 0;
  }
  dd {
    margin: 0;
    flex: none;
    font-weight: 700;
  }
  dl > .total {
    margin-top: 0.25rem;
    padding-top: 0.375rem;
    border-top: 2px solid currentColor;
    font-weight: 700;
  }
  dl > .part {
    padding-left: 0.75rem;
    font-size: 0.8125rem;
    font-weight: 500;
  }
  .note {
    margin: 0;
    font-size: 0.8125rem;
    font-weight: 500;
    color: var(--text-secondary);
    padding: 0 2px;
  }
  /* In the corner of the card, level with the label: the 44 px target does not make the label row taller. */
  .detail-link {
    flex: none;
    min-height: 2.75rem;
    margin: -0.75rem -0.375rem -0.75rem 0;
    padding: 0 0.375rem;
    background: none;
    border: 0;
    font: inherit;
    font-size: 0.8125rem;
    font-weight: 700;
    color: inherit;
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
    box-sizing: content-box;
    min-height: 3.5rem;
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
    box-sizing: content-box;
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
