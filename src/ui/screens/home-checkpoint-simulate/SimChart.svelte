<script lang="ts">
  import type { Currency } from '../../../engine';
  import { wholeUnits } from './money-text';
  import { Card, CashCurve } from '../../components';
  import { formatAmount } from '../../format';
  import { t } from '../../i18n/index.svelte';
  import { dayAxis } from './chart-labels';
  import Legend from './Legend.svelte';
  import type { SimulateView } from './simulate-model';

  interface Props {
    view: SimulateView;
    /** Spoken description of the two curves. */
    label: string;
    withLabel: string;
    currency: Currency;
  }
  let { view, label, withLabel, currency }: Props = $props();
</script>

<!-- Two curves over the window around the purchase: dashed violet without it, solid dark with it. -->
<Card radius={22} padding="0.75rem 0.875rem 0.5rem" element="section">
  <CashCurve
    series={[
      { values: view.withoutPurchase.map((p) => p.balance), variant: 'compare' },
      { values: view.withPurchase.map((p) => p.balance), variant: 'main' },
    ]}
    {label}
    xLabels={dayAxis(view.withPurchase)}
    markers={[
      {
        index: view.lowIndex,
        tone: view.verdict === 'no' ? 'coral' : 'yellow',
        // The mockup labels the low point when it is below zero.
        text:
          view.low.balance < 0
            ? formatAmount(wholeUnits(view.low.balance, currency.exponent), currency)
            : undefined,
      },
    ]}
    height={120}
  />
  <div class="legend">
    <Legend withoutLabel={t('hcs.sim.legendWithout')} {withLabel} />
  </div>
</Card>

<style>
  .legend {
    padding-top: 0.375rem;
  }
</style>
