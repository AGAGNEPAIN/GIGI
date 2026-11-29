<script lang="ts">
  import { Icon } from '../../components';
  import { router } from '../../app/router.svelte';
  import { t } from '../../i18n/index.svelte';
  import Note from './Note.svelte';
  import OnboardingFrame from './OnboardingFrame.svelte';
  import { radioKeys } from './radio-keys';
  import type { LockChoice } from './onboarding-state';
  import { getSession } from './session.svelte';

  const session = getSession();
  const choices: LockChoice[] = ['biometric', 'pin', 'none'];

  // The choice stays in the draft; the phone's lock service is set when the onboarding is finished. A code (or
  // biometrics) first needs a PIN: it is collected on its own screen, as a hash in the draft, never in clear.
  const proceed = () => {
    const needsPin =
      session.state.lock !== 'none' && !session.state.lockSetup && !session.app.settings.lock;
    return needsPin ? router.go('/onboarding/lock/pin') : session.next('lock');
  };
  const skip = () => session.skip('lock');
</script>

<OnboardingFrame
  screen="OnboardingLock"
  step="lock"
  footGap={0.625}
  title={t('onboarding.lock.title')}
  subtitle={t('onboarding.lock.lead')}
  oncontinue={proceed}
  onskip={skip}
>
  <div role="radiogroup" aria-label={t('onboarding.lock.group')} class="group" use:radioKeys>
    {#each choices as choice (choice)}
      {@const on = session.state.lock === choice}
      <button
        type="button"
        role="radio"
        aria-checked={on}
        tabindex={on ? 0 : -1}
        class="choice"
        class:on
        onclick={() =>
          session.change((s) =>
            // Another choice means another code step: what was collected for the previous one is dropped.
            choice === s.lock ? s : { ...s, lock: choice, lockSetup: undefined },
          )}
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
              <circle cx="12" cy="12" r="9" />
              <path d="M6 6l12 12" />
            </svg>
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
        <span class="mark" class:on>
          {#if on}<Icon name="check" size={16} stroke={3} />{/if}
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
    display: flex;
    align-items: center;
    gap: 0.875rem;
    padding: 0.625rem 1rem;
  }
  .choice.on {
    box-shadow: var(--shadow-4);
  }
  .icon {
    width: 2.75rem;
    height: 2.75rem;
    box-sizing: border-box;
    border-radius: 0.75rem;
    background: var(--surface-2);
    border: 2px solid var(--border-color);
    display: flex;
    align-items: center;
    justify-content: center;
    flex: none;
    color: var(--violet-text);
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
    margin-top: 0.125rem;
  }
  .mark {
    width: 1.625rem;
    height: 1.625rem;
    box-sizing: border-box;
    border-radius: 50%;
    border: var(--border);
    background: var(--card);
    flex: none;
    display: flex;
    align-items: center;
    justify-content: center;
    color: var(--on-violet);
  }
  /* The mockup's checked mark is drawn without border-box: 26 px plus the border. */
  .mark.on {
    box-sizing: content-box;
    background: var(--violet);
  }
</style>
