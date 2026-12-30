<script lang="ts">
  import { alignMonthStart, startingPay, varyingPay } from '../../../../engine';
  import { formatAmount } from '../../../format';
  import { getApp } from '../../../app/app.svelte';
  import { PATHS } from '../../../app/paths';
  import { router } from '../../../app/router.svelte';
  import InstallCard from '../../../app/InstallCard.svelte';
  import SyncSheet from '../../../app/SyncSheet.svelte';
  import { getSync } from '../../../app/sync.svelte';
  import { t } from '../../../i18n/index.svelte';
  import StorageNote from '../../../app/StorageNote.svelte';
  import LockSettingsRows from '../../lock/LockSettingsRows.svelte';
  import ScreenFrame from '../ui/Frame.svelte';
  import { feedbackPrefs } from '../../../feedback';
  import {
    Button,
    Card,
    DayGrid,
    Icon,
    SectionTitle,
    Segmented,
    Sheet,
    Toggle,
  } from '../../../components';
  import { LOCALE, m, mp } from '../msg';
  import AmountSheet from '../ui/AmountSheet.svelte';
  import Note from '../ui/Note.svelte';
  import ValueRow from '../ui/ValueRow.svelte';
  import { categoryList } from '../../items-table-closing/category-model';
  import { wizard } from '../import/import-store.svelte';
  import {
    backupMessage,
    backupStatus,
    currencyAndLanguage,
    currencyName,
    languageName,
  } from './settings-model';

  const app = getApp();
  const sync = getSync();
  const data = $derived(app.data);
  const categories = $derived(categoryList(data?.items ?? []).filter((c) => c.key !== '').length);
  $effect(() => {
    if (app.status === 'ready' && !app.data) router.replace(PATHS.signIn);
  });

  type SheetName =
    'language' | 'minBalance' | 'overdraft' | 'monthStart' | 'reminder' | 'delete' | 'sync';
  let sheet = $state<SheetName | undefined>(undefined);
  const close = () => {
    sheet = undefined;
  };

  const status = $derived(backupStatus(app.settings.lastBackupDay, app.today));
  const backupText = $derived.by(() => {
    const msg = backupMessage(status);
    return m(msg.key, { count: msg.count, days: msg.count });
  });
  const withPay = $derived(data !== undefined && startingPay(data) !== undefined);
  const money = (units: number) => (data ? formatAmount(units, data.budget.currency, LOCALE) : '');

  /** Message key of the last failed action, shown on the page and in the sheet that started it. */
  let error = $state<string | undefined>(undefined);

  async function setBudget(
    change: Partial<NonNullable<typeof data>['budget']>,
    closes = true,
  ): Promise<void> {
    error = undefined;
    try {
      await app.update((d) => alignMonthStart({ ...d, budget: { ...d.budget, ...change } }));
    } catch {
      error = 'settings.failed';
    }
    if (closes) close();
  }

  // Reminder: switching on asks for the day; it shows as a banner on the home screen (no permission needed).
  const reminderOn = $derived(app.settings.reminderDay !== undefined);
  let reminderDay = $state(1);
  let reminderBusy = $state(false);
  async function askReminder(on: boolean): Promise<void> {
    error = undefined;
    if (!on) {
      try {
        await app.updateSettings({ reminderDay: undefined });
      } catch {
        error = 'settings.reminder.failed';
      }
      return;
    }
    reminderDay = data?.budget.periodStartDay ?? 1;
    sheet = 'reminder';
  }
  async function enableReminder(): Promise<void> {
    if (reminderBusy) return;
    reminderBusy = true;
    error = undefined;
    try {
      await app.updateSettings({ reminderDay });
      close();
    } catch {
      error = 'settings.reminder.failed';
    } finally {
      reminderBusy = false;
    }
  }

  // The real lock: switching on asks for a code, switching off asks for it again (screens of the lock group).
  function toggleLock(on: boolean): void {
    error = undefined;
    router.go(on ? '/settings/lock/setup' : '/settings/lock/disable');
  }

  let erasing = $state(false);
  /** The data goes first: if that fails nothing else is touched. Switching the lock off is best effort afterwards. */
  async function eraseEverything(): Promise<void> {
    if (erasing) return;
    erasing = true;
    error = undefined;
    try {
      await app.deleteEverything();
    } catch {
      error = 'settings.delete.failed';
      erasing = false;
      return;
    }
    wizard.reset();
    try {
      await app.device.lock.disable();
    } catch {
      // the lock only protects data that no longer exists
    }
    erasing = false;
    close();
    router.replace(PATHS.signIn);
  }
