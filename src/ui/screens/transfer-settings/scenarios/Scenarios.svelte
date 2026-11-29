<script lang="ts">
  import { EUR } from '../../../../engine';
  import { getApp } from '../../../app/app.svelte';
  import { router } from '../../../app/router.svelte';
  import ScreenFrame from '../ui/Frame.svelte';
  import { Amount, Button, Card, CashCurve, Icon } from '../../../components';
  import { formatAmount } from '../../../format';
  import { formatDayWithYear } from '../../../format-date';
  import { LOCALE, m } from '../msg';
  import BackLink from '../ui/BackLink.svelte';
  import Hero from '../ui/Hero.svelte';
  import { monthName } from '../incomes/income-model';
  import { compareCurves, scenarioCards, scenarioParts, type ScenarioPart } from './scenario-model';

  const app = getApp();
  $effect(() => {
    if (app.status === 'ready' && !app.data) router.replace('/start');
  });

  const data = $derived(app.data);
  const currency = $derived(data?.budget.currency ?? EUR);
  const scenarios = $derived(app.data?.scenarios ?? []);
  const cards = $derived(data ? scenarioCards(data, scenarios) : []);
  let shownId = $state<string | undefined>(undefined);
  const shown = $derived(scenarios.find((s) => s.id === shownId) ?? scenarios[0]);
  const curves = $derived(data && shown ? compareCurves(data, shown) : undefined);
  const hasCurve = $derived(curves !== undefined && curves.base.length > 1);

  /** "assurance", "assurance ni carburant", "assurance, loyer ni carburant": names in running text. */
  function nameList(names: string[]): string {
    const lower = names.map((n) => n.charAt(0).toLocaleLowerCase(LOCALE) + n.slice(1));
    if (lower.length === 1) return lower[0]!;
    return `${lower.slice(0, -1).join(', ')}${m('scenarios.part.removeAnd')}${lower.at(-1)}`;
  }
  /** The first of a month within the next twelve months reads as just the month ("dès mars"). */
  function monthOnly(day: string): string | undefined {
    if (!day.endsWith('-01')) return undefined;
    const months =
      (Number(day.slice(0, 4)) - Number(app.today.slice(0, 4))) * 12 +
      Number(day.slice(5, 7)) -
      Number(app.today.slice(5, 7));
    return months >= 0 && months < 12 ? monthName(Number(day.slice(5, 7)), LOCALE) : undefined;
  }
  function partText(p: ScenarioPart): string {
    if (p.kind === 'remove') return m('scenarios.part.remove', { names: nameList(p.names) });
    if (p.amount === undefined) return m('scenarios.part.changed', { label: p.label });
    const amount = formatAmount(p.amount, currency, LOCALE);
    const month = p.from ? monthOnly(p.from) : undefined;
    if (p.from && month)
      return m('scenarios.part.changeFromMonth', { label: p.label, amount, month });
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

<ScreenFrame screen="Scenarios" tab="settings" top={0.75} gap={0.75}>
  <BackLink label={m('scenarios.back')} onback={() => router.go('/settings')} />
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
        <!-- A scenario card selects the scenario compared on the chart below. -->
        <button
          type="button"
          class="card"
          class:selected={shown?.id === card.id}
          aria-pressed={shown?.id === card.id}
          data-scenario={card.id}
          onclick={() => (shownId = card.id)}
        >
          {@render body()}
        </button>
      {/if}
    {/each}
  </div>

  {#if shown && curves && hasCurve}
    <Card radius={22} padding="0.625rem 0.875rem 0.5rem">
      <CashCurve
        series={[
          { values: curves.base, variant: 'compare' },
          { values: curves.variant, variant: 'main' },
        ]}
        label={m('scenarios.chart.label', { name: shown.name })}
        height={96}
      />
      <div class="legend">
        <span><i class="dash"></i>{m('scenarios.current')}</span>
        <span><i class="solid"></i>{shown.name}</span>
      </div>
    </Card>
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
    padding-bottom: 0.75rem;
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
    padding: 0.75rem 1rem;
    border: var(--border);
    border-radius: 1.25rem;
    background: var(--card);
    color: var(--ink);
    font-family: inherit;
    text-align: left;
    cursor: pointer;
    width: 100%;
  }
  .card.selected {
    background: var(--yellow);
    color: #14121f;
    border-width: 3px;
    box-shadow: var(--shadow-4);
  }
  .card.selected .desc,
  .card.selected .low-label {
    color: #4a4658;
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
    font-size: 1.0625rem;
    font-weight: 700;
    line-height: 1.2;
    overflow-wrap: anywhere;
  }
  .desc {
    font-size: 0.8125rem;
    line-height: 1.2;
    font-weight: 500;
    color: var(--text-secondary);
    overflow-wrap: anywhere;
  }
  .low {
    display: flex;
    flex-direction: column;
    align-items: flex-end;
    white-space: nowrap;
    text-align: right;
  }
  .low-label {
    font-size: 0.75rem;
    font-weight: 500;
    color: var(--text-secondary);
  }
  .low-value {
    font-size: 1.25rem;
    font-weight: 700;
  }
  .legend {
    display: flex;
    flex-wrap: wrap;
    gap: 0.25rem 1rem;
    padding-top: 0.375rem;
    font-size: 0.75rem;
    font-weight: 600;
  }
  .legend span {
    display: inline-flex;
    align-items: center;
    gap: 0.375rem;
  }
  .legend i {
    display: inline-block;
    width: 1.375rem;
    border-top: 3.5px solid var(--ink);
  }
  .legend .dash {
    border-top: 2.5px dashed var(--compare);
  }
</style>
