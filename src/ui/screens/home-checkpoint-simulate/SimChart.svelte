<script lang="ts">
  import type { Currency } from '../../../engine';
  import { wholeUnits } from './money-text';
  import { getApp } from '../../app/app.svelte';
  import { Card } from '../../components';
  import { formatAmount } from '../../format';
  import { formatDay } from '../../format-date';
  import { t } from '../../i18n/index.svelte';
  import { evenIndices } from './chart-labels';
  import { incomeOn, incomeWordKey } from './income';
  import Legend from './Legend.svelte';
  import type { SimulateView } from './simulate-model';
  import TraceChart from './TraceChart.svelte';

  interface Props {
    view: SimulateView;
    /** Spoken description of the two curves. */
    label: string;
    withLabel: string;
    currency: Currency;
    /** The spread screen's chart: a little shorter, with no day labels and no marker. */
    spread?: boolean;
  }
  let { view, label, withLabel, currency, spread = false }: Props = $props();

  const app = getApp();
  const height = $derived(spread ? 96 : 104);
  const zeroY = $derived(spread ? 70 : 74);
  const below = $derived(view.low.balance < 0);

  // Day labels under the curve: the first day, the middle one (named after the income when one arrives that day) and
  // the last day.
  const axis = $derived.by(() => {
    const points = view.withPurchase;
    return evenIndices(points.length, 3).map((i) => {
      const day = points[i]!.date;
      const income = app.data ? incomeOn(app.data, day) : undefined;
      return income && i !== 0 && i !== points.length - 1
        ? t('hcs.sim.axisIncome', { date: formatDay(day), income: t(incomeWordKey(income.type)) })
        : formatDay(day);
    });
  });
</script>

<!-- Two curves over the window around the purchase: dashed violet without it, solid dark with it. -->
<Card
  radius={22}
  padding={spread ? '0.625rem 0.875rem 0.375rem' : '0.75rem 0.875rem 0.5rem'}
  element="section"
>
  <TraceChart
    {label}
    {height}
    {zeroY}
    zone
    zoneLabel={spread || below
      ? undefined
      : { text: t('hcs.curve.badge.zero'), size: 11, y: height - 6 }}
    series={[
      {
        values: view.withoutPurchase.map((p) => p.balance),
        style: 'compare',
      },
      { values: view.withPurchase.map((p) => p.balance), style: 'main', strokeWidth: 3.5 },
    ]}
    markers={spread
      ? []
      : [
          {
            index: view.lowIndex,
            tone: view.verdict === 'no' ? 'coral' : view.verdict === 'tight' ? 'yellow' : 'mint',
            // The mockup labels the low point when it is below zero.
            text: below
              ? formatAmount(wholeUnits(view.low.balance, currency.exponent), currency)
              : undefined,
            side: 'left',
            textDy: 13,
          },
        ]}
    xLabels={spread ? [] : axis}
    axisGap={2}
  />
  <div class="legend" class:spread>
    <Legend withoutLabel={t('hcs.sim.legendWithout')} {withLabel} />
  </div>
</Card>

<style>
  .legend {
    padding-top: 0.5rem;
  }
  .legend.spread {
    padding-top: 0.375rem;
  }
</style>