</script>

<ScreenFrame screen="Settings" tab="settings" top={1} gap={0.625}>
  <h1>{m('settings.title')}</h1>
  {#if error && sheet === undefined}<Note role="alert">{m(error)}</Note>{/if}

  {#if data}
    <section>
      <SectionTitle>{m('settings.budget')}</SectionTitle>
      <Card radius={20} padding="0">
        <div class="tiles">
          <button type="button" onclick={() => router.go('/settings/incomes')}>
            <span class="tile-title">{m('settings.incomes')}</span>
            <span class="tile-sub">{mp('settings.incomes.count', data.incomes.length)}</span>
          </button>
          <button type="button" onclick={() => router.go('/settings/categories')}>
            <span class="tile-title">{m('settings.categories')}</span>
            <span class="tile-sub">
              {categories === 0
                ? m('settings.categories.none')
                : mp('settings.categories.count', categories)}
            </span>
          </button>
        </div>
      </Card>
    </section>

    <section>
      <SectionTitle>{m('settings.preferences')}</SectionTitle>
      <Card radius={20} padding="0">
        <ValueRow
          compact
          first
          label={m('settings.language')}
          value={currencyAndLanguage(data.budget.currency.code, app.settings.language)}
          onclick={() => (sheet = 'language')}
        />
        <ValueRow
          compact
          label={m('settings.minBalance')}
          value={money(data.budget.minBalance)}
          onclick={() => (sheet = 'minBalance')}
        />
        <ValueRow
          compact
          label={m('settings.overdraft')}
          value={money(data.budget.overdraft)}
          onclick={() => (sheet = 'overdraft')}
        />
        <ValueRow
          compact
          label={m('settings.monthStart')}
          value={withPay
            ? m('settings.monthStart.pay.value')
            : m('settings.monthStart.value', { day: data.budget.periodStartDay })}
          onclick={() => (sheet = 'monthStart')}
        />
        <!-- Controlled switches: they show the stored value, so a cancelled sheet or a failure leaves them as they were. -->
        <div class="toggle">
          <Toggle
            controlled
            label={m('settings.reminder')}
            checked={reminderOn}
            onchange={askReminder}
          />
        </div>
        <div class="toggle">
          <Toggle
            controlled
            label={m('settings.lock')}
            checked={app.settings.lockEnabled}
            onchange={toggleLock}
          />
        </div>
        <LockSettingsRows />
        <div class="toggle">
          <Toggle
            controlled
            label={m('settings.feedback')}
            checked={feedbackPrefs.enabled}
            onchange={(next) => feedbackPrefs.set(next)}
          />
        </div>
      </Card>
    </section>

    <InstallCard />

    <section>
      <SectionTitle>{t('sync.title')}</SectionTitle>
      <Card radius={20} padding="0">
        <ValueRow
          compact
          first
          label={t('sync.row')}
          value={t(`sync.status.${sync.status}`)}
          onclick={() => (sheet = 'sync')}
        />
      </Card>
    </section>

    <section>
      <SectionTitle>{m('settings.backup')}</SectionTitle>
      <div class="backup" class:stale={status.stale}>
        {#if status.stale}<Icon name="warning" size={20} stroke={2.6} />{/if}
        <span data-testid="backup-status" data-stale={status.stale}>{backupText}</span>
      </div>
      <div class="pair">
        <Button variant="primary" size="md" onclick={() => app.exportBackup()}>
          {m('settings.backup.export')}
        </Button>
        <Button variant="secondary" size="md" onclick={() => router.go('/restore')}>
          {m('settings.backup.restore')}
        </Button>
      </div>
      <StorageNote />
    </section>

    <section class="last">
      <Card radius={20} padding="0">
        <ValueRow compact first label={m('settings.redo')} onclick={() => router.go('/start')} />
        <ValueRow compact label={t('account.privacy')} onclick={() => router.go(PATHS.privacy)} />
        <button
          type="button"
          class="danger"
          onclick={() => {
            error = undefined;
            sheet = 'delete';
          }}
        >
          <svg
            width="18"
            height="18"
            viewBox="0 0 24 24"
            fill="none"
            stroke="currentColor"
            stroke-width="2.2"
            stroke-linecap="round"
            stroke-linejoin="round"
            aria-hidden="true"
          >
            <path d="M4 7h16M10 11v6M14 11v6M6 7l1 13h10l1-13M9 7V4h6v3" />
          </svg>
          {m('settings.delete')}
        </button>
      </Card>
    </section>

    <SyncSheet open={sheet === 'sync'} onclose={close} />
    <AmountSheet
      open={sheet === 'minBalance'}
      title={m('settings.minBalance')}
      hint={m('settings.minBalance.hint')}
      value={data.budget.minBalance}
      currency={data.budget.currency}
      allowNegative
      onsave={(units) => setBudget({ minBalance: units })}
      onclose={close}
    />
    <AmountSheet
      open={sheet === 'overdraft'}
      title={m('settings.overdraft')}
      hint={m('settings.overdraft.hint')}
      value={data.budget.overdraft}
      currency={data.budget.currency}
      onsave={(units) => setBudget({ overdraft: units })}
      onclose={close}
    />
    <Sheet
      open={sheet === 'monthStart'}
      title={m('settings.monthStart')}
      closeLabel={m('common.close')}
      onclose={close}
    >
      {#if varyingPay(data)}
        <Segmented
          label={m('settings.monthStart.mode')}
          options={[
            { value: 'pay', label: m('settings.monthStart.pay') },
            { value: 'fixed', label: m('settings.monthStart.fixed') },
          ]}
          bind:value={
            () => (withPay ? 'pay' : 'fixed'),
            (mode) => setBudget({ startsWithPay: mode === 'pay' }, false)
          }
        />
      {/if}
      <p class="hint">
        {m(withPay ? 'settings.monthStart.pay.hint' : 'settings.monthStart.hint')}
      </p>
      {#if !withPay}
        <DayGrid
          label={m('settings.monthStart')}
          value={data.budget.periodStartDay}
          onchange={(day) => setBudget({ periodStartDay: day })}
        />
        {#if !varyingPay(data)}<Note>{m('settings.monthStart.pay.none')}</Note>{/if}
      {/if}
    </Sheet>

    <Sheet
      open={sheet === 'language'}
      title={m('settings.language')}
      closeLabel={m('common.close')}
      onclose={close}
    >
      <div class="options" role="group" aria-label={m('settings.language.currency')}>
        <h3>{m('settings.language.currency')}</h3>
        <button type="button" aria-pressed="true" onclick={close}>
          {currencyName(data.budget.currency.code)}
        </button>
      </div>
      <div class="options" role="group" aria-label={m('settings.language.language')}>
        <h3>{m('settings.language.language')}</h3>
        <button
          type="button"
          aria-pressed="true"
          onclick={() => {
            void app.updateSettings({ language: 'fr' });
            close();
          }}
        >
          {languageName('fr')}
        </button>
      </div>
      <Note>{m('settings.language.more')}</Note>
    </Sheet>

    <Sheet
      open={sheet === 'reminder'}
      title={m('settings.reminder')}
      closeLabel={m('common.close')}
      onclose={close}
    >
      <p class="hint">{m('settings.reminder.explain')}</p>
      <DayGrid label={m('settings.reminder.day')} bind:value={reminderDay} />
      {#if error}<Note role="alert">{m(error)}</Note>{/if}
      <Button disabled={reminderBusy} onclick={enableReminder}>
        {m('settings.reminder.enable')}
      </Button>
      <Button variant="link" onclick={close}>{m('common.cancel')}</Button>
    </Sheet>

    <Sheet
      open={sheet === 'delete'}
      title={m('settings.delete.title')}
      closeLabel={m('common.close')}
      onclose={close}
    >
      <p class="hint">{m('settings.delete.body')}</p>
      {#if sync.on}<p class="hint">{m('settings.delete.sync')}</p>{/if}
      {#if error}<Note role="alert">{m(error)}</Note>{/if}
      <button
        type="button"
        class="confirm"
        data-cue="delete"
        disabled={erasing}
        onclick={eraseEverything}
      >
        {m('settings.delete.confirm')}
      </button>
      <Button variant="link" onclick={close}>{m('common.cancel')}</Button>
    </Sheet>
  {/if}
</ScreenFrame>

<style>
  h1 {
    margin: 0;
    font-size: 1.75rem;
    line-height: 2.25rem;
    font-weight: 700;
    letter-spacing: -0.02em;
  }
  section {
    display: flex;
    flex-direction: column;
    gap: 0.375rem;
  }
  .last {
    margin-bottom: 0.75rem;
  }
  .toggle {
    padding: 0 1rem;
    border-top: 2px solid var(--separator);
  }
  .backup {
    background: var(--card);
    border: var(--edge);
    border-radius: 1rem;
    padding: 0.625rem 0.875rem;
    display: flex;
    gap: 0.625rem;
    align-items: flex-start;
    font-size: 0.875rem;
    font-weight: 600;
    line-height: 1.35;
  }
  .backup.stale {
    background: var(--yellow);
    color: #14121f;
  }
  .backup :global(svg) {
    flex: none;
    margin-top: 1px;
  }
  .pair {
    display: grid;
    grid-template-columns: 1fr 1fr;
    gap: 0.625rem;
  }
  .pair :global(.btn) {
    min-height: 3rem;
    height: 3rem;
    border-radius: 0.875rem;
    font-size: 0.9375rem;
  }
  .tiles {
    display: grid;
    grid-template-columns: repeat(2, minmax(0, 1fr));
  }
  .tiles button {
    min-height: 4rem;
    border: 0;
    border-right: 2px solid var(--separator);
    background: transparent;
    color: inherit;
    font-family: inherit;
    display: flex;
    flex-direction: column;
    align-items: flex-start;
    justify-content: center;
    gap: 1px;
    padding: 0 0.75rem;
    text-align: left;
    cursor: pointer;
  }
  .tiles button:last-child {
    border-right: 0;
  }
  .tile-title {
    font-size: 0.875rem;
    font-weight: 700;
    overflow-wrap: anywhere;
  }
  .tile-sub {
    font-size: 0.75rem;
    font-weight: 500;
    color: var(--text-secondary);
  }
  .danger {
    width: 100%;
    min-height: 3rem;
    border: 0;
    border-top: 1px solid var(--separator);
    /* The card does not clip its content: the last row follows the card's inner corners (20 px radius, 2.5 px border). */
    border-radius: 0 0 17.5px 17.5px;
    background: var(--coral-light);
    color: #14121f;
    font-family: inherit;
    font-size: 0.9375rem;
    font-weight: 700;
    display: flex;
    align-items: center;
    gap: 0.5rem;
    padding: 0 1rem;
    cursor: pointer;
  }
  .hint {
    margin: 0;
    font-size: 0.9375rem;
    font-weight: 500;
    line-height: 1.4;
    color: var(--text-secondary);
  }
  .options {
    display: flex;
    flex-direction: column;
    gap: 0.5rem;
  }
  h3 {
    margin: 0;
    font-size: 0.8125rem;
    font-weight: 600;
    color: var(--text-secondary);
  }
  .options button {
    min-height: 3rem;
    border: var(--border);
    border-radius: 1rem;
    background: var(--card);
    color: var(--ink);
    font-family: inherit;
    font-size: 1rem;
    font-weight: 600;
    text-align: left;
    padding: 0 1rem;
    cursor: pointer;
  }
  .options button[aria-pressed='true'] {
    background: var(--violet);
    color: var(--on-violet);
  }
  .confirm {
    min-height: 3.375rem;
    border: var(--outline);
    border-radius: 1rem;
    background: var(--coral);
    color: var(--on-accent);
    box-shadow: var(--shadow);
    font-family: inherit;
    font-size: 1.0625rem;
    font-weight: 700;
    cursor: pointer;
  }
</style>
