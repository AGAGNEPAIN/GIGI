<script lang="ts">
  import type { Currency, Operation } from '../../../engine';
  import { formatDay } from '../../format-date';
  import { t } from '../../i18n/index.svelte';
  import SumRows, { type SumRow } from './SumRows.svelte';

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
    ...operations.map((o) => ({
      label:
        o.nature === 'reimbursement' ? t('hcs.living.reimbursement', { label: o.label }) : o.label,
      sub: formatDay(o.date),
      units: o.amount,
      signed: true,
    })),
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
