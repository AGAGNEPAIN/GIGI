<script lang="ts">
  import { formatAmount } from '../../../format';
  import { getApp } from '../../../app/app.svelte';
  import { router } from '../../../app/router.svelte';
  import ScreenFrame from '../ui/Frame.svelte';
  import {
    Banner,
    Button,
    Card,
    DayGrid,
    SectionTitle,
    SettingsRow,
    Sheet,
    Toggle,
  } from '../../../components';
  import { LOCALE, m, mp } from '../msg';
  import AmountSheet from '../ui/AmountSheet.svelte';
  import Note from '../ui/Note.svelte';
  import { wizard } from '../import/import-store.svelte';
  import { readExtras } from '../extras';
  import {
    backupMessage,
    backupStatus,
    currencyAndLanguage,
    currencyName,
    languageName,
  } from './settings-model';

  const app = getApp();
  const data = $derived(app.data);
  $effect(() => {
    if (app.status === 'ready' && !app.data) router.replace('/start');
  });

  type SheetName = 'language' | 'minBalance' | 'overdraft' | 'monthStart' | 'reminder' | 'delete';
  let sheet = $state<SheetName | undefined>(undefined);
  /** Re-creates the toggles after a sheet closes: a cancelled reminder must not leave its switch on. */
  let toggleKey = $state(0);
  const close = () => {
    sheet = undefined;
    toggleKey++;
  };

  const status = $derived(backupStatus(app.settings.lastBackupDay, app.today));
  const backupText = $derived.by(() => {
    const msg = backupMessage(status);
    return m(msg.key, { count: msg.count, days: msg.count });
  });
  const extras = $derived(readExtras(app.settings));
  const money = (units: number) => (data ? formatAmount(units, data.budget.currency, LOCALE) : '');

  /** Message key of the last failed action, shown on the page and in the sheet that started it. */
  let error = $state<string | undefined>(undefined);

  async function setBudget(change: Partial<NonNullable<typeof data>['budget']>): Promise<void> {
    error = undefined;
    try {
      await app.update((d) => ({ ...d, budget: { ...d.budget, ...change } }));
    } catch {
      error = 'settings.failed';
    }
    close();
  }

  // Reminder: switching on first explains, then asks the system for permission.
  const reminderOn = $derived(app.settings.reminderDay !== undefined);
  let reminderDay = $state(1);
  let reminderDenied = $state(false);
  let reminderBusy = $state(false);
  async function askReminder(on: boolean): Promise<void> {
    error = undefined;
    if (!on) {
      try {
        await app.native.notifications.cancelReminder();
        await app.updateSettings({ reminderDay: undefined });
      } catch {
        error = 'settings.reminder.failed';
      }
      toggleKey++;
      return;
    }
    reminderDay = data?.budget.periodStartDay ?? 1;
    reminderDenied = false;
    sheet = 'reminder';
  }
  async function enableReminder(): Promise<void> {
    if (reminderBusy) return;
    reminderBusy = true;
    error = undefined;
    try {
      const permission = await app.native.notifications.requestPermission();
      if (permission !== 'granted') {
        reminderDenied = true;
        return;
      }
      await app.native.notifications.scheduleMonthlyReminder(
        reminderDay,
        m('settings.reminder.message'),
      );
      await app.updateSettings({ reminderDay });
      close();
    } catch {
      error = 'settings.reminder.failed';
    } finally {
      reminderBusy = false;
    }
  }

  async function toggleLock(on: boolean): Promise<void> {
    error = undefined;
    try {
      if (on) await app.native.lock.enable();
      else await app.native.lock.disable();
      await app.updateSettings({ lockEnabled: on });
    } catch {
      error = 'settings.lock.failed';
    }
    // Re-creates the switch from the stored value: it must not stay on when enabling failed.
    toggleKey++;
  }

  let erasing = $state(false);
  /** The data goes first: if that fails nothing else is touched. Native cleanup is best effort afterwards. */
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
      await app.native.notifications.cancelReminder();
    } catch {
      // nothing left to remind about; the user can remove the reminder in the system settings
    }
    try {
      await app.native.lock.disable();
    } catch {
      // the lock only protects data that no longer exists
    }
    erasing = false;
    close();
    router.go('/start');
  }
</script>

