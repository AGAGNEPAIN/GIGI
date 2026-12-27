<script lang="ts">
  import { awaitedOperations } from '../../../engine';
  import ScreenFrame from '../../app/ScreenFrame.svelte';
  import { getApp } from '../../app/app.svelte';
  import { router } from '../../app/router.svelte';
  import { Button, Card, MoneyField, Toggle } from '../../components';
  import Amount from '../../components/Amount.svelte';
  import { formatAmount } from '../../format';
  import { formatDay } from '../../format-date';
  import { t } from '../../i18n/index.svelte';
  import { saveCheckpoint } from './checkpoint-actions';
  import {
    amountToEntry,
    assessEntry,
    cleanEntry,
    exceptionalAmount,
    groupEntry,
    parseQuerySigned,
    pendingFromQuery,
    suggestExceptional,
  } from './checkpoint-model';
  import FlowHeader from './FlowHeader.svelte';
  import { parseQueryDay } from './simulate-model';
  import { withQuery } from './query';

  const app = getApp();
  const query = router.query;
  const amount = parseQuerySigned(query.amount);
  const date = parseQueryDay(query.date);
  const data = app.data;
  // Only an existing balance can be edited; anything else in the query is ignored.
  const editId = data?.checkpoints.some((c) => c.id === query.edit) ? query.edit : undefined;
  // A balance cannot be dated in the future (the form checks it, but the query can be written by hand).
  const validDate = date !== undefined && date <= app.today ? date : undefined;
  const declared = parseQuerySigned(query.exceptional);
  const pending =
    data && validDate !== undefined
      ? pendingFromQuery(awaitedOperations(data, validDate, editId), query.pending)
      : undefined;
  const assessment =
    data && amount !== undefined && validDate !== undefined
      ? assessEntry(
          data,
          validDate,
          amount,
          editId,
          declared && declared > 0 ? declared : 0,
          pending,
        )
      : undefined;
  // "There was an exceptional expense": the amount starts at what exceeds the usual rhythm, and can be changed.
  const suggested =
    data && amount !== undefined && validDate !== undefined
      ? suggestExceptional(data, validDate, amount, editId, pending)
      : 0;
  let hasExceptional = $state(declared !== undefined && declared > 0);
  let exceptionalText = $state(
    declared !== undefined && declared > 0
      ? amountToEntry(declared)
      : suggested > 0
        ? amountToEntry(suggested)
        : '',
  );
  const exceptional = $derived(hasExceptional ? exceptionalAmount(exceptionalText) : undefined);
  const currency = data?.budget.currency ?? { code: 'EUR', exponent: 2 };
  const negativeWord = t('common.negativeWord');
  let saving = $state(false);

  // Opened without a balance to confirm (or with nothing to compare it with): back to the form.
  $effect(() => {
    if (!assessment || assessment.expected === undefined) router.replace('/checkpoint');
  });

  function back() {
    router.go(
      withQuery('/checkpoint', { amount, date, edit: editId, exceptional, pending: query.pending }),
    );
  }

  async function confirm() {
    if (saving || amount === undefined || validDate === undefined) return;
    saving = true;
    try {
      const id = await saveCheckpoint(app, {
        id: editId,
        date: validDate,
        amount,
        exceptional,
        pending,
      });
      router.go(`/checkpoint/saved?id=${encodeURIComponent(id)}`);
    } finally {
      saving = false;
    }
  }

  const gap = $derived(
    assessment?.expected !== undefined && amount !== undefined ? amount - assessment.expected : 0,
  );
</script>

