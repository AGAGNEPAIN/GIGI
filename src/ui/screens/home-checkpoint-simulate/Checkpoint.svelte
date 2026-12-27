<script lang="ts">
  import { awaitedOperations, type Day } from '../../../engine';
  import ScreenFrame from '../../app/ScreenFrame.svelte';
  import { getApp } from '../../app/app.svelte';
  import { router } from '../../app/router.svelte';
  import { Button, DateSheet, Icon, Keypad, MoneyField } from '../../components';
  import { formatDay, formatDayWithYear } from '../../format-date';
  import { t } from '../../i18n/index.svelte';
  import { submitBalance } from './checkpoint-actions';
  import {
    amountToEntry,
    cleanEntry,
    entryAmount,
    entryProblem,
    exceptionalAmount,
    groupEntry,
    parseQuerySigned,
    pressKey,
    recentGap,
    sameDayConflict,
    type EntryProblem,
  } from './checkpoint-model';
  import FlowHeader from './FlowHeader.svelte';
  import { withQuery } from './query';
  import { agoText } from './text';
  import { parseQueryDay } from './simulate-model';

  const app = getApp();
  const data = $derived(app.data);
  const symbol = $derived(
    data?.budget.currency.code === 'EUR' ? '€' : (data?.budget.currency.code ?? '€'),
  );

  // Starting values: the balance being edited, or what the query carries (`amount` in minor units, `date`).
  const query = router.query;
  const editId = query.edit;
  const editing = editId ? app.data?.checkpoints.find((c) => c.id === editId) : undefined;
  const startAmount = parseQuerySigned(query.amount) ?? editing?.amount;
  let text = $state(startAmount === undefined ? '' : amountToEntry(startAmount));
  let date = $state<Day>(parseQueryDay(query.date) ?? editing?.date ?? app.today);
  const startExceptional = parseQuerySigned(query.exceptional) ?? editing?.exceptional;
  let exceptionalOpen = $state(startExceptional !== undefined && startExceptional > 0);
  let exceptionalText = $state(
    startExceptional !== undefined && startExceptional > 0 ? amountToEntry(startExceptional) : '',
  );
  let sheetOpen = $state(false);
  let problem = $state<EntryProblem | undefined>(undefined);
  let saving = $state(false);

  const amount = $derived(entryAmount(text));
  const exceptional = $derived(exceptionalOpen ? exceptionalAmount(exceptionalText) : undefined);
  const gap = $derived(data ? recentGap(data, date, editing?.id) : undefined);
  const sameDay = $derived(data ? sameDayConflict(data, date, editing?.id) : false);
  const stateName = $derived(gap !== undefined ? 'recent' : editing ? 'edit' : 'new');
  const dateText = $derived(
    date === app.today
      ? t('hcs.checkpoint.today', { date: formatDay(date) })
      : date.slice(0, 4) === app.today.slice(0, 4)
        ? formatDay(date)
        : formatDayWithYear(date),
  );

  function backToHome() {
    router.go('/home');
  }

  async function submit() {
    if (!data || saving) return;
    problem = entryProblem(amount, date, app.today);
    if (problem !== undefined || amount === undefined) return;
    // Something was planned in the last days: the bank may not have counted it yet.
    if (awaitedOperations(data, date, editing?.id).length > 0) {
      router.go(
        withQuery('/checkpoint/pending', {
          amount,
          date,
          edit: editing?.id,
          exceptional,
          // The answers already given only make sense for the same day.
          pending: date === query.date ? query.pending : undefined,
        }),
      );
      return;
    }
    saving = true;
    try {
      router.go(await submitBalance(app, { id: editing?.id, date, amount, exceptional }));
    } finally {
      saving = false;
    }
  }
</script>