<ScreenFrame screen="Settings" tab="settings">
  <h1>{m('settings.title')}</h1>
  {#if error && sheet === undefined}<Note role="alert">{m(error)}</Note>{/if}

  {#if data}
    <section>
      <SectionTitle>{m('settings.budget')}</SectionTitle>
      <Card radius={22} padding="0">
        <div class="tiles">
          <button type="button" onclick={() => router.go('/settings/incomes')}>
            <span class="tile-title">{m('settings.incomes')}</span>
            <span class="tile-sub">{mp('settings.incomes.count', data.incomes.length)}</span>
          </button>
          <button type="button" onclick={() => router.go('/settings/events')}>
            <span class="tile-title">{m('settings.events')}</span>
            <span class="tile-sub">
              {data.events.length === 0
                ? m('settings.events.none')
                : mp('settings.events.count', data.events.length)}
            </span>
          </button>
          <button type="button" onclick={() => router.go('/settings/scenarios')}>
            <span class="tile-title">{m('settings.scenarios')}</span>
            <span class="tile-sub">
              {extras.scenarios.length === 0
                ? m('settings.scenarios.none')
                : mp('settings.scenarios.count', extras.scenarios.length)}
            </span>
          </button>
        </div>
      </Card>
    </section>

    <section>
      <SectionTitle>{m('settings.preferences')}</SectionTitle>
      <Card radius={22} padding="0">
        <SettingsRow
          first
          label={m('settings.language')}
          value={currencyAndLanguage(data.budget.currency.code, app.settings.language)}
          onclick={() => (sheet = 'language')}
        />
        <SettingsRow
          label={m('settings.minBalance')}
          value={money(data.budget.minBalance)}
          onclick={() => (sheet = 'minBalance')}
        />
        <SettingsRow
          label={m('settings.overdraft')}
          value={money(data.budget.overdraft)}
          onclick={() => (sheet = 'overdraft')}
        />
        <SettingsRow
          label={m('settings.monthStart')}
          value={m('settings.monthStart.value', { day: data.budget.periodStartDay })}
          onclick={() => (sheet = 'monthStart')}
        />
        {#key toggleKey}
          <div class="toggle">
            <Toggle label={m('settings.reminder')} checked={reminderOn} onchange={askReminder} />
          </div>
          <div class="toggle">
            <Toggle
              label={m('settings.lock')}
              checked={app.settings.lockEnabled}
              onchange={toggleLock}
            />
          </div>
        {/key}
      </Card>
    </section>

    <section>
      <SectionTitle>{m('settings.backup')}</SectionTitle>
      <Banner tone={status.stale ? 'warning' : 'neutral'} icon={status.stale}>
        <span data-testid="backup-status" data-stale={status.stale}>{backupText}</span>
      </Banner>
      <div class="pair">
        <Button variant="primary" size="md" onclick={() => app.exportBackup()}>
          {m('settings.backup.export')}
        </Button>
        <Button variant="secondary" size="md" onclick={() => router.go('/restore')}>
          {m('settings.backup.restore')}
        </Button>
      </div>
      <Note>{m('settings.backup.notIncluded')}</Note>
    </section>

    <section>
      <Card radius={22} padding="0">
        <SettingsRow first label={m('settings.redo')} onclick={() => router.go('/start')} />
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
      <p class="hint">{m('settings.monthStart.hint')}</p>
      <DayGrid
        label={m('settings.monthStart')}
        value={data.budget.periodStartDay}
        onchange={(day) => setBudget({ periodStartDay: day })}
      />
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
      {#if reminderDenied}<Note role="alert">{m('settings.reminder.denied')}</Note>{/if}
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
      {#if error}<Note role="alert">{m(error)}</Note>{/if}
      <button type="button" class="confirm" disabled={erasing} onclick={eraseEverything}>
        {m('settings.delete.confirm')}
      </button>
      <Button variant="link" onclick={close}>{m('common.cancel')}</Button>
    </Sheet>
  {/if}
</ScreenFrame>

<style>
  h1 {
    margin: -0.5rem 0 0;
    font-size: 1.75rem;
    font-weight: 700;
    letter-spacing: -0.03em;
  }
  section {
    display: flex;
    flex-direction: column;
    gap: 0.5rem;
  }
  .toggle {
    padding: 0 1rem;
    border-top: 2px solid var(--separator);
  }
  .pair {
    display: grid;
    grid-template-columns: 1fr 1fr;
    gap: 0.625rem;
  }
  .tiles {
    display: grid;
    grid-template-columns: repeat(3, minmax(0, 1fr));
  }
  .tiles button {
    min-height: 3.75rem;
    border: 0;
    border-left: 2px solid var(--separator);
    background: transparent;
    color: inherit;
    font-family: inherit;
    display: flex;
    flex-direction: column;
    align-items: flex-start;
    justify-content: center;
    gap: 2px;
    padding: 0.5rem 0.75rem;
    text-align: left;
    cursor: pointer;
  }
  .tiles button:first-child {
    border-left: 0;
  }
  .tile-title {
    font-size: 0.9375rem;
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
    border-top: 2px solid var(--border-color);
    background: var(--coral-light);
    color: #14121f;
    font-family: inherit;
    font-size: 0.9375rem;
    font-weight: 700;
    display: flex;
    align-items: center;
    justify-content: center;
    gap: 0.5rem;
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
    border: var(--border);
    border-radius: 1rem;
    background: var(--coral);
    color: var(--on-accent);
    box-shadow: var(--shadow-4);
    font-family: inherit;
    font-size: 1.0625rem;
    font-weight: 700;
    cursor: pointer;
  }
</style>
