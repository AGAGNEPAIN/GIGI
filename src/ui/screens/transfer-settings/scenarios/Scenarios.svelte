<script lang="ts">
  import { EUR } from '../../../../engine';
  import { getApp } from '../../../app/app.svelte';
  import { router } from '../../../app/router.svelte';
  import ScreenFrame from '../ui/Frame.svelte';
  import { Amount, Button, Card, CashCurve, Icon } from '../../../components';
  import { formatAmount } from '../../../format';
  import { formatDayWithYear } from '../../../format-date';
  import { readExtras } from '../extras';
  import { LOCALE, m } from '../msg';
  import Hero from '../ui/Hero.svelte';
  import { compareCurves, scenarioCards, scenarioParts, type ScenarioPart } from './scenario-model';

  const app = getApp();
  $effect(() => {
    if (app.status === 'ready' && !app.data) router.replace('/start');
  });

  const data = $derived(app.data);
  const currency = $derived(data?.budget.currency ?? EUR);
  const scenarios = $derived(readExtras(app.settings).scenarios);
  const cards = $derived(data ? scenarioCards(data, scenarios) : []);
  let shownId = $state<string | undefined>(undefined);
  const shown = $derived(scenarios.find((s) => s.id === shownId) ?? scenarios[0]);
  const curves = $derived(data && shown ? compareCurves(data, shown) : undefined);
  const hasCurve = $derived(curves !== undefined && curves.base.length > 1);

  function partText(p: ScenarioPart): string {
    if (p.kind === 'remove') return m('scenarios.part.remove', { names: p.names.join(', ') });
    if (p.amount === undefined) return m('scenarios.part.changed', { label: p.label });
    const amount = formatAmount(p.amount, currency, LOCALE);
    return p.from
      ? m('scenarios.part.changeFrom', {
          label: p.label,
          amount,
          date: formatDayWithYear(p.from, LOCALE),
        })
      : m('scenarios.part.change', { label: p.label, amount });
  }
  const description = (id: string): string => {
    const s = scenarios.find((x) => x.id === id);
    return s && data ? scenarioParts(s, data.items).map(partText).join(' · ') : '';
  };
</script>

<ScreenFrame screen="Scenarios" tab="settings">
  <div class="back">
    <button type="button" onclick={() => router.go('/settings')}>
      <span class="flip"><Icon name="chevron" size={16} stroke={2.6} /></span>
      {m('scenarios.back')}
    </button>
  </div>
  <Hero title={m('scenarios.title')} subtitle={m('scenarios.subtitle')} />

  <div class="cards" role="group" aria-label={m('scenarios.shown')}>
    {#each cards as card (card.id)}
      {#snippet body()}
        <span class="text">
          <span class="name">{card.name ?? m('scenarios.current')}</span>
          <span class="desc">
            {card.name === undefined ? m('scenarios.current.desc') : description(card.id)}
          </span>
        </span>
        <span class="low">
          <span class="low-label">{m('scenarios.lowPoint')}</span>
          <span class="low-value" data-testid="low-point-{card.id}">
            {#if card.lowPoint === undefined}
              {m('scenarios.noLowPoint')}
            {:else}
              <Amount units={card.lowPoint} {currency} negativeWord={m('common.negativeWord')} />
            {/if}
          </span>
        </span>
      {/snippet}
      {#if card.name === undefined}
        <div class="card static" data-scenario="current">{@render body()}</div>
      {:else}
        <!-- FLOWS: a scenario card leads to "Puis-je me le permettre ?" (flagged as questionable in the report). -->
        <button
          type="button"
          class="card"
          data-scenario={card.id}
          onclick={() => router.go('/simulate')}
        >
          {@render body()}
        </button>
      {/if}
    {/each}
  </div>

  {#if shown && curves && hasCurve}
    <Card radius={20} shadow={0} padding="0.75rem 0.875rem">
      <CashCurve
        series={[
          { values: curves.base, variant: 'compare' },
          { values: curves.variant, variant: 'main' },
        ]}
        label={m('scenarios.chart.label', { name: shown.name })}
        height={110}
      />
      <div class="legend">
        <span><i class="dash"></i>{m('scenarios.current')}</span>
        <span><i class="solid"></i>{shown.name}</span>
      </div>
    </Card>
    {#if scenarios.length > 1}
      <div class="chips" role="group" aria-label={m('scenarios.chart.pick')}>
        {#each scenarios as s (s.id)}
          <Button
            variant="chip"
            size="sm"
            pressed={s.id === shown.id}
            onclick={() => (shownId = s.id)}
          >
            {s.name}
          </Button>
        {/each}
      </div>
    {/if}
    <Button variant="link" onclick={() => router.go(`/settings/scenarios/${shown.id}`)}>
      {m('scenarios.edit', { name: shown.name })}
    </Button>
  {/if}

  <div class="push">
    <Button onclick={() => router.go('/settings/scenarios/new')}>
      <Icon name="plus" size={18} stroke={2.6} />
      {m('scenarios.new')}
    </Button>
  </div>
</ScreenFrame>

<style>
  .push {
    margin-top: auto;
  }
  .back button {
    min-height: var(--min-target);
    border: 0;
    background: transparent;
    color: var(--violet-text);
    font-family: inherit;
    font-size: 1rem;
    font-weight: 700;
    display: flex;
    align-items: center;
    gap: 0.25rem;
    padding: 0;
    cursor: pointer;
  }
  .flip {
    display: inline-flex;
    transform: scaleX(-1);
  }
  .cards {
    display: flex;
    flex-direction: column;
    gap: 0.625rem;
  }
  .card {
    display: flex;
    align-items: center;
    gap: 0.75rem;
    min-height: 4.25rem;
    padding: 0.5rem 1rem;
    border: var(--border);
    border-radius: 1.25rem;
    background: var(--card);
    color: var(--ink);
    font-family: inherit;
    text-align: left;
    cursor: pointer;
    width: 100%;
    box-shadow: var(--shadow-3);
  }
  .static {
    cursor: default;
  }
  .text {
    flex: 1;
    min-width: 0;
    display: flex;
    flex-direction: column;
  }
  .name {
    font-size: 1rem;
    font-weight: 700;
    overflow-wrap: anywhere;
  }
  .desc {
    font-size: 0.8125rem;
    font-weight: 500;
    color: var(--text-secondary);
    overflow-wrap: anywhere;
  }
  .low {
    display: flex;
    flex-direction: column;
    align-items: flex-end;
    white-space: nowrap;
  }
  .low-label {
    font-size: 0.75rem;
    font-weight: 500;
    color: var(--text-secondary);
  }
  .low-value {
    font-size: 1.0625rem;
    font-weight: 700;
  }
  .legend {
    display: flex;
    flex-wrap: wrap;
    gap: 0.25rem 1rem;
    margin-top: 0.5rem;
    font-size: 0.8125rem;
    font-weight: 600;
  }
  .legend span {
    display: inline-flex;
    align-items: center;
    gap: 0.375rem;
  }
  .legend i {
    display: inline-block;
    width: 1.25rem;
    border-top: 3px solid var(--ink);
  }
  .legend .dash {
    border-top: 3px dashed var(--compare);
  }
  .chips {
    display: flex;
    flex-wrap: wrap;
    gap: 0.5rem;
  }
</style>
