<script lang="ts" module>
  import type { Currency, Operation } from '../../../engine';
  import { formatDay } from '../../format-date';
  import { t } from '../../i18n/index.svelte';
  import SumRows, { type SumRow } from './SumRows.svelte';

  export const operationLabel = (o: Operation): string =>
    o.nature === 'reimbursement' ? t('hcs.living.reimbursement', { label: o.label }) : o.label;
  export const operationRow = (o: Operation): SumRow => ({
    label: operationLabel(o),
    sub: o.waits ? t('hcs.home.upcoming.waits') : formatDay(o.date),
    units: o.amount,
    signed: true,
  });
</script>

<script lang="ts">
  /** Dated operations one by one, then what they leave to live on. */
  interface Props {
    first?: SumRow;
    operations: Operation[];
    minBalance?: number;
    total: number;
    currency: Currency;
  }
  let { first, operations, minBalance = 0, total, currency }: Props = $props();
  const rows = $derived<SumRow[]>([
    ...(first ? [first] : []),
    ...operations.map(operationRow),
    ...(minBalance !== 0
      ? [{ label: t('hcs.home.from.minBalance'), units: 0 - minBalance, signed: true }]
      : []),
    {
      label: t(total < 0 ? 'hcs.living.missing' : 'hcs.living.total'),
      units: Math.abs(total),
      strong: true,
    },
  ]);
</script>

<SumRows {rows} {currency} decimals />
