<script lang="ts">
  import { getApp } from '../../../app/app.svelte';
  import { router } from '../../../app/router.svelte';
  import ScreenFrame from '../ui/Frame.svelte';
  import { Amount, Card, Icon, SectionTitle } from '../../../components';
  import { formatAmount } from '../../../format';
  import { formatDay } from '../../../format-date';
  import { LOCALE, m } from '../msg';
  import ListRow from '../ui/ListRow.svelte';
  import { incomeList, monthName, type Cadence } from './income-model';

  const app = getApp();
  $effect(() => {
    if (app.status === 'ready' && !app.data) router.replace('/start');
  });

  const data = $derived(app.data);
  const list = $derived(data ? incomeList(data, app.today) : undefined);
  const currency = $derived(data?.budget.currency);

  /** "le 28", or "entre le 27 et le 31" without a fixed day. */
  const dayPart = (c: { day: number; earliest?: number }) =>
    c.earliest === undefined
      ? m('incomes.form.dayValue', { day: c.day })
      : m('incomes.cadence.between', { from: c.earliest, to: c.day });

  function cadenceText(c: Cadence): string {
    switch (c.kind) {
      case 'monthly':
        return m('incomes.cadence.monthly', { day: dayPart(c) });
      case 'quarterly':
        return m('incomes.cadence.quarterly', { day: dayPart(c) });
      case 'every':
        return m('incomes.cadence.every', { n: c.n, day: dayPart(c) });
      case 'yearly':
        return m('incomes.cadence.yearly', { month: monthName(c.month, LOCALE) });
      case 'once':
        return m('incomes.cadence.once', { date: formatDay(c.date, LOCALE) });
    }
  }
</script>

<ScreenFrame screen="Incomes" tab="settings" top={1.375}>
  <div class="top">
    <h1>{m('incomes.title')}</h1>
    <button
      type="button"
      class="add"
      aria-label={m('incomes.add.aria')}
      onclick={() => router.go('/settings/incomes/new')}
    >
      <Icon name="plus" size={18} stroke={2.6} />
      {m('incomes.add')}
    </button>
  </div>

  {#if list && currency}
    <Card tone="mint" radius={26} raised padding="1rem 1.125rem">
      <div class="total">
        <span class="caption">{m('incomes.month')}</span>
        <span class="big" data-testid="month-total">
          <Amount units={list.monthTotal} {currency} negativeWord={m('common.negativeWord')} />
        </span>
        <span class="caption small">
          {m('incomes.oneOff', { amount: formatAmount(list.oneOffInMonth, currency, LOCALE) })}
        </span>
      </div>
    </Card>

    {#if list.recurring.length > 0}
      <section>
        <SectionTitle>{m('incomes.recurring')}</SectionTitle>
        <Card radius={20} padding="0">
          {#each list.recurring as r, i (r.id)}
            <ListRow
              first={i === 0}
              title={r.label}
              sub={cadenceText(r.cadence)}
              trailing={formatAmount(r.amount, currency, LOCALE)}
              onclick={() => router.go(`/settings/incomes/${r.id}`)}
            />
          {/each}
        </Card>
      </section>
    {/if}

    {#if list.upcoming.length > 0}
      <section>
        <SectionTitle>{m('incomes.upcoming')}</SectionTitle>
        <Card radius={20} padding="0">
          {#each list.upcoming as r, i (r.id)}
            <ListRow
              first={i === 0}
              title={r.label}
              sub={cadenceText(r.cadence)}
              trailing={formatAmount(r.amount, currency, LOCALE)}
              onclick={() => router.go(`/settings/incomes/${r.id}`)}
            />
          {/each}
        </Card>
      </section>
    {/if}
  {/if}
</ScreenFrame>

<style>
  .top {
    display: flex;
    align-items: center;
    justify-content: space-between;
    gap: 0.75rem;
  }
  h1 {
    margin: 0;
    font-size: 1.75rem;
    line-height: 2.25rem;
    font-weight: 700;
    letter-spacing: -0.02em;
  }
  .add {
    min-height: var(--min-target);
    border: var(--outline);
    border-radius: 0.875rem;
    background: var(--violet);
    color: var(--on-violet);
    box-shadow: var(--shadow);
    display: flex;
    align-items: center;
    gap: 0.375rem;
    padding: 0 0.875rem 0 0.625rem;
    font-family: inherit;
    font-size: 0.9375rem;
    font-weight: 700;
    cursor: pointer;
    white-space: nowrap;
  }
  .total {
    display: flex;
    flex-direction: column;
    gap: 2px;
  }
  .caption {
    font-size: 0.9375rem;
    font-weight: 600;
  }
  .small {
    font-size: 0.875rem;
    font-weight: 500;
  }
  .big {
    font-size: 3.5rem;
    line-height: 3.875rem;
    font-weight: 700;
    letter-spacing: -0.03em;
  }
  section {
    display: flex;
    flex-direction: column;
    gap: 0.375rem;
  }
</style>
