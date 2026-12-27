<script lang="ts">
  import ScreenFrame from '../../app/ScreenFrame.svelte';
  import { getApp } from '../../app/app.svelte';
  import { router } from '../../app/router.svelte';
  import { Button, Card } from '../../components';
  import { formatMonthYear } from '../../format-date';
  import { t } from '../../i18n/index.svelte';
  import BackLink from './BackLink.svelte';
  import FitAmount from './FitAmount.svelte';
  import { monthDetail } from './living-model';
  import { wholeUnits } from './money-text';
  import OperationRows from './OperationRows.svelte';

  /** One of the coming months: its income, what it has to pay, and what that leaves to live on. */
  const app = getApp();
  const data = $derived(app.data);
  // The month is the last segment of the path ("/month/2026-11").
  const month = $derived.by(() => {
    try {
      return decodeURIComponent(router.path.split('/').pop() ?? '');
    } catch {
      return ''; // a malformed escape ("%E0%A4%A") is a month that does not exist
    }
  });
  const detail = $derived(data ? monthDetail(data, app.today, month) : undefined);
  const currency = $derived(data?.budget.currency ?? { code: 'EUR', exponent: 2 });
  const left = $derived(wholeUnits(detail?.left ?? 0, currency.exponent));
</script>

<ScreenFrame
  screen="MonthDetail"
  state={detail ? (left < 0 ? 'risk' : 'ok') : 'not-found'}
  gap={0.75}
  top={0.5}
>
  {#snippet footer()}
    <div class="actions">
      <Button variant="secondary" size="md" onclick={() => router.go('/simulate')}>
        {t('hcs.canIAfford')}
      </Button>
    </div>
  {/snippet}
  <div class="top">
    <BackLink label={t('hcs.back.home')} onclick={() => router.go('/home')} />
    {#if detail && left < 0}<span class="badge">{t('hcs.month.risk')}</span>{/if}
  </div>

  {#if detail}
    <h1>{formatMonthYear(detail.month)}</h1>
    <Card
      tone={left < 0 ? 'coral' : 'yellow'}
      radius={24}
      shadow={5}
      padding="0.875rem 1.125rem"
      element="section"
    >
      <h2>{t(left < 0 ? 'hcs.living.short' : 'hcs.month.left')}</h2>
      <FitAmount
        units={Math.abs(left)}
        {currency}
        negativeWord={t('common.negativeWord')}
        max="3.25rem"
        tracking={-0.03}
        leading={1.05}
      />
      <p>{t(left < 0 ? 'hcs.month.shortNote' : 'hcs.month.leftNote')}</p>
    </Card>
    <Card radius={22} shadow={0} padding="0.25rem 1rem" element="section">
      <OperationRows operations={detail.operations} total={detail.left} {currency} />
    </Card>
  {:else}
    <h1>{t('hcs.month.notFound')}</h1>
  {/if}
</ScreenFrame>

<style>
  .top {
    display: flex;
    align-items: center;
    justify-content: space-between;
    height: 2.75rem;
  }
  .badge {
    background: var(--coral-light);
    color: var(--on-accent);
    border: 2px solid var(--border-color);
    border-radius: 999px;
    padding: 3px 10px;
    font-size: 0.8125rem;
    font-weight: 700;
  }
  h1 {
    margin: 0;
    font-size: 1.875rem;
    font-weight: 700;
    line-height: 1.08;
    letter-spacing: -0.03em;
  }
  h2 {
    margin: 0;
    font-size: 1rem;
    font-weight: 700;
  }
  p {
    margin: 0;
    font-size: 0.9375rem;
    font-weight: 500;
  }
  .actions {
    margin-bottom: 2px;
  }
</style>
