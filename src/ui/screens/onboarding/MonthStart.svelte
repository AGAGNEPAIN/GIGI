<script lang="ts">
  import { Card, Icon } from '../../components';
  import { formatDay } from '../../format-date';
  import { t } from '../../i18n/index.svelte';
  import Note from './Note.svelte';
  import OnboardingFrame from './OnboardingFrame.svelte';
  import { radioKeys } from './radio-keys';
  import { proposedMonthStartDay } from './onboarding-state';
  import { getSession } from './session.svelte';
  import { dayLabel, uiLocale } from './labels';
  import { monthName, periodExample, startDayFor } from './view-model';

  const session = getSession();
  const salaryDay = $derived(proposedMonthStartDay(session.state));
  const mode = $derived(session.state.monthStart.mode);
  const startDay = $derived(startDayFor(mode, salaryDay));
  const example = $derived(periodExample(startDay, session.today));

  // The stored day follows the salary day: it is what the budget will use (and what the review checks).
  $effect(() => {
    if (mode === 'salary' && salaryDay !== undefined && session.state.monthStart.day !== salaryDay)
      session.change((s) => ({ ...s, monthStart: { mode: 'salary', day: salaryDay } }));
  });

  function choose(next: 'first' | 'salary') {
    session.change((s) => ({
      ...s,
      monthStart: { mode: next, day: next === 'salary' ? (salaryDay ?? 1) : 1 },
    }));
  }
</script>

<OnboardingFrame
  screen="OnboardingMonthStart"
  step="month-start"
  title={t('onboarding.monthStart.title')}
  subtitle={t('onboarding.monthStart.lead')}
>
  <div role="radiogroup" aria-label={t('onboarding.monthStart.group')} class="group" use:radioKeys>
    <button
      type="button"
      role="radio"
      aria-checked={mode === 'first'}
      tabindex={mode === 'first' ? 0 : -1}
      class="choice"
      class:on={mode === 'first'}
      onclick={() => choose('first')}
    >
      <span class="text">
        {t('onboarding.monthStart.first')}
        <span class="sub">{t('onboarding.monthStart.firstSub')}</span>
      </span>
      <span class="mark" class:on={mode === 'first'}>
        {#if mode === 'first'}<Icon name="check" size={16} stroke={3} />{/if}
      </span>
    </button>
    <button
      type="button"
      role="radio"
      aria-checked={mode === 'salary'}
      tabindex={mode === 'salary' ? 0 : -1}
      class="choice"
      class:on={mode === 'salary'}
      onclick={() => choose('salary')}
    >
      <span class="text">
        {t('onboarding.monthStart.salary')}
        <span class="tag">{t('onboarding.monthStart.proposed')}</span>
        <span class="sub">
          {t('onboarding.monthStart.salarySub', { day: dayLabel(salaryDay ?? 1) })}
        </span>
      </span>
      <span class="mark" class:on={mode === 'salary'}>
        {#if mode === 'salary'}<Icon name="check" size={16} stroke={3} />{/if}
      </span>
    </button>
  </div>

  <Card radius={22} padding="0.75rem 1rem">
    <div class="example">
      <span class="caption">{t('onboarding.monthStart.example')}</span>
      <strong>
        {t('onboarding.monthStart.period', {
          month: monthName(example.month, uiLocale()),
          from: formatDay(example.from),
          to: formatDay(example.to),
        })}
      </strong>
      <div class="track" aria-hidden="true">
        <div class="fill"></div>
      </div>
      <div class="ends" aria-hidden="true">
        <span>{formatDay(example.from)}</span><span>{formatDay(example.to)}</span>
      </div>
    </div>
  </Card>

  <Note>{t('onboarding.monthStart.note')}</Note>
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
  .text {
    flex: 1;
    min-width: 0;
    font-size: 1.0625rem;
    font-weight: 700;
    line-height: 1.2;
    overflow-wrap: anywhere;
  }
  .sub {
    display: block;
    font-size: 0.8125rem;
    font-weight: 500;
    color: var(--text-secondary);
    margin-top: 0.125rem;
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
  .example {
    display: flex;
    flex-direction: column;
    gap: 0.5rem;
  }
  .example strong {
    font-size: 1.0625rem;
  }
  .caption {
    font-size: 0.8125rem;
    font-weight: 500;
    color: var(--text-secondary);
  }
  .track {
    height: 1.125rem;
    box-sizing: border-box;
    display: flex;
    border: 2px solid var(--border-color);
    border-radius: 999px;
    background: var(--card);
    overflow: hidden;
  }
  .fill {
    width: 100%;
    background: var(--yellow);
  }
  .ends {
    display: flex;
    justify-content: space-between;
    font-size: 0.75rem;
    font-weight: 600;
    color: var(--text-secondary);
  }
</style>