<ScreenFrame screen="Checkpoint" state={stateName} gap={0.75}>
  {#snippet footer()}
    <Button size="lg" onclick={submit}>{t('hcs.checkpoint.validate')}</Button>
    <div class="keys">
      <Keypad
        minusLabel={t('hcs.checkpoint.minus')}
        backspaceLabel={t('hcs.checkpoint.erase')}
        decimalLabel={t('hcs.checkpoint.comma')}
        onpress={(key) => {
          text = pressKey(text, key);
          problem = undefined;
        }}
      />
    </div>
  {/snippet}
  <FlowHeader
    backLabel={t('common.cancel')}
    onback={backToHome}
    title={t('hcs.checkpoint.title')}
    heading
  />

  <p class="intro">{t('hcs.checkpoint.intro')}</p>

  <MoneyField
    label={t('hcs.checkpoint.field')}
    currencySymbol={symbol}
    keypad
    bind:value={() => groupEntry(text), (v) => (text = cleanEntry(v))}
    onchange={() => (problem = undefined)}
  />

  <div class="date-row">
    <span class="date">
      <Icon name="calendar" size={22} />
      <span>{dateText}</span>
    </span>
    <button type="button" class="edit" onclick={() => (sheetOpen = true)}>
      {t('hcs.checkpoint.edit')}
    </button>
  </div>

  {#if gap !== undefined}
    <p class="recent">{t('hcs.checkpoint.recent', { ago: agoText(gap) })}</p>
  {:else}
    <p class="hint">{t('hcs.checkpoint.negativeHint')}</p>
  {/if}

  {#if exceptionalOpen}
    <MoneyField
      variant="compact"
      label={t('hcs.checkpoint.exceptionalField')}
      currencySymbol={symbol}
      bind:value={() => groupEntry(exceptionalText), (v) => (exceptionalText = cleanEntry(v))}
    />
    <p class="hint">{t('hcs.checkpoint.exceptionalHint')}</p>
    <button
      type="button"
      class="link"
      onclick={() => {
        exceptionalOpen = false;
        exceptionalText = '';
      }}
    >
      {t('hcs.checkpoint.exceptionalRemove')}
    </button>
  {:else}
    <button type="button" class="link" onclick={() => (exceptionalOpen = true)}>
      {t('hcs.checkpoint.exceptionalAdd')}
    </button>
  {/if}

  {#if sameDay}
    <p class="recent" role="status">{t('hcs.checkpoint.sameDay')}</p>
  {/if}

  {#if problem}
    <p class="error" role="alert">
      {problem === 'empty' ? t('hcs.checkpoint.errorEmpty') : t('hcs.checkpoint.errorFuture')}
    </p>
  {/if}
</ScreenFrame>

<DateSheet
  open={sheetOpen}
  title={t('hcs.checkpoint.dateTitle')}
  closeLabel={t('common.close')}
  value={date}
  previousMonthLabel={t('hcs.checkpoint.previousMonth')}
  nextMonthLabel={t('hcs.checkpoint.nextMonth')}
  onselect={(day) => {
    date = day;
    sheetOpen = false;
    problem = undefined;
  }}
  onclose={() => (sheetOpen = false)}
/>

<style>
  .intro {
    margin: 0;
    font-size: 0.9375rem;
    font-weight: 500;
    line-height: 1.4;
    color: var(--text-secondary);
  }
  .date-row {
    display: flex;
    align-items: center;
    justify-content: space-between;
    gap: 0.5rem;
    box-sizing: content-box;
    height: 3.5rem;
    padding: 0 0.5rem 0 1rem;
    background: var(--card);
    border: var(--border);
    border-radius: 18px;
  }
  .date {
    display: flex;
    align-items: center;
    gap: 0.625rem;
    font-size: 1rem;
    font-weight: 600;
  }
  .edit {
    min-height: var(--min-target);
    border: 0;
    background: transparent;
    color: var(--violet-text);
    font-family: inherit;
    font-size: 0.9375rem;
    font-weight: 700;
    padding: 0 0.5rem;
    cursor: pointer;
  }
  .link {
    align-self: flex-start;
    min-height: var(--min-target);
    border: 0;
    background: transparent;
    color: var(--violet-text);
    font-family: inherit;
    font-size: 0.875rem;
    font-weight: 700;
    padding: 0 2px;
    cursor: pointer;
    text-decoration: underline;
  }
  .hint {
    margin: 0;
    padding: 0 2px;
    font-size: 0.8125rem;
    font-weight: 500;
    line-height: 1.4;
    color: var(--text-secondary);
  }
  .recent {
    margin: 0;
    padding: 0.625rem 0.875rem;
    background: var(--card);
    border: 2.5px dashed var(--border-color);
    border-radius: 14px;
    font-size: 0.875rem;
    font-weight: 600;
    line-height: 1.35;
  }
  .error {
    margin: 0;
    padding: 0.5rem 0.75rem;
    background: var(--coral-light);
    color: var(--on-accent);
    border: 2px solid var(--border-color);
    border-radius: 12px;
    font-size: 0.875rem;
    font-weight: 700;
  }
  /* Pinned under the form, edge to edge: 14 px under the button (the frame's footer adds 12 px of padding below). */
  .keys {
    margin: 14px -1.125rem -0.75rem;
  }
</style>
