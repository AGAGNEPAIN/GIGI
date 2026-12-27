<script lang="ts">
  import { addDays, awaitedOperations, type Day } from '../../../engine';
  import ScreenFrame from '../../app/ScreenFrame.svelte';
  import { getApp } from '../../app/app.svelte';
  import { router } from '../../app/router.svelte';
  import { Button, Card, Segmented } from '../../components';
  import { formatAmount } from '../../format';
  import { formatDay } from '../../format-date';
  import { t } from '../../i18n/index.svelte';
  import { submitBalance } from './checkpoint-actions';
  import {
    applyCheckpoint,
    parseQuerySigned,
    pendingFromQuery,
    pendingToQuery,
  } from './checkpoint-model';
  import FitAmount from './FitAmount.svelte';
  import FlowHeader from './FlowHeader.svelte';
  import { incomeWordKey } from './income';
  import { withQuery } from './query';
  import { parseQueryDay } from './simulate-model';
  import { todayModel, todayParts } from './today-model';

  const app = getApp();
  const query = router.query;
  const data = app.data;
  const amount = parseQuerySigned(query.amount);
  const asked = parseQueryDay(query.date);
  const date = asked !== undefined && asked <= app.today ? asked : undefined;
  const declared = parseQuerySigned(query.exceptional);
  const exceptional = declared !== undefined && declared > 0 ? declared : undefined;
  // Only an existing balance can be edited; anything else in the query is ignored.
  const editing = data?.checkpoints.find((c) => c.id === query.edit);
  const awaited =
    data && amount !== undefined && date !== undefined
      ? awaitedOperations(data, date, editing?.id)
      : [];
  const currency = data?.budget.currency ?? { code: 'EUR', exponent: 2 };

  // The answers of the link, else those of the balance that this one edits or replaces, else everything went through.
  const known =
    pendingFromQuery(awaited, query.pending) ??
    (editing ?? data?.checkpoints.find((c) => c.date === date))?.pending ??
    [];
  let answers = $state<('yes' | 'no')[]>(
    awaited.map((a) =>
      known.some((k) => k.itemId === a.itemId && k.date === a.date) ? 'no' : 'yes',
    ),
  );
  const missing = $derived(awaited.filter((_, i) => answers[i] === 'no'));
  const pending = $derived(missing.map((m) => ({ itemId: m.itemId, date: m.date })));
  const entry = $derived(
    amount === undefined || date === undefined
      ? undefined
      : { id: editing?.id, date, amount, exceptional, pending },
  );
  const today = $derived(
    data && entry ? todayModel(applyCheckpoint(data, entry).data, app.today) : undefined,
  );
  const parts = $derived(today ? todayParts(today, currency.exponent) : undefined);
  const money = (units: number) => formatAmount(units, currency);
  const total = (income: boolean) =>
    missing.filter((m) => (m.nature === 'income') === income).reduce((sum, m) => sum + m.amount, 0);
  /** The figure stops the day before the next income: the late charges, due tomorrow, are in it only if that is later. */
  const deducted = $derived(
    date !== undefined &&
      (today?.nextIncome === undefined || today.nextIncome.date > addDays(date, 1)),
  );
  const note = $derived.by(() => {
    const pay = total(false);
    const receive = total(true);
    if (pay === 0 && receive === 0) return t('hcs.pending.allDone');
    const out: string[] = [];
    if (pay > 0)
      out.push(
        t(deducted && receive === 0 ? 'hcs.pending.deducted' : 'hcs.pending.toPay', {
          amount: money(pay),
        }),
      );
    if (receive > 0) out.push(t('hcs.pending.toReceive', { amount: money(receive) }));
    return out.join(', ');
  });
  let saving = $state(false);

  // Opened without a balance, or with nothing to ask: back to the form.
  $effect(() => {
    if (awaited.length === 0) router.replace('/checkpoint');
  });

  function dueText(due: Day): string {
    const key =
      due === app.today
        ? 'hcs.pending.dueToday'
        : due === addDays(app.today, -1)
          ? 'hcs.pending.dueYesterday'
          : 'hcs.pending.due';
    return t(key, { date: formatDay(due) });
  }

  function back() {
    router.go(
      withQuery('/checkpoint', {
        amount,
        date,
        edit: editing?.id,
        exceptional,
        pending: pendingToQuery(awaited, pending),
      }),
    );
  }

  async function save() {
    if (saving || !entry) return;
    saving = true;
    try {
      router.go(await submitBalance(app, entry));
    } finally {
      saving = false;
    }
  }
</script>

<ScreenFrame screen="PendingOperations" gap={0.75}>
  {#snippet footer()}
    <div class="save"><Button size="lg" onclick={save}>{t('hcs.pending.save')}</Button></div>
  {/snippet}
  <FlowHeader
    backLabel={t('common.back')}
    onback={back}
    title={t('hcs.checkpoint.title')}
    spacer={4}
  />

  <h1>{t('hcs.pending.title')}</h1>
  <p class="intro">{t('hcs.pending.intro')}</p>

  {#each awaited as a, i (`${a.itemId}|${a.date}`)}
    <Card radius={20} shadow={0} padding="0.75rem 0.875rem" element="section">
      <div class="line">
        <h2>{a.label}</h2>
        <span>{money(a.amount)}</span>
      </div>
      <p class="due">{dueText(a.date)}</p>
      <Segmented
        label={t('hcs.pending.question', { label: a.label })}
        options={[
          { value: 'yes', label: t('hcs.pending.yes') },
          { value: 'no', label: t('hcs.pending.no') },
        ]}
        bind:value={() => answers[i] ?? 'yes', (v) => (answers[i] = v)}
      />
    </Card>
  {/each}

  {#if today && parts}
    <Card
      tone={today.belowMinimum ? 'coral' : 'yellow'}
      radius={22}
      shadow={4}
      padding="0.75rem 1rem"
      element="section"
    >
      <h2>{t('hcs.today.left')}</h2>
      <FitAmount
        units={parts.headline}
        {currency}
        negativeWord={t('common.negativeWord')}
        max="2.75rem"
      />
      <p class="until">
        {today.nextIncome
          ? t('hcs.today.until', {
              income: t(incomeWordKey(today.nextIncome.type)),
              date: formatDay(today.nextIncome.date),
            })
          : t('hcs.today.untilNone')}
      </p>
      <p class="note" aria-live="polite">{note}</p>
    </Card>
  {/if}
</ScreenFrame>

<style>
  h1 {
    margin: 0;
    font-size: 1.75rem;
    font-weight: 700;
    line-height: 1.12;
    letter-spacing: -0.02em;
  }
  h2 {
    margin: 0;
    font-size: 1rem;
    font-weight: 700;
    min-width: 0;
    overflow-wrap: anywhere;
  }
  .intro {
    margin: 0;
    font-size: 0.9375rem;
    font-weight: 500;
    line-height: 1.4;
    color: var(--text-secondary);
  }
  .line {
    display: flex;
    justify-content: space-between;
    align-items: baseline;
    gap: 0.75rem;
    font-weight: 700;
  }
  .line span {
    flex: none;
  }
  .due {
    margin: 2px 0 0.625rem;
    font-size: 0.8125rem;
    font-weight: 500;
    color: var(--text-secondary);
  }
  .until,
  .note {
    margin: 2px 0 0;
    font-size: 0.875rem;
    font-weight: 500;
  }
  .note {
    font-weight: 700;
  }
  /* Pinned at the bottom: the frame's footer already adds 12 px. */
  .save {
    margin-bottom: 1.125rem;
  }
</style>
