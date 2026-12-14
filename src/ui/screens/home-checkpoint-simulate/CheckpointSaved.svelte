<script lang="ts">
  import { onMount, untrack } from 'svelte';
  import ScreenFrame from '../../app/ScreenFrame.svelte';
  import { getApp } from '../../app/app.svelte';
  import { router } from '../../app/router.svelte';
  import { Button, Card, Icon, Sheet } from '../../components';
  import ProgressBar from '../../components/ProgressBar.svelte';
  import Amount from '../../components/Amount.svelte';
  import { amountForScreenReader, formatAmount } from '../../format';
  import { formatDay, formatDayWithYear } from '../../format-date';
  import { t } from '../../i18n/index.svelte';
  import { burst, cue, pop } from '../../feedback';
  import ActionIcon from './ActionIcon.svelte';
  import { deleteCheckpoint } from './checkpoint-actions';
  import { historyRows, savedModel } from './checkpoint-model';
  import { spokenDay } from './text';

  const app = getApp();
  const data = $derived(app.data);
  const currency = $derived(data?.budget.currency ?? { code: 'EUR', exponent: 2 });
  const negativeWord = $derived(t('common.negativeWord'));
  // The balance just saved comes from the query (`id`); without it, the latest one.
  const savedId = untrack(() => router.query.id);
  const model = $derived(data ? savedModel(data, savedId) : undefined);
  const rows = $derived(data ? historyRows(data) : []);
  const onlyOne = $derived(rows.length <= 1);

  // The balance just saved was deleted (here or elsewhere): there is nothing left to describe, go back home.
  $effect(() => {
    if (data && !model) router.replace('/home');
  });

  let checkEl: HTMLElement | undefined = $state();
  // A balance entered: a coin drops, the check pops and a few pieces of confetti fly.
  onMount(() => {
    cue('coin');
    if (!checkEl) return;
    pop(checkEl, 0.3);
    setTimeout(() => checkEl && burst({ from: checkEl, count: 20, power: 120 }), 120);
  });

  let toDelete = $state<string | undefined>(undefined);
  const deleting = $derived(rows.find((r) => r.id === toDelete));

  async function confirmDelete() {
    const id = toDelete;
    toDelete = undefined;
    if (id) await deleteCheckpoint(app, id);
  }
</script>

