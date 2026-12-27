<script lang="ts">
  import type { Check } from '../../../engine/checks';
  import { Banner, Card, Icon } from '../../components';
  import { formatAmount } from '../../format';
  import { formatDay, formatMonthYear } from '../../format-date';
  import { t, tp } from '../../i18n/index.svelte';
  import OnboardingFrame from './OnboardingFrame.svelte';
  import { EXTRA_STEPS, firstIncompleteStep, stepNumber, type StepId } from './onboarding-state';
  import { getSession } from './session.svelte';
  import { reviewSummary } from './view-model';

  const session = getSession();
  const missing = $derived(firstIncompleteStep(session.state, session.today));
  const summary = $derived(reviewSummary(session.state, session.today, session.app.data));
  const currency = $derived(summary.data.budget.currency);
  const locale = $derived(session.state.numberFormat);
  const money = (n: number) => formatAmount(n, currency, locale);

  /** Warnings never block; each one offers to go back to the step that can fix it. */
  const warnings = $derived(summary.checks.filter((c) => c.code !== 'month-short'));
  const short = $derived(summary.checks.find((c) => c.code === 'month-short'));

  const fixStep = (c: Check): StepId =>
    c.code === 'no-income'
      ? 'income'
      : c.code === 'salary-day-outside-period'
        ? 'income'
        : 'fixed-charges';

  function message(c: Check): string {
    switch (c.code) {
      case 'charges-exceed-income':
        return t('onboarding.review.warn.exceed', {
          charges: money(c.charges ?? 0),
          income: money(c.income ?? 0),
        });
      case 'salary-day-outside-period':
        return t('onboarding.review.warn.salaryDay', {
          start: c.periodStartDay ?? 1,
          salary: c.salaryDay ?? 1,
        });
      case 'amount-outlier':
        return t('onboarding.review.warn.outlier', {
          label: c.label ?? '',
          amount: money(c.amount ?? 0),
          category: c.category ?? '',
        });
      default:
        return t(`onboarding.review.warn.${c.code}`);
    }
  }
</script>

<OnboardingFrame
  screen="OnboardingReview"
  step="review"
  title={t('onboarding.review.title')}
  subtitle={t('onboarding.review.lead')}
  canContinue={missing === undefined}
  continueLabel={t('onboarding.review.finish')}
  autosave={false}
  oncontinue={() => session.finish()}
>
  <Card radius={22} padding="0">
    <dl class="rows">
      <div class="row first">
        <dt>{t('onboarding.review.balance')}</dt>
        <dd>{money(summary.balance)}</dd>
      </div>
      <div class="row">
        <dt>{t('onboarding.review.income')}</dt>
        <dd>{t('onboarding.review.perMonth', { amount: money(summary.incomePerMonth) })}</dd>
      </div>
      <div class="row">
        <dt>{t('onboarding.review.fixed')}</dt>
        <dd>{t('onboarding.review.perMonth', { amount: money(summary.fixedPerMonth) })}</dd>
      </div>
      {#if summary.living && summary.living.left >= 0}
        <div class="row">
          <dt>
            {summary.living.nextIncome
              ? t('onboarding.review.living', { date: formatDay(summary.living.nextIncome) })
              : t('onboarding.review.livingNoIncome')}
          </dt>
          <dd>{money(summary.living.left)}</dd>
        </div>
      {/if}
    </dl>
  </Card>

  {#if short}
    <div class="risk" role="status">
      <Icon name="warning" size={20} stroke={2.6} />
      <span>
        {tp('onboarding.review.risk', short.months ?? 1, {
          amount: money(short.missing ?? 0),
        })}
        {short.month
          ? t('onboarding.review.riskMonth', { month: formatMonthYear(short.month).toLowerCase() })
          : t('onboarding.review.riskNow')}
      </span>
    </div>
  {:else}
    <div class="ok" role="status">
      <svg
        width="20"
        height="20"
        viewBox="0 0 24 24"
        fill="none"
        stroke="currentColor"
        stroke-width="3"
        stroke-linecap="round"
        stroke-linejoin="round"
        aria-hidden="true"
      >
        <path d="M5 12l5 5 9-10" />
      </svg>
      <span>{t('onboarding.review.noRisk')}</span>
    </div>
  {/if}

  {#if missing !== undefined}
    <Banner
      tone="warning"
      icon
      actionLabel={t('onboarding.review.complete')}
      onaction={() => void session.go(missing)}
    >
      {t('onboarding.review.incomplete', { n: stepNumber(missing) ?? 1 })}
    </Banner>
  {/if}
  <section class="later">
    <h2>{t('onboarding.review.later')}</h2>
    <Card radius={20} padding="0">
      <ul>
        {#each EXTRA_STEPS as step, i (step)}
          <li class:first={i === 0}>
            <button type="button" onclick={() => void session.go(step)}>
              {t(`onboarding.stepName.${step}`)}
              <Icon name="chevron" size={18} stroke={2.6} />
            </button>
          </li>
        {/each}
      </ul>
    </Card>
  </section>
  {#each warnings as warning (warning.code + (warning.itemId ?? ''))}
    <Banner
      tone="warning"
      icon
      actionLabel={t('onboarding.review.fix')}
      onaction={() => void session.go(fixStep(warning))}
    >
      {message(warning)}
    </Banner>
  {/each}
  {#if session.failed}
    <Banner tone="warning" icon>{t('onboarding.review.failed')}</Banner>
  {/if}
</OnboardingFrame>

<style>
  .later {
    display: flex;
    flex-direction: column;
    gap: 0.5rem;
  }
  .later h2 {
    margin: 0;
    padding: 0 2px;
    font-size: 0.9375rem;
    font-weight: 700;
  }
  .later ul {
    list-style: none;
    margin: 0;
    padding: 0;
  }
  .later li {
    border-top: 2px solid var(--separator);
  }
  .later li.first {
    border-top: 0;
  }
  .later button {
    width: 100%;
    min-height: 3rem;
    padding: 0 1rem;
    display: flex;
    align-items: center;
    justify-content: space-between;
    border: 0;
    background: transparent;
    color: var(--ink);
    font-family: inherit;
    font-size: 1rem;
    font-weight: 600;
    cursor: pointer;
  }
  .rows {
    margin: 0;
  }
  .row {
    display: flex;
    align-items: center;
    justify-content: space-between;
    gap: 0.75rem;
    box-sizing: content-box;
    min-height: 3.125rem;
    padding: 0 1rem;
    border-top: 2px solid var(--separator);
  }
  .row.first {
    border-top: 0;
  }
  dt {
    font-size: 1rem;
    font-weight: 600;
  }
  dd {
    margin: 0;
    font-size: 1rem;
    font-weight: 700;
    text-align: right;
  }
  .ok,
  .risk {
    display: flex;
    align-items: center;
    gap: 0.625rem;
    border: var(--border);
    border-radius: var(--radius-s);
    padding: 0.75rem 0.875rem;
    font-size: 0.9375rem;
    font-weight: 700;
    color: var(--on-accent);
  }
  /* The mockup's check mark shrinks beside a wrapped sentence (17 px). */
  .risk :global(svg) {
    flex: none;
  }
  .ok {
    background: var(--mint);
  }
  .risk {
    background: var(--coral);
  }
</style>
