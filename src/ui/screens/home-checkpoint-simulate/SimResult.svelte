<script lang="ts">
  import type { Currency } from '../../../engine';
  import { Verdict } from '../../components';
  import { formatAmount } from '../../format';
  import { formatDay, formatMonthYear } from '../../format-date';
  import { t } from '../../i18n/index.svelte';
  import { incomeWordKey } from './income';
  import type { SimMode, SimulateView } from './simulate-model';

  /** The verdict, what is left to live on with the purchase, and the share of the purchase in it. */
  interface Props {
    view: SimulateView;
    currency: Currency;
    mode: SimMode;
  }
  let { view, currency, mode }: Props = $props();
  const money = (units: number) => formatAmount(units, currency);
  const monthName = (month: string) => formatMonthYear(month).toLowerCase();
  const pay = $derived(
    view.nextIncome && {
      income: t(incomeWordKey(view.nextIncome.type)),
      date: formatDay(view.nextIncome.date),
    },
  );

  /** A short date ends with a dot ("28 déc."): at the end of a sentence there is only one. */
  const clean = (sentence: string) => sentence.replace(/\.\.$/, '.');
  const sentences = $derived.by(() => {
    const { current, later, missing } = view;
    const out: string[] = [];
    if (missing) {
      const amount = money(missing.amount);
      if (missing.when.kind === 'current')
        out.push(
          pay
            ? t(view.late ? 'hcs.sim.missing.currentLate' : 'hcs.sim.missing.current', {
                amount,
                ...pay,
              })
            : t('hcs.sim.missing.currentNoPay', { amount }),
        );
      else if (missing.when.kind === 'every') out.push(t('hcs.sim.missing.every', { amount }));
      else out.push(t('hcs.sim.missing.month', { amount, month: monthName(missing.when.month) }));
      if (missing.covered) out.push(t('hcs.sim.missing.covered'));
      return out;
    }
    if (current)
      out.push(
        pay
          ? t(view.late ? 'hcs.sim.left.currentLate' : 'hcs.sim.left.current', {
              amount: money(current.after),
              ...pay,
              perDay: money(current.perDayAfter),
              before: money(current.perDayBefore),
            })
          : t('hcs.sim.left.currentNoPay', { amount: money(current.after) }),
      );
    if (later) {
      const amounts = { amount: money(later.after), before: money(later.before) };
      const month = monthName(later.first);
      if (mode === 'once' || (later.count === 1 && !current))
        out.push(t('hcs.sim.left.month', { ...amounts, month }));
      else if (mode === 'recurring')
        out.push(
          current
            ? t('hcs.sim.left.then', amounts)
            : t('hcs.sim.left.fromMonth', { ...amounts, month }),
        );
      else if (later.count === 1) out.push(t('hcs.sim.left.thenOne', amounts));
      else
        out.push(
          t(current ? 'hcs.sim.left.thenCount' : 'hcs.sim.left.fromMonthCount', {
            ...amounts,
            month,
            count: later.count,
          }),
        );
    }
    return out;
  });

  // The bar shows the time that decides: where money is missing, else until the next pay, else the month concerned.
  const shown = $derived(
    view.missing && view.missing.when.kind !== 'current'
      ? view.later
      : (view.current ?? view.later),
  );
  const share = $derived(
    shown && shown.before > 0 ? Math.min(100, (shown.cost / shown.before) * 100) : 100,
  );
</script>

<Verdict verdict={view.verdict} title={t(view.verdict === 'yes' ? 'hcs.sim.yes' : 'hcs.sim.no')}>
  {#each sentences as sentence (sentence)}<p>{clean(sentence)}</p>{/each}
</Verdict>

{#if shown}
  <div class="share">
    <div class="bar" aria-hidden="true">
      <i class:short={view.missing !== undefined} style:width="{share}%"></i>
    </div>
    <div class="legend">
      <span>
        {t(
          mode === 'once'
            ? 'hcs.sim.bar.purchase'
            : shown.payments > 1
              ? 'hcs.sim.bar.installments'
              : 'hcs.sim.bar.installment',
          {
            amount: money(shown.cost),
          },
        )}
      </span>
      <span>
        {view.missing
          ? t('hcs.sim.bar.missing', { amount: money(view.missing.amount) })
          : t('hcs.sim.bar.left', { amount: money(shown.after) })}
      </span>
    </div>
  </div>
{/if}

<style>
  p {
    margin: 0;
  }
  p + p {
    margin-top: 0.25rem;
  }
  .share {
    background: var(--card);
    border: var(--edge);
    border-radius: 18px;
    padding: 0.75rem 1rem 0.625rem;
  }
  .bar {
    height: 1.375rem;
    border: var(--border);
    border-radius: 8px;
    overflow: hidden;
    background: var(--mint);
  }
  .bar i {
    display: block;
    height: 100%;
    background: var(--violet);
    border-right: 2px solid var(--border-color);
  }
  .bar i.short {
    background: var(--coral);
  }
  .legend {
    display: flex;
    justify-content: space-between;
    gap: 0.75rem;
    margin-top: 0.375rem;
    font-size: 0.8125rem;
    font-weight: 700;
  }
</style>