<ScreenFrame screen="CheckpointSaved" state={model?.feedback.kind ?? 'empty'} gap={1} top={2.5}>
  {#snippet footer()}
    <div class="actions">
      <Button size="lg" onclick={() => router.go('/home')}>{t('hcs.saved.forecast')}</Button>
    </div>
  {/snippet}
  <div class="head">
    <span class="check" bind:this={checkEl} aria-hidden="true">
      <Icon name="check" size={30} stroke={3} />
    </span>
    <h1>{t('hcs.saved.title')}</h1>
    {#if model}
      <p class="summary">
        {t('hcs.saved.summary', {
          amount: formatAmount(model.saved.amount, currency, 'fr-FR', { decimals: false }),
          date: formatDay(model.saved.date),
        })}
      </p>
    {/if}
  </div>

  {#if model}
    <Card tone="yellow" radius={26} shadow={5} padding="1rem 1.25rem" element="section">
      <div class="learned">
        <h2>{t('hcs.saved.learned')}</h2>
        {#if model.feedback.kind === 'envelope'}
          {@const s = model.feedback.status}
          {@const over = s.remaining < 0}
          <span class="sr">
            {t('hcs.saved.envelopeSpoken', {
              spent: amountForScreenReader(s.spent, currency, negativeWord),
              budget: amountForScreenReader(s.budget, currency, negativeWord),
              state: over ? t('hcs.saved.envelopeOver') : t('hcs.saved.envelopeLeft'),
              left: amountForScreenReader(Math.abs(s.remaining), currency, negativeWord),
            })}
          </span>
          <div aria-hidden="true" class="envelope" class:over>
            <p class="strong">
              {t('hcs.saved.envelopeSpent', {
                spent: formatAmount(s.spent, currency, 'fr-FR', { decimals: false }),
                budget: formatAmount(s.budget, currency, 'fr-FR', { decimals: false }),
              })}
            </p>
            <ProgressBar label={t('hcs.saved.envelopeBar')} value={s.spent} max={s.budget} />
            <div class="rate">
              <span class="unit">
                {over ? t('hcs.saved.envelopeOver') : t('hcs.saved.envelopeLeft')}
              </span>
              <span class="big">
                <Amount units={Math.abs(s.remaining)} {currency} {negativeWord} />
              </span>
            </div>
            {#if !over && s.daysLeft > 0}
              <p>
                {s.daysLeft === 1
                  ? t('hcs.saved.envelopeDay')
                  : t('hcs.saved.envelopeDays', { count: s.daysLeft })}
                · {t('hcs.saved.envelopePerDay', {
                  amount: formatAmount(
                    Math.round(s.perDay / 10 ** currency.exponent) * 10 ** currency.exponent,
                    currency,
                    'fr-FR',
                    {
                      decimals: false,
                    },
                  ),
                })}
              </p>
            {/if}
            <p>{t('hcs.saved.envelopeNote')}</p>
          </div>
        {:else if model.feedback.kind === 'rate'}
          <span class="sr">
            {t('hcs.saved.spoken', {
              amount: amountForScreenReader(model.feedback.perDay, currency, negativeWord),
            })}
          </span>
          <div class="rate" aria-hidden="true">
            <span class="big">
              <Amount units={model.feedback.perDay} {currency} {negativeWord} />
            </span>
            <span class="unit">{t('hcs.perDay')}</span>
          </div>
          <p aria-hidden="true">{t('hcs.saved.explain')}</p>
        {:else if model.feedback.kind === 'recent'}
          <p class="strong">{t('hcs.saved.recentTitle')}</p>
          <p>{t('hcs.saved.recentBody')}</p>
        {:else if model.feedback.kind === 'disabled'}
          <p>{t('hcs.saved.disabled')}</p>
        {:else}
          <p>{t('hcs.saved.notEstimated')}</p>
        {/if}
        {#if model.exceptional !== undefined}
          <p>
            {t('hcs.saved.exceptional', {
              amount: formatAmount(model.exceptional, currency, 'fr-FR', { decimals: false }),
            })}
          </p>
        {/if}
      </div>
    </Card>
  {/if}

  <section class="history">
    <h2>{t('hcs.saved.history')}</h2>
    <Card radius={20} shadow={4} padding="0" element="div">
      <ul>
        {#each rows as r (r.id)}
          <li>
            <div class="main">
              <span class="amount"><Amount units={r.amount} {currency} {negativeWord} /></span>
              <span class="date">{formatDayWithYear(r.date)}</span>
            </div>
            <button
              type="button"
              class="icon edit"
              aria-label={t('hcs.saved.editLabel', { date: spokenDay(r.date) })}
              onclick={() => router.go(`/checkpoint?edit=${encodeURIComponent(r.id)}`)}
            >
              <ActionIcon name="edit" />
            </button>
            {#if !onlyOne}
              <button
                type="button"
                class="icon"
                aria-label={t('hcs.saved.deleteLabel', { date: spokenDay(r.date) })}
                onclick={() => (toDelete = r.id)}
              >
                <ActionIcon name="delete" />
              </button>
            {/if}
          </li>
        {/each}
      </ul>
    </Card>
    {#if onlyOne}<p class="note">{t('hcs.saved.keepOne')}</p>{/if}
  </section>
</ScreenFrame>

<Sheet
  open={deleting !== undefined}
  title={t('hcs.saved.deleteTitle')}
  closeLabel={t('common.close')}
  onclose={() => (toDelete = undefined)}
>
  {#if deleting}
    <p class="sheet-text">
      <strong><Amount units={deleting.amount} {currency} {negativeWord} /></strong>
      · {formatDay(deleting.date)}
    </p>
  {/if}
  <p class="sheet-text">{t('hcs.saved.deleteBody')}</p>
  <Button size="md" cue="delete" onclick={confirmDelete}>{t('hcs.saved.deleteConfirm')}</Button>
  <Button variant="secondary" size="md" onclick={() => (toDelete = undefined)}>
    {t('common.cancel')}
  </Button>
</Sheet>

<style>
  .head {
    display: flex;
    flex-direction: column;
    gap: 0.5rem;
  }
  .check {
    box-sizing: content-box;
    width: 3.5rem;
    height: 3.5rem;
    box-shadow: var(--shadow-3);
    border-radius: 50%;
    background: var(--mint);
    color: var(--on-accent);
    border: var(--border);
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
  .summary {
    margin: 0;
    font-size: 1rem;
    font-weight: 500;
    color: var(--text-secondary);
  }
  .learned {
    display: flex;
    flex-direction: column;
    gap: 4px;
  }
  .learned h2 {
    margin: 0;
    font-size: 0.875rem;
    font-weight: 600;
  }
  .learned p {
    margin: 0;
    font-size: 0.875rem;
    font-weight: 500;
    line-height: 1.4;
  }
  .learned p.strong {
    font-size: 1.0625rem;
    font-weight: 700;
  }
  .rate {
    display: flex;
    align-items: baseline;
    gap: 0.5rem;
  }
  .big {
    font-size: 3.25rem;
    font-weight: 700;
    letter-spacing: -0.03em;
    line-height: 1.05;
  }
  .unit {
    font-size: 1.0625rem;
    font-weight: 600;
  }
  .envelope {
    display: flex;
    flex-direction: column;
    gap: 6px;
  }
  .envelope.over :global(.fill) {
    background: var(--coral);
  }
  .envelope .big {
    font-size: 2.5rem;
  }
  .history {
    display: flex;
    flex-direction: column;
    gap: 0.5rem;
  }
  .history h2 {
    margin: 0;
    padding: 0 2px;
    font-size: 0.9375rem;
    font-weight: 700;
  }
  ul {
    list-style: none;
    margin: 0;
    padding: 0;
  }
  li {
    box-sizing: content-box;
    display: flex;
    align-items: center;
    min-height: 3.75rem;
    padding: 0 0.375rem 0 1rem;
    border-top: 2px solid var(--separator);
  }
  li:first-child {
    border-top: 0;
  }
  .main {
    flex: 1;
    min-width: 0;
    display: flex;
    flex-direction: column;
  }
  .amount {
    font-size: 1.0625rem;
    font-weight: 700;
  }
  .date {
    font-size: 0.8125rem;
    font-weight: 500;
    color: var(--text-secondary);
  }
  .icon {
    width: var(--min-target);
    height: var(--min-target);
    border: 0;
    background: transparent;
    color: var(--ink);
    /* The mockup's inline icons sit 2 px above the middle of their button (they rest on the text baseline). */
    padding: 0 0 4px;
    display: flex;
    align-items: center;
    justify-content: center;
    cursor: pointer;
  }
  .icon.edit {
    color: var(--violet-text);
  }
  .note {
    margin: 0;
    font-size: 0.8125rem;
    font-weight: 500;
    color: var(--text-secondary);
    padding: 0 2px;
  }
  /* Pinned at the bottom: 30 px under the button, the frame's footer already adds 12. */
  .actions {
    margin-bottom: 1.125rem;
  }
  .sheet-text {
    margin: 0;
    font-size: 0.9375rem;
    font-weight: 500;
  }
  .sr {
    position: absolute;
    width: 1px;
    height: 1px;
    overflow: hidden;
    clip-path: inset(50%);
    white-space: nowrap;
  }
</style>