<ScreenFrame screen="ConfirmBalance" state="unusual" gap={1.125}>
  {#snippet footer()}
    {#if assessment && assessment.expected !== undefined && amount !== undefined && validDate}
      <div class="actions">
        <Button size="lg" onclick={confirm}>{t('hcs.confirm.yes')}</Button>
        <Button variant="secondary" size="md" onclick={back}>{t('hcs.confirm.no')}</Button>
      </div>
    {/if}
  {/snippet}
  <FlowHeader
    backLabel={t('common.back')}
    onback={back}
    title={t('hcs.checkpoint.title')}
    spacer={4}
  />

  {#if assessment && assessment.expected !== undefined && amount !== undefined && validDate}
    <div class="intro">
      <span class="mark" aria-hidden="true">
        <svg
          width="30"
          height="30"
          viewBox="0 0 24 24"
          fill="none"
          stroke="currentColor"
          stroke-width="3"
          stroke-linecap="round"
          aria-hidden="true"
        >
          <path d="M12 5v9M12 19h.01" />
        </svg>
      </span>
      <h1>{t('hcs.confirm.title')}</h1>
      <p>{t('hcs.confirm.body')}</p>
    </div>

    <div class="cards">
      <Card radius={22} shadow={4} padding="0.875rem 1rem" element="section">
        <div class="figure">
          <span class="label semi">{t('hcs.confirm.expected')}</span>
          <span class="value">
            <Amount units={assessment.expected} {currency} {negativeWord} />
          </span>
          <span class="label">{t('hcs.onDay', { date: formatDay(validDate) })}</span>
        </div>
      </Card>
      <Card tone="yellow" radius={22} shadow={4} padding="0.875rem 1rem" element="section">
        <div class="figure">
          <span class="label strong">{t('hcs.confirm.entered')}</span>
          <span class="value"><Amount units={amount} {currency} {negativeWord} /></span>
          <span class="label bold">
            {t('hcs.confirm.gap', {
              amount: formatAmount(gap, currency, 'fr-FR', { signed: true }),
            })}
          </span>
        </div>
      </Card>
    </div>

    <p class="note">{t('hcs.confirm.note')}</p>

    <Toggle label={t('hcs.confirm.exceptional')} bind:checked={hasExceptional} />
    {#if hasExceptional}
      <MoneyField
        variant="compact"
        label={t('hcs.confirm.exceptionalField')}
        currencySymbol={currency.code === 'EUR' ? '€' : currency.code}
        bind:value={() => groupEntry(exceptionalText), (v) => (exceptionalText = cleanEntry(v))}
      />
    {/if}
  {/if}
</ScreenFrame>

<style>
  .intro {
    display: flex;
    flex-direction: column;
    gap: 0.625rem;
  }
  .mark {
    box-sizing: content-box;
    width: 3.5rem;
    height: 3.5rem;
    border-radius: 50%;
    background: var(--yellow);
    color: var(--on-accent);
    border: var(--border);
    box-shadow: var(--shadow-3);
    display: flex;
    align-items: center;
    justify-content: center;
  }
  h1 {
    margin: 0.375rem 0 0;
    font-size: 2.125rem;
    font-weight: 700;
    line-height: 1.08;
    letter-spacing: -0.03em;
  }
  .intro p {
    margin: 0;
    font-size: 1rem;
    font-weight: 500;
    line-height: 1.45;
    color: var(--text-secondary);
  }
  .cards {
    display: grid;
    grid-template-columns: repeat(2, minmax(0, 1fr));
    gap: 0.875rem;
  }
  .figure {
    display: flex;
    flex-direction: column;
    gap: 4px;
  }
  .label {
    font-size: 0.8125rem;
    font-weight: 500;
    color: var(--text-secondary);
  }
  .label.semi {
    font-weight: 600;
  }
  .label.strong,
  .label.bold {
    color: inherit;
    font-weight: 600;
  }
  .label.bold {
    font-weight: 700;
  }
  .value {
    font-size: 1.75rem;
    font-weight: 700;
    letter-spacing: -0.02em;
  }
  .note {
    margin: 0;
    background: var(--card);
    border: 2px dashed var(--border-color);
    border-radius: 16px;
    padding: 0.75rem 0.875rem;
    font-size: 0.875rem;
    font-weight: 500;
    line-height: 1.45;
  }
  /* Pinned at the bottom: 30 px under the buttons, the frame's footer already adds 12. */
  .actions {
    display: flex;
    flex-direction: column;
    gap: 0.75rem;
    margin-bottom: 1.125rem;
  }
  .actions :global(.md) {
    min-height: 3.25rem;
  }
</style>
