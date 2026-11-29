<script lang="ts">
  import { onMount } from 'svelte';
  import { EUR } from '../../../../engine';
  import { getApp } from '../../../app/app.svelte';
  import { router } from '../../../app/router.svelte';
  import ScreenFrame from '../ui/Frame.svelte';
  import ScreenHeader from '../ui/Header.svelte';
  import { Button, Card, Icon } from '../../../components';
  import { formatAmount } from '../../../format';
  import { demoParam } from '../demo-hooks';
  import { LOCALE, m, mp } from '../msg';
  import Footer from '../ui/Footer.svelte';
  import Hero from '../ui/Hero.svelte';
  import Note from '../ui/Note.svelte';
  import {
    budgetDuplicates,
    describeAnomaly,
    firstFlaggedItem,
    sortAnomalies,
  } from './import-model';
  import { commitImport, resetWhenLeavingImport, wizard } from './import-store.svelte';

  const app = getApp();
  resetWhenLeavingImport();
  let busy = $state(false);
  let failed = $state(false);

  onMount(async () => {
    if (wizard.report) return;
    if (demoParam(router.query) && (await wizard.loadDemo()) && wizard.analyze(2)) return;
    router.replace(wizard.source ? '/import/columns' : '/import/file');
  });

  const currency = $derived(app.data?.budget.currency ?? EUR);
  const report = $derived(wizard.report);
  /** The items an earlier "import" press stored and left untouched are replaced, so they do not count as present. */
  const inBudget = $derived(
    report && app.data
      ? budgetDuplicates(
          report.items,
          app.data.items,
          app.today,
          wizard.committed.map((c) => c.id),
        )
      : [],
  );
  const views = $derived(
    sortAnomalies([...(report?.anomalies ?? []), ...inBudget]).map((a) =>
      describeAnomaly(a, (units) => formatAmount(units, currency, LOCALE)),
    ),
  );
  const count = $derived(report?.items.length ?? 0);

  async function save(fix: boolean): Promise<void> {
    if (!report || busy) return;
    busy = true;
    failed = false;
    try {
      const flagged = fix ? firstFlaggedItem(report) : undefined;
      const result = await commitImport(app, app.today, flagged);
      if (!fix) router.go('/import/done');
      // Fixing: with a budget the imported item is opened in its form; at first launch there is no budget
      // to hold the items yet, so the onboarding step that lists the charges takes over (see the report).
      else if (app.data && result.firstId) router.go(`/items/${result.firstId}`);
      else router.go('/onboarding/fixed-charges');
    } catch {
      failed = true;
    } finally {
      busy = false;
    }
  }
</script>

<ScreenFrame screen="ImportAnomalies" state={views.length > 0 ? 'anomalies' : 'clean'}>
  <ScreenHeader
    backLabel={m('common.back')}
    onback={() => router.go('/import/columns')}
    right={step}
  />
  <Hero title={m('import.anomalies.title')} subtitle={m('import.anomalies.subtitle')} />

  <Card radius={22} padding="0">
    <div class="stats">
      <div class="stat">
        <span class="label">{m('import.anomalies.detected')}</span>
        <span class="value" data-testid="detected-count">{count}</span>
      </div>
      <div class="stat divided">
        <span class="label">{m('import.anomalies.toCheck')}</span>
        <span class="value" data-testid="anomaly-count">{views.length}</span>
      </div>
    </div>
  </Card>

  {#if views.length > 0}
    <Card radius={22} padding="0">
      <ul class="list">
        {#each views as v, i (i)}
          <li data-kind={v.kind}>
            <span class="text">
              <span class="title">{m(v.titleKey, v.params)}</span>
              <span class="detail">{m(v.detailKey, v.params)}</span>
            </span>
            <span class="pill" class:yellow={v.tone === 'yellow'}>{m(v.badgeKey)}</span>
            <Icon name="chevron" size={16} stroke={2.4} />
          </li>
        {/each}
      </ul>
    </Card>
  {/if}
  <Note>{m('import.anomalies.note')}</Note>
  {#if failed}<Note role="alert">{m('import.anomalies.failed')}</Note>{/if}

  {#snippet footer()}
    <Footer>
      <Button disabled={busy || count === 0} onclick={() => save(false)}>
        {mp('import.anomalies.import', count)}
      </Button>
      <Button variant="link" disabled={busy || count === 0} onclick={() => save(true)}>
        {m('import.anomalies.fixFirst')}
      </Button>
    </Footer>
  {/snippet}
</ScreenFrame>

{#snippet step()}{m('import.step.anomalies')}{/snippet}

<style>
  .stats {
    display: flex;
  }
  .stat {
    flex: 1;
    padding: 0.75rem 1rem;
    display: flex;
    flex-direction: column;
  }
  .divided {
    border-left: 2px solid var(--separator);
  }
  .label {
    font-size: 0.8125rem;
    font-weight: 500;
    color: var(--text-secondary);
  }
  .value {
    font-size: 1.75rem;
    font-weight: 700;
  }
  .list {
    list-style: none;
    margin: 0;
    padding: 0;
  }
  li {
    min-height: 4.25rem;
    display: flex;
    align-items: center;
    gap: 0.625rem;
    padding: 0.5rem 1rem;
    border-top: 2px solid var(--separator);
  }
  li:first-child {
    border-top: 0;
  }
  .text {
    flex: 1;
    min-width: 0;
    display: flex;
    flex-direction: column;
  }
  .title {
    font-size: 0.9375rem;
    font-weight: 700;
    line-height: 1.25;
    overflow-wrap: anywhere;
  }
  .detail {
    font-size: 0.8125rem;
    line-height: 1.25;
    font-weight: 500;
    color: var(--text-secondary);
  }
  .pill {
    flex: none;
    max-width: 40%;
    background: var(--coral-light);
    color: #14121f;
    border: 2px solid var(--border-color);
    border-radius: 999px;
    padding: 0.125rem 0.625rem;
    font-size: 0.75rem;
    font-weight: 700;
    text-align: center;
  }
  .pill.yellow {
    background: var(--yellow);
  }
</style>
