<script lang="ts">
  import ScreenFrame from '../../app/ScreenFrame.svelte';
  import { getApp } from '../../app/app.svelte';
  import { router } from '../../app/router.svelte';
  import { Card } from '../../components';
  import { formatDay } from '../../format-date';
  import { t } from '../../i18n/index.svelte';
  import BackLink from './BackLink.svelte';
  import { livingView } from './living-model';
  import LivingHero from './LivingHero.svelte';
  import OperationRows, { operationRow } from './OperationRows.svelte';
  import SumRows from './SumRows.svelte';

  /** Every operation behind the headline of the home screen, from the last balance to the next pay. */
  const app = getApp();
  const data = $derived(app.data);
  const living = $derived(data ? livingView(data, app.today) : undefined);
  const currency = $derived(data?.budget.currency ?? { code: 'EUR', exponent: 2 });
</script>

<ScreenFrame
  screen="Today"
  tab="home"
  state={living ? 'ready' : 'no-balance'}
  gap={0.75}
  top={0.625}
>
  <div class="back">
    <BackLink label={t('hcs.back.home')} onclick={() => router.go('/home')} />
  </div>
  <h1>{t('hcs.today.title')}</h1>

  {#if living}
    <Card
      tone={living.left < 0 ? 'coral' : 'mint'}
      radius={26}
      shadow={5}
      padding="1rem 1.25rem"
      element="section"
    >
      <LivingHero {living} {currency} />
    </Card>
    <Card radius={22} shadow={0} padding="0.25rem 1rem" element="section">
      <OperationRows
        first={{
          label: t('hcs.home.from.balance', { date: formatDay(living.now.balance.date) }),
          units: living.now.balance.amount,
        }}
        operations={living.now.operations}
        minBalance={data?.budget.minBalance ?? 0}
        total={living.now.left}
        {currency}
      />
    </Card>
    {#if living.now.later.length > 0}
      <Card radius={22} shadow={0} padding="0.75rem 1rem 0.25rem" element="section">
        <h2>{t('hcs.today.later')}</h2>
        <p class="note">{t('hcs.today.laterNote')}</p>
        <SumRows rows={living.now.later.map(operationRow)} {currency} decimals />
      </Card>
    {/if}
    {#if living.now.operations.length + living.now.later.length === 0}<p>
        {t('hcs.today.none')}
      </p>{/if}
  {:else}
    <p>{t('hcs.noBalance.body')}</p>
  {/if}
</ScreenFrame>

<style>
  .back {
    display: flex;
    align-items: center;
    height: 2.75rem;
  }
  h1 {
    margin: 0;
    font-size: 1.75rem;
    font-weight: 700;
    line-height: 1.12;
    letter-spacing: -0.02em;
  }
  h2 {
    margin: 0 0 0.25rem;
    font-size: 0.9375rem;
    font-weight: 700;
  }
  p {
    margin: 0;
    font-size: 0.875rem;
    font-weight: 500;
    color: var(--text-secondary);
    padding: 0 2px;
  }
  .note {
    padding: 0 0 0.25rem;
    font-size: 0.8125rem;
  }
</style>
