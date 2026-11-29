<script lang="ts">
  import { Icon } from '../../components';
  import { t } from '../../i18n/index.svelte';
  import Note from './Note.svelte';
  import OnboardingFrame from './OnboardingFrame.svelte';
  import type { LockChoice } from './onboarding-state';
  import { getSession } from './session.svelte';

  const session = getSession();
  const choices: LockChoice[] = ['biometric', 'pin', 'none'];

  /** Applies the choice with the phone's lock service, then goes on. */
  async function apply(choice: LockChoice) {
    const lock = session.app.native.lock;
    if (choice === 'none') await lock.disable();
    else await lock.enable();
    await session.app.updateSettings({ lockEnabled: choice !== 'none' });
  }
  async function proceed() {
    await apply(session.state.lock);
    await session.next('lock');
  }
  async function skip() {
    session.change((s) => ({ ...s, lock: 'none' }));
    await apply('none');
    await session.next('lock');
  }
</script>

<OnboardingFrame
  screen="OnboardingLock"
  step="lock"
  title={t('onboarding.lock.title')}
  subtitle={t('onboarding.lock.lead')}
  oncontinue={proceed}
  onskip={skip}
>
  <div role="radiogroup" aria-label={t('onboarding.lock.group')} class="group">
    {#each choices as choice (choice)}
      {@const on = session.state.lock === choice}
      <button
        type="button"
        role="radio"
        aria-checked={on}
        class="choice"
        class:on
        onclick={() => session.change((s) => ({ ...s, lock: choice }))}
      >
        <span class="icon">
          {#if choice === 'biometric'}
            <svg
              width="22"
              height="22"
              viewBox="0 0 24 24"
              fill="none"
              stroke="currentColor"
              stroke-width="2.2"
              stroke-linecap="round"
              stroke-linejoin="round"
              aria-hidden="true"
            >
              <path
                d="M12 4a6 6 0 00-6 6v2M18 12v-2a6 6 0 00-9.5-4.8M12 10v4a3 3 0 01-3 3M15 12v2a6 6 0 01-3 5M9 12v2"
              />
            </svg>
          {:else if choice === 'pin'}
            <Icon name="lock" size={22} />
          {:else}
            <Icon name="cross" size={22} />
          {/if}
        </span>
        <span class="text">
          <span class="name">
            {t(`onboarding.lock.${choice}`)}
            {#if choice === 'biometric'}<span class="tag">
                {t('onboarding.lock.recommended')}
              </span>{/if}
          </span>
          <span class="sub">{t(`onboarding.lock.${choice}Sub`)}</span>
        </span>
        <span class="mark">
          {#if on}<Icon name="check" size={22} stroke={3} />{/if}
        </span>
      </button>
    {/each}
  </div>
  <Note>{t('onboarding.lock.note')}</Note>
</OnboardingFrame>

<style>
  .group {
    display: flex;
    flex-direction: column;
    gap: 0.75rem;
  }
  .choice {
    width: 100%;
    text-align: left;
    cursor: pointer;
    font-family: inherit;
    color: var(--ink);
    min-height: 4.25rem;
    background: var(--card);
    border: var(--border);
    border-radius: var(--radius-m);
    box-shadow: var(--shadow-4);
    display: flex;
    align-items: center;
    gap: 0.875rem;
    padding: 0.625rem 1rem;
  }
  .choice.on {
    background: var(--surface-2);
  }
  .icon {
    width: 2.5rem;
    height: 2.5rem;
    border-radius: 0.75rem;
    background: var(--surface-2);
    border: 2px solid var(--border-color);
    display: flex;
    align-items: center;
    justify-content: center;
    flex: none;
    color: var(--violet-text);
  }
  .choice.on .icon {
    background: var(--card);
  }
  .text {
    flex: 1;
    min-width: 0;
    font-size: 1.0625rem;
    font-weight: 700;
    line-height: 1.2;
  }
  .name {
    overflow-wrap: anywhere;
  }
  .tag {
    background: var(--yellow);
    color: var(--on-accent);
    border: 2px solid var(--border-color);
    border-radius: 999px;
    padding: 1px 0.5625rem;
    font-size: 0.75rem;
    font-weight: 700;
    margin-left: 0.5rem;
    white-space: nowrap;
  }
  .sub {
    display: block;
    font-size: 0.8125rem;
    font-weight: 500;
    color: var(--text-secondary);
  }
  .mark {
    width: 1.375rem;
    flex: none;
    display: flex;
    color: var(--violet-text);
  }
</style>
