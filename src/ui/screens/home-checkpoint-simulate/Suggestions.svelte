<script lang="ts">
  import type { Currency } from '../../../engine';
  import { router } from '../../app/router.svelte';
  import { formatAmount } from '../../format';
  import { formatDay } from '../../format-date';
  import { t } from '../../i18n/index.svelte';
  import { incomeWordKey } from './income';
  import type { Suggestion } from './simulate-model';

  interface Props {
    suggestions: Suggestion[];
    currency: Currency;
  }
  let { suggestions, currency }: Props = $props();

  function title(s: Suggestion): string {
    if (s.kind === 'spread') return t('hcs.advice.spread', { count: s.installments ?? 0 });
    const date = formatDay(s.date ?? '');
    return s.pay
      ? t('hcs.advice.pay', { income: t(incomeWordKey(s.pay.type)), date })
      : t('hcs.advice.later', { date });
  }
  function sub(s: Suggestion): string {
    if (s.kind === 'later') return t('hcs.advice.laterSub');
    return t(s.approximate ? 'hcs.advice.spreadSubApprox' : 'hcs.advice.spreadSub', {
      amount: formatAmount(s.installmentAmount ?? 0, currency),
    });
  }
</script>

{#if suggestions.length > 0}
  <section class="advice" aria-labelledby="advice-title" data-testid="advice">
    <h2 id="advice-title">{t('hcs.advice.title')}</h2>
    <ul>
      {#each suggestions as s (s.kind)}
        <li>
          <button type="button" data-advice={s.kind} onclick={() => router.go(s.link)}>
            <span class="main">{title(s)}</span>
            <span class="sub">{sub(s)}</span>
          </button>
        </li>
      {/each}
    </ul>
  </section>
{/if}

<style>
  .advice {
    background: var(--card);
    border: var(--border);
    border-radius: 18px;
    padding: 0.625rem 0.5rem 0.5rem;
  }
  h2 {
    margin: 0 0 0.375rem 0.5rem;
    font-size: 0.8125rem;
    font-weight: 700;
    letter-spacing: 0.02em;
    color: var(--text-secondary);
  }
  ul {
    list-style: none;
    margin: 0;
    padding: 0;
    display: grid;
    gap: 0.375rem;
  }
  button {
    width: 100%;
    min-height: var(--min-target);
    display: flex;
    flex-direction: column;
    align-items: flex-start;
    justify-content: center;
    gap: 0.0625rem;
    border: 2px solid var(--border-color);
    border-radius: 12px;
    background: var(--card);
    color: var(--ink);
    font-family: inherit;
    text-align: left;
    padding: 0.375rem 0.75rem;
    cursor: pointer;
  }
  .main {
    font-size: 0.9375rem;
    font-weight: 700;
    line-height: 1.2;
  }
  .sub {
    font-size: 0.8125rem;
    font-weight: 500;
    line-height: 1.25;
    color: var(--text-secondary);
  }
</style>
