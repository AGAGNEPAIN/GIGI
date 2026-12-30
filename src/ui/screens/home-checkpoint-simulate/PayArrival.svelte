<script lang="ts">
  import {
    addDays,
    confirmArrival,
    latestCheckpoint,
    type Day,
    type ExpectedPay,
  } from '../../../engine';
  import { getApp } from '../../app/app.svelte';
  import { Button, DateSheet, Segmented, Sheet } from '../../components';
  import { cue } from '../../feedback';
  import { formatAmount } from '../../format';
  import { formatDay } from '../../format-date';
  import { t } from '../../i18n/index.svelte';
  import AmountBox from '../items-table-closing/AmountBox.svelte';
  import { amountToEntry, cleanEntry, entryAmount } from './checkpoint-model';
  import { incomeWordKey } from './income';

  /** "Il est arrivé": the day and the amount of an income without a fixed day, and what left with it. */
  interface Props {
    /** The income that arrived; the sheet is closed without one. */
    pay: ExpectedPay | undefined;
    onclose: () => void;
  }
  let { pay, onclose }: Props = $props();
  const app = getApp();
  const currency = $derived(app.data?.budget.currency ?? { code: 'EUR', exponent: 2 });
  const money = (units: number) => formatAmount(units, currency);

  type Choice = 'today' | 'yesterday' | 'other';
  let choice = $state<Choice>('today');
  let otherDay = $state<Day>(app.today);
  let dateOpen = $state(false);
  let text = $state('');
  let gone = $state<Record<string, boolean>>({});
  /** The answer about the last balance, once given; until then, what is most likely. */
  let answered = $state<'yes' | 'no'>();
  let error = $state<string>();
  let busy = $state(false);
  $effect(() => {
    if (!pay) return;
    choice = 'today';
    otherDay = app.today;
    text = amountToEntry(pay.amount);
    gone = Object.fromEntries(pay.paidWith.map((p) => [p.itemId, true]));
    answered = undefined;
    error = undefined;
  });

  const date = $derived(
    choice === 'today' ? app.today : choice === 'yesterday' ? addDays(app.today, -1) : otherDay,
  );
  const balance = $derived(app.data ? latestCheckpoint(app.data) : undefined);
  /** The balance may already hold the income: only the user knows. */
  const asked = $derived(balance !== undefined && balance.date >= date);
  const inBalance = $derived(answered ?? (balance && balance.date > date ? 'yes' : 'no'));

  async function save() {
    if (!pay || busy) return;
    const amount = entryAmount(cleanEntry(text));
    if (amount === undefined || amount <= 0) {
      error = t('hcs.pay.errorAmount');
      return;
    }
    if (date > app.today) {
      error = t('hcs.checkpoint.errorFuture');
      return;
    }
    const waiting = pay.paidWith.filter((p) => !gone[p.itemId]).map((p) => p.itemId);
    const arrival = {
      incomeId: pay.incomeId,
      month: pay.month,
      date,
      ...(amount === pay.amount ? {} : { amount }),
      ...(waiting.length > 0 ? { waiting } : {}),
    };
    const held = asked && inBalance === 'yes';
    busy = true;
    try {
      await app.update((d) => confirmArrival(d, { arrival, inBalance: held }));
      cue('coin');
      onclose();
    } catch {
      error = t('hcs.pay.errorSave');
    } finally {
      busy = false;
    }
  }
</script>

<Sheet
  open={pay !== undefined}
  title={pay ? t('hcs.pay.title', { income: pay.label }) : ''}
  closeLabel={t('common.close')}
  {onclose}
>
  {#if pay}
    <div class="stack">
      <h3>{t('hcs.pay.day')}</h3>
      <Segmented
        label={t('hcs.pay.day')}
        options={[
          { value: 'today', label: t('hcs.home.upcoming.today') },
          { value: 'yesterday', label: t('hcs.pay.yesterday') },
          {
            value: 'other',
            label: choice === 'other' ? formatDay(otherDay) : t('hcs.pay.otherDay'),
          },
        ]}
        bind:value={choice}
        onchange={(c) => {
          error = undefined;
          if (c === 'other') dateOpen = true;
        }}
      />
      <AmountBox
        label={t('hcs.pay.amount')}
        currencySymbol={currency.code === 'EUR' ? '€' : currency.code}
        bind:value={text}
      />
      {#if asked && balance}
        <h3>
          {t('hcs.pay.inBalance', {
            date: formatDay(balance.date),
            amount: money(balance.amount),
            income: t(incomeWordKey(pay.type)),
          })}
        </h3>
        <Segmented
          label={t('hcs.pay.inBalanceLabel')}
          options={[
            { value: 'yes', label: t('hcs.pending.yes') },
            { value: 'no', label: t('hcs.pay.notInBalance') },
          ]}
          bind:value={() => inBalance, (v) => (answered = v)}
        />
      {/if}
      {#if pay.paidWith.length > 0}
        <fieldset>
          <legend>{t('hcs.pay.with')}</legend>
          {#each pay.paidWith as p (p.itemId)}
            <label>
              <input type="checkbox" bind:checked={gone[p.itemId]} />
              <span class="name">{p.label}</span>
              <span class="amount">{money(p.amount)}</span>
            </label>
          {/each}
          <p>{t('hcs.pay.withHint')}</p>
        </fieldset>
      {/if}
      {#if error}<p class="error" role="alert">{error}</p>{/if}
      <Button disabled={busy} onclick={save}>{t('hcs.pay.save')}</Button>
    </div>
  {/if}
</Sheet>

<DateSheet
  open={dateOpen}
  title={t('hcs.pay.day')}
  closeLabel={t('common.close')}
  previousMonthLabel={t('hcs.checkpoint.previousMonth')}
  nextMonthLabel={t('hcs.checkpoint.nextMonth')}
  value={otherDay}
  onselect={(day) => {
    otherDay = day;
    dateOpen = false;
  }}
  onclose={() => (dateOpen = false)}
/>

<style>
  .stack {
    display: flex;
    flex-direction: column;
    gap: 0.75rem;
  }
  h3,
  legend {
    margin: 0;
    padding: 0;
    font-size: 0.9375rem;
    font-weight: 700;
    line-height: 1.35;
  }
  fieldset {
    margin: 0;
    padding: 0;
    border: 0;
    min-width: 0;
  }
  label {
    display: flex;
    align-items: center;
    gap: 0.75rem;
    min-height: var(--min-target);
    font-size: 0.9375rem;
    font-weight: 500;
    cursor: pointer;
  }
  label + label {
    border-top: 2px solid var(--separator);
  }
  input {
    flex: none;
    width: 1.375rem;
    height: 1.375rem;
    margin: 0;
    accent-color: var(--violet);
  }
  .name {
    flex: 1;
    min-width: 0;
    overflow-wrap: anywhere;
  }
  .amount {
    font-weight: 700;
  }
  p {
    margin: 0.25rem 0 0;
    font-size: 0.8125rem;
    font-weight: 500;
    line-height: 1.4;
    color: var(--text-secondary);
  }
  .error {
    font-weight: 600;
    color: var(--ink);
  }
</style>
