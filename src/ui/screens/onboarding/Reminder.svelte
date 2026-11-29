<script lang="ts">
  import { Card, DayGrid, Icon, Sheet, Toggle } from '../../components';
  import { t } from '../../i18n/index.svelte';
  import Note from './Note.svelte';
  import OnboardingFrame from './OnboardingFrame.svelte';
  import { dayLabel } from './labels';
  import { getSession } from './session.svelte';

  const session = getSession();
  const reminder = $derived(session.state.reminder);
  let picking = $state(false);

  /**
   * The explanation is on this screen; the phone's permission is asked only now, when the user goes on with the
   * reminder on. A refusal does not stop anything: the app goes on without notifications.
   */
  async function proceed() {
    if (reminder.enabled) {
      const permission = await session.app.native.notifications.requestPermission();
      // The reminder itself is scheduled when the onboarding is finished, and only if the permission was granted.
      session.change((s) => ({
        ...s,
        reminder: { ...s.reminder, permission: permission === 'granted' ? 'granted' : 'denied' },
      }));
    }
    await session.next('reminder');
  }
  const skip = () => session.skip('reminder');
</script>

<OnboardingFrame
  screen="OnboardingReminder"
  step="reminder"
  title={t('onboarding.reminder.title')}
  subtitle={t('onboarding.reminder.lead')}
  oncontinue={proceed}
  onskip={skip}
>
  <Card radius={22} padding="0">
    <div class="toggle">
      <Toggle
        label={t('onboarding.reminder.toggle')}
        checked={reminder.enabled}
        onchange={(on) =>
          session.change((s) => ({ ...s, reminder: { ...s.reminder, enabled: on } }))}
      />
    </div>
    {#if reminder.enabled}
      <button type="button" class="day" onclick={() => (picking = true)}>
        <span>{t('onboarding.reminder.on')}</span>
        <span class="value">
          {t('onboarding.reminder.dayValue', { day: dayLabel(reminder.day) })}
          <Icon name="chevron" size={16} stroke={2.4} />
        </span>
      </button>
    {/if}
  </Card>
  <Note>{t('onboarding.reminder.note')}</Note>
</OnboardingFrame>

<Sheet
  open={picking}
  title={t('onboarding.reminder.sheetTitle')}
  closeLabel={t('common.close')}
  onclose={() => (picking = false)}
>
  <DayGrid
    label={t('onboarding.entry.day')}
    value={reminder.day}
    onchange={(d) => {
      session.change((s) => ({ ...s, reminder: { ...s.reminder, day: d } }));
      picking = false;
    }}
  />
</Sheet>

<style>
  .day {
    width: 100%;
    min-height: 3.625rem;
    border: 0;
    border-top: 2px solid var(--separator);
    background: transparent;
    color: var(--ink);
    display: flex;
    align-items: center;
    justify-content: space-between;
    gap: 0.75rem;
    padding: 0 1rem;
    font-family: inherit;
    font-size: 1rem;
    font-weight: 600;
    cursor: pointer;
  }
  .value {
    display: inline-flex;
    align-items: center;
    gap: 0.375rem;
    font-weight: 700;
  }
  .toggle {
    padding: 0 1rem;
  }
  .toggle :global(.row) {
    min-height: 3.5rem;
    font-size: 1rem;
  }
</style>
