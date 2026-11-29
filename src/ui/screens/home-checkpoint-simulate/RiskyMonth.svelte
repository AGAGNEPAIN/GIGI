<script lang="ts">
  import { dayOfMonthOf } from '../../../engine';
  import ScreenFrame from '../../app/ScreenFrame.svelte';
  import { getApp } from '../../app/app.svelte';
  import { router } from '../../app/router.svelte';
  import { Button, Card } from '../../components';
  import Amount from '../../components/Amount.svelte';
  import { amountForScreenReader, formatAmount } from '../../format';
  import { formatDay, formatMonthYear } from '../../format-date';
  import { t } from '../../i18n/index.svelte';
  import BackLink from './BackLink.svelte';
  import { dayAxis } from './chart-labels';
  import TraceChart from './TraceChart.svelte';
  import FitAmount from './FitAmount.svelte';
  import { incomeWordKey } from './income';
  import { wholeUnits } from './money-text';
  import { riskyMonthModel } from './risky-month-model';

  const app = getApp();
  const data = $derived(app.data);
  // The month is the last segment of the path ("/risky-month/2026-11").
  const month = $derived.by(() => {
    try {
      return decodeURIComponent(router.path.split('/').pop() ?? '');
    } catch {
      return undefined; // a malformed escape ("%E0%A4%A") is a month that does not exist
    }
  });
  const model = $derived(
    data && month !== undefined ? riskyMonthModel(data, app.today, month) : undefined,
  );
  const currency = $derived(data?.budget.currency ?? { code: 'EUR', exponent: 2 });
  const negativeWord = $derived(t('common.negativeWord'));
  const exponent = $derived(currency.exponent);
  const lowWhole = $derived(model ? wholeUnits(model.low.balance, exponent) : 0);

  const caption = $derived.by(() => {
    if (!model) return '';
    const date = formatDay(model.low.date);
    if (!model.nextIncome) return t('hcs.risky.captionPlain', { date });
    const params = {
      date,
      income: t(incomeWordKey(model.nextIncome.type)),
      incomeDate: formatDay(model.nextIncome.date),
    };
    return (model.incomeGapDays ?? 99) <= 2
      ? t('hcs.risky.captionBefore', params)
      : t('hcs.risky.captionLater', params);
  });

  const curveLabel = $derived(
    model
      ? t('hcs.risky.label', {
          month: formatMonthYear(model.month).toLowerCase(),
          amount: amountForScreenReader(lowWhole, currency, negativeWord),
          date: formatDay(model.low.date),
        })
      : '',
  );

  const negative = $derived(model ? model.low.balance < 0 : false);
  // "− 280 € le 27": the day of the month, "1er" for the first.
  const markerText = $derived(
    model
      ? t('hcs.risky.marker', {
          amount: formatAmount(lowWhole, currency),
          day: dayOfMonthOf(model.low.date) === 1 ? '1er' : String(dayOfMonthOf(model.low.date)),
        })
      : '',
  );
</script>

<ScreenFrame
  screen="RiskyMonth"
  state={model ? (model.atRisk ? 'risk' : 'ok') : 'not-found'}
  gap={0.625}
  top={0.5}
