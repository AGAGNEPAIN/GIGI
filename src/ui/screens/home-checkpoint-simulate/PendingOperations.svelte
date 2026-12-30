<script lang="ts">
  import {
    addDays,
    awaitedOperations,
    earliestDate,
    type AwaitedOperation,
    type Day,
  } from '../../../engine';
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
  import { incomeWordKey } from './income';
  import FlowHeader from './FlowHeader.svelte';
  import { livingView } from './living-model';
  import LivingHero from './LivingHero.svelte';
  import { withQuery } from './query';
  import { parseQueryDay } from './simulate-model';

  const app = getApp();
  const query = router.query;
  const data = app.data;
  const amount = parseQuerySigned(query.amount);
  const asked = parseQueryDay(query.date);
  const date = asked !== undefined && asked <= app.today ? asked : undefined;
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
  const isMissing = (a: AwaitedOperation) =>
    known.some((k) => k.itemId === a.itemId && k.date === a.date);
  /** An income without a fixed day is there only when it is said to be; what is paid with it then follows. */
  const firstAnswer = (a: AwaitedOperation): 'yes' | 'no' => {
    if (query.pending === undefined && (a.unconfirmed || a.waiting)) return 'no';
    const pay = awaited.find((x) => x.itemId === a.payWith);
    if (pay && (query.pending === undefined || isMissing(pay))) return 'yes';
    return isMissing(a) ? 'no' : 'yes';
  };
  let answers = $state<('yes' | 'no')[]>(awaited.map(firstAnswer));
  /** What is paid with an income that is not there is not there either: nothing to ask. */
  const follows = (a: AwaitedOperation) =>
    a.payWith !== undefined &&
    answers[awaited.findIndex((x) => x.unconfirmed && x.itemId === a.payWith)] === 'no';
  const missing = $derived(awaited.filter((a, i) => answers[i] === 'no' || follows(a)));
  const pending = $derived(missing.map((m) => ({ itemId: m.itemId, date: m.date })));
  const entry = $derived(
    amount === undefined || date === undefined
      ? undefined
      : { id: editing?.id, date, amount, pending },
  );
  const living = $derived(
    data && entry ? livingView(applyCheckpoint(data, entry).data, app.today) : undefined,
  );
  const money = (units: number) => formatAmount(units, currency);
  const total = (income: boolean) =>
    missing.filter((m) => (m.nature === 'income') === income).reduce((sum, m) => sum + m.amount, 0);
  /** The figure stops the day before the next income: the late charges, due tomorrow, are in it only if that is later. */
  const deducted = $derived(
    date !== undefined &&
      (living?.nextIncome === undefined || living.nextIncome.date > addDays(date, 1)),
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

  function dueText(a: AwaitedOperation): string {
    const due: Day = a.date;
    const income = data?.incomes.find((x) => x.id === (a.payWith ?? a.itemId));
    if (a.payWith && income)
      return t('hcs.pending.withPay', { income: t(incomeWordKey(income.type)) });
    if (a.unconfirmed && income)
      return t('hcs.pending.between', {
        from: formatDay(earliestDate(income, due)),
        to: formatDay(due),
      });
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
    {#if !follows(a)}
      <Card radius={20} padding="0.75rem 0.875rem" element="section">
        <div class="line">
          <h2>{a.label}</h2>
          <span>{money(a.amount)}</span>
        </div>
        <p class="due">{dueText(a)}</p>
        <Segmented
          label={t('hcs.pending.question', { label: a.label })}
          options={[
            { value: 'yes', label: t('hcs.pending.yes') },
            { value: 'no', label: t('hcs.pending.no') },
          ]}
          bind:value={() => answers[i] ?? 'yes', (v) => (answers[i] = v)}
        />
      </Card>
    {/if}
  {/each}

  {#if living}
    <Card
      tone={living.left < 0 ? 'coral' : 'yellow'}
      radius={22}
      raised
      padding="0.75rem 1rem"
      element="section"
    >
      <LivingHero {living} {currency} max="2.75rem" />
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
  .note {
    margin: 2px 0 0;
    font-size: 0.875rem;
    font-weight: 700;
  }
  /* Pinned at the bottom: the frame's footer already adds 12 px. */
  .save {
    margin-bottom: 1.125rem;
  }
</style>
