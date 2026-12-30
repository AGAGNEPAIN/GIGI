<script lang="ts">
  import { getApp } from '../../app/app.svelte';
  import { Button, Sheet, Toggle } from '../../components';
  import { formatAmount } from '../../format';
  import { deleteCheckpoint, saveCheckpoint } from '../home-checkpoint-simulate/checkpoint-actions';
  import { amountToEntry } from '../home-checkpoint-simulate/checkpoint-model';
  import AmountBox from './AmountBox.svelte';
  import { currencySymbol, dayAndMonthLong } from './names';
  import { openingAmount } from './opening-model';
  import { mt } from './t';
  import type { OpeningCell } from './table-model';

  /** Types the balance a month starts with: a balance dated the last day of the month before. */
  interface Props {
    /** The cell being edited; the sheet is closed without one. */
    cell: OpeningCell | undefined;
    onclose: () => void;
  }
  let { cell, onclose }: Props = $props();
  const app = getApp();
  const locale = 'fr-FR';
  const currency = $derived(app.data?.budget.currency);

  let text = $state('');
  // Phone keypads for amounts have no minus key: the sign is a switch.
  let overdrawn = $state(false);
  let error = $state<'opening.error' | 'error.save'>();
  let busy = $state(false);
  $effect(() => {
    if (!cell) return;
    // The balance of the bank, which may differ from the one the month is said to start with.
    const value = cell.checkpoint?.amount ?? (cell.value ?? 0) + cell.ahead;
    text = amountToEntry(Math.abs(value));
    overdrawn = value < 0;
    error = undefined;
  });

  const removable = $derived(
    cell?.checkpoint !== undefined && (app.data?.checkpoints.length ?? 0) > 1,
  );

  async function run(action: () => Promise<unknown>) {
    if (busy) return;
    busy = true;
    try {
      await action();
      onclose();
    } catch {
      error = 'error.save';
    } finally {
      busy = false;
    }
  }

  function save() {
    if (!cell) return;
    const amount = openingAmount(text, overdrawn);
    if (amount === undefined) {
      error = 'opening.error';
      return;
    }
    const { date, checkpoint } = cell;
    void run(() =>
      saveCheckpoint(app, {
        date,
        amount,
        ...(checkpoint ? { id: checkpoint.id } : {}),
      }),
    );
  }

  function remove() {
    const id = cell?.checkpoint?.id;
    if (id !== undefined) void run(() => deleteCheckpoint(app, id));
  }
</script>

<Sheet
  open={cell !== undefined}
  title={mt('opening.title')}
  closeLabel={mt('form.closeSheet')}
  {onclose}
>
  {#if cell}
    <form
      class="stack"
      novalidate
      onsubmit={(e) => {
        e.preventDefault();
        save();
      }}
    >
      <AmountBox
        label={mt('opening.amount', { date: dayAndMonthLong(cell.date, locale) })}
        currencySymbol={currencySymbol(app.data?.budget.currency.code ?? 'EUR', locale)}
        bind:value={text}
      />
      <Toggle label={mt('opening.overdrawn')} bind:checked={overdrawn} />
      <p>{mt('opening.hint')}</p>
      {#if cell.ahead !== 0 && currency}
        <p>{mt('opening.ahead', { amount: formatAmount(cell.value ?? 0, currency, locale) })}</p>
      {/if}
      {#if error}<div class="error" role="alert">{mt(error)}</div>{/if}
      <Button type="submit" disabled={busy}>{mt('opening.save')}</Button>
      {#if removable}
        <Button variant="link" size="sm" cue="delete" disabled={busy} onclick={remove}>
          {mt('opening.remove')}
        </Button>
      {/if}
    </form>
  {/if}
</Sheet>

<style>
  .stack {
    display: flex;
    flex-direction: column;
    gap: 0.75rem;
  }
  p {
    margin: 0;
    font-size: 0.8125rem;
    font-weight: 500;
    color: var(--text-secondary);
  }
  .error {
    font-size: 0.8125rem;
    font-weight: 600;
  }
</style>