>
  {#snippet footer()}
    <div class="actions">
      <Button size="lg" onclick={() => router.go('/checkpoint')}>{t('hcs.update')}</Button>
      <Button variant="secondary" size="md" onclick={() => router.go('/simulate')}>
        {t('hcs.canIAfford')}
      </Button>
    </div>
  {/snippet}
  <div class="top">
    <BackLink label={t('hcs.back.curve')} onclick={() => router.go('/curve')} />
    {#if model?.atRisk}
      <span class="badge">{t('hcs.risky.badge')}</span>
    {/if}
  </div>

  {#if model}
    <h1>{formatMonthYear(model.month)}</h1>

    <Card
      tone={model.atRisk ? 'coral' : 'yellow'}
      radius={24}
      shadow={5}
      padding="0.875rem 1.125rem"
      element="section"
    >
      <div class="hero">
        <p class="label">{t('hcs.risky.lowPoint')}</p>
        <FitAmount
          units={lowWhole}
          {currency}
          {negativeWord}
          max="3.25rem"
          tracking={-0.03}
          leading={1.05}
        />
        <p class="sub">{caption}</p>
      </div>
    </Card>

    <Card radius={22} padding="0.625rem 0.875rem 0.375rem" element="section">
      <TraceChart
        height={110}
        zeroY={negative ? 70 : 100}
        zone={negative}
        series={[{ values: model.points.map((p) => p.balance), style: 'main' }]}
        label={curveLabel}
        xLabels={dayAxis(model.points)}
        axisGap={2}
        markers={[
          {
            index: model.lowIndex,
            tone: negative ? 'coral' : 'yellow',
            text: markerText,
            side: 'left',
            textGap: 10,
            textDy: -28,
          },
        ]}
        area={!negative}
      />
    </Card>

    <h2>{model.atRisk ? t('hcs.risky.why') : t('hcs.risky.whyOk')}</h2>
    <Card radius={22} shadow={0} padding="0" element="div">
      <ul>
        {#each model.rows as row, i (i)}
          <li>
            <span class="what">
              {#if row.kind === 'balance'}
                {t('hcs.risky.balanceOn', { date: formatDay(row.date) })}
              {:else if row.kind === 'charges'}
                {t('hcs.risky.charges')}
              {:else if row.kind === 'untracked'}
                {t('hcs.risky.untracked', { days: row.days })}
              {:else if row.kind === 'income'}
                {row.label !== undefined && row.date !== undefined
                  ? t('hcs.risky.incomeOne', { label: row.label, date: formatDay(row.date) })
                  : t('hcs.risky.incomeMany')}
              {:else}
                {t('hcs.risky.closed')}
              {/if}
            </span>
            <span class="value">
              <Amount
                units={row.amount}
                {currency}
                {negativeWord}
                signed={row.kind !== 'balance'}
              />
            </span>
          </li>
        {/each}
      </ul>
    </Card>

    <p class="basis">
      {model.provision === 'active'
        ? t('hcs.risky.basis', { amount: formatAmount(model.untrackedPerDay, currency) })
        : t('hcs.risky.noBasis')}
    </p>
  {:else}
    <h1>{t('hcs.risky.notFound')}</h1>
  {/if}
</ScreenFrame>

<style>
  .top {
    display: flex;
    align-items: center;
    justify-content: space-between;
    height: 2.75rem;
  }
  .badge {
    background: var(--coral-light);
    color: var(--on-accent);
    border: 2px solid var(--border-color);
    border-radius: 999px;
    padding: 3px 10px;
    font-size: 0.8125rem;
    font-weight: 700;
  }
  h1 {
    margin: 0;
    font-size: 1.875rem;
    font-weight: 700;
    line-height: 1.08;
    letter-spacing: -0.03em;
  }
  .hero {
    display: flex;
    flex-direction: column;
    gap: 2px;
    min-width: 0;
  }
  .label {
    margin: 0;
    font-size: 0.9375rem;
    font-weight: 600;
  }
  .sub {
    margin: 0;
    font-size: 0.9375rem;
    font-weight: 500;
  }
  h2 {
    margin: 0 0 -4px;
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
    min-height: 2.75rem;
    padding: 0 1rem;
    display: flex;
    align-items: center;
    justify-content: space-between;
    gap: 0.75rem;
    font-size: 0.9375rem;
    font-weight: 600;
    border-top: 2px solid var(--separator);
  }
  li:first-child {
    border-top: 0;
  }
  li .value {
    font-weight: 700;
    flex: none;
  }
  .basis {
    margin: 0;
    background: var(--card);
    border: 2.5px dashed var(--border-color);
    border-radius: 16px;
    padding: 0.75rem 0.875rem;
    font-size: 0.875rem;
    font-weight: 500;
    line-height: 1.4;
  }
  /* 14 px under the buttons: the frame's footer adds 12. */
  .actions {
    display: flex;
    flex-direction: column;
    gap: 0.625rem;
    margin-bottom: 2px;
  }
</style>
