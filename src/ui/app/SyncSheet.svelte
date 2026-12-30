<script lang="ts">
  import type { BudgetData } from '../../engine';
  import { Button, Sheet } from '../components';
  import { formatAmount } from '../format';
  import { formatDay } from '../format-date';
  import { t } from '../i18n/index.svelte';
  import { wizard } from '../screens/transfer-settings/import/import-store.svelte';
  import { getApp } from './app.svelte';
  import { PATHS } from './paths';
  import { router } from './router.svelte';
  import { getSync, type SignInProblem } from './sync.svelte';

  interface Props {
    open: boolean;
    onclose: () => void;
  }
  let { open, onclose }: Props = $props();

  const app = getApp();
  const sync = getSync();

  const signsIn = $derived(sync.status === 'off' || sync.status === 'signed-out');
  let prepared = $state(false);
  let problem = $state<SignInProblem | undefined>(undefined);
  let busy = $state(false);
  /** The action waiting for a second tap. */
  let confirming = $state<'signOut' | 'delete' | undefined>(undefined);
  let failed = $state(false);

  $effect(() => {
    if (!open) return;
    problem = undefined;
    confirming = undefined;
    failed = false;
  });
  $effect(() => {
    if (open && signsIn && !prepared) void prepare();
  });

  async function prepare(): Promise<void> {
    try {
      await sync.prepare();
    } catch {
      problem = 'offline';
    }
    // Even after a failure: the tap tries again.
    prepared = true;
  }

  async function during(action: () => Promise<void>): Promise<void> {
    if (busy) return;
    busy = true;
    try {
      await action();
    } finally {
      busy = false;
    }
  }
  const signIn = () =>
    during(async () => {
      problem = undefined;
      problem = await sync.signIn();
    });
  function ask(action: 'signOut' | 'delete'): void {
    failed = false;
    confirming = action;
  }
  const confirmed = (action: 'signOut' | 'delete') =>
    during(async () => {
      failed = false;
      try {
        if (action === 'delete') {
          if (await sync.deleteAccount()) confirming = undefined;
        } else if (await sync.signOut()) {
          wizard.reset();
          onclose();
          router.replace(PATHS.signIn);
        } else failed = true;
      } catch {
        failed = true;
      }
    });

  const moment = (iso: string): string =>
    new Intl.DateTimeFormat('fr-FR', {
      day: 'numeric',
      month: 'short',
      hour: '2-digit',
      minute: '2-digit',
    }).format(new Date(iso));

  /** What tells two budgets apart at a glance: the last balance typed in. */
  function balanceText(data: BudgetData | undefined): string {
    const last = data?.checkpoints.reduce<BudgetData['checkpoints'][number] | undefined>(
      (a, b) => (a && a.date > b.date ? a : b),
      undefined,
    );
    return data && last
      ? t('sync.conflict.balance', {
          amount: formatAmount(last.amount, data.budget.currency),
          date: formatDay(last.date),
        })
      : t('sync.conflict.noBalance');
  }
</script>

<Sheet {open} title={t('sync.title')} closeLabel={t('common.close')} {onclose}>
  {#if sync.switching}
    <p>{t('sync.switch.explain', { from: sync.email, to: sync.switching.email })}</p>
    <Button disabled={busy} onclick={() => during(() => sync.confirmSwitch())}>
      {t('sync.switch.confirm')}
    </Button>
    <Button variant="link" disabled={busy} onclick={() => during(() => sync.cancelSwitch())}>
      {t('common.cancel')}
    </Button>
  {:else if signsIn}
    {#if sync.status === 'signed-out'}
      <p>{t('sync.explain.signed-out')}</p>
    {:else}
      {#if sync.gone}<p role="status"><strong>{t('sync.off.gone')}</strong></p>{/if}
      <p>{t('sync.off.explain')}</p>
      <p class="quiet">{t('sync.off.local')}</p>
    {/if}
    {#if problem}<p role="alert"><strong>{t(`sync.problem.${problem}`)}</strong></p>{/if}
    <Button disabled={!prepared || busy} onclick={signIn}>
      {t(prepared && !busy ? 'sync.signIn' : 'sync.signIn.wait')}
    </Button>
  {:else if sync.status === 'conflict' && sync.conflict}
    <p>{t('sync.conflict.explain')}</p>
    <div class="copy">
      <strong>{t('sync.conflict.device')}</strong>
      <span>{balanceText(app.data)}</span>
    </div>
    <div class="copy">
      <strong>{t('sync.conflict.cloud')}</strong>
      <span>{balanceText(sync.conflict.data)}</span>
      <span class="quiet">
        {t('sync.conflict.savedAt', { date: moment(sync.conflict.savedAt) })}
      </span>
    </div>
    <Button
      variant="secondary"
      disabled={busy}
      onclick={() => during(() => sync.resolve('device'))}
    >
      {t('sync.conflict.keepDevice')}
    </Button>
    <Button variant="secondary" disabled={busy} onclick={() => during(() => sync.resolve('cloud'))}>
      {t('sync.conflict.keepCloud')}
    </Button>
  {:else if confirming}
    <p>{t(`sync.${confirming}.body`)}</p>
    {#if failed}<p role="alert"><strong>{t(`sync.${confirming}.failed`)}</strong></p>{/if}
    <Button cue="delete" disabled={busy} onclick={() => confirming && confirmed(confirming)}>
      {t(`sync.${confirming}`)}
    </Button>
    <Button variant="link" disabled={busy} onclick={() => (confirming = undefined)}>
      {t('common.cancel')}
    </Button>
  {:else}
    <p role="status">
      <strong>{t(`sync.status.${sync.status}`)}</strong>
      {#if sync.status !== 'ready'}<br />{t(`sync.explain.${sync.status}`)}{/if}
    </p>
    <p class="quiet">
      {t('sync.account', { email: sync.email })}
      {#if sync.lastSavedAt}
        <br />{t('sync.lastSaved', { date: moment(sync.lastSavedAt) })}
      {:else if !app.hasBudget && sync.status === 'ready'}
        <br />{t('sync.empty')}
      {/if}
    </p>
    <Button disabled={busy || sync.status === 'syncing'} onclick={() => during(() => sync.run())}>
      {t('sync.now')}
    </Button>
    <Button variant="secondary" disabled={busy} onclick={() => ask('signOut')}>
      {t('sync.signOut')}
    </Button>
    <Button variant="link" disabled={busy} onclick={() => ask('delete')}>
      {t('sync.delete')}
    </Button>
  {/if}
</Sheet>

<style>
  p {
    margin: 0;
    font-size: 0.9375rem;
    font-weight: 500;
    line-height: 1.45;
    overflow-wrap: anywhere;
  }
  .quiet {
    font-size: 0.875rem;
    color: var(--text-secondary);
  }
  .copy {
    background: var(--card);
    border: var(--edge);
    border-radius: 1rem;
    padding: 0.75rem 0.875rem;
    display: flex;
    flex-direction: column;
    gap: 0.25rem;
    font-size: 0.9375rem;
  }
</style>
