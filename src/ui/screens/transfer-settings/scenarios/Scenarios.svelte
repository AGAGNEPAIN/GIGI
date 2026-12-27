<script lang="ts">
  import { EUR } from '../../../../engine';
  import { getApp } from '../../../app/app.svelte';
  import { router } from '../../../app/router.svelte';
  import ScreenFrame from '../ui/Frame.svelte';
  import { Amount, Button, Icon } from '../../../components';
  import { formatAmount } from '../../../format';
  import { formatDayWithYear } from '../../../format-date';
  import { LOCALE, m } from '../msg';
  import BackLink from '../ui/BackLink.svelte';
  import Hero from '../ui/Hero.svelte';
  import { monthName } from '../incomes/income-model';
  import { scenarioCards, scenarioParts, type ScenarioPart } from './scenario-model';

  const app = getApp();
  $effect(() => {
    if (app.status === 'ready' && !app.data) router.replace('/start');
  });

  const data = $derived(app.data);
  const currency = $derived(data?.budget.currency ?? EUR);
  const scenarios = $derived(app.data?.scenarios ?? []);
  const cards = $derived(data ? scenarioCards(data, scenarios, app.today) : []);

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

  <div class="cards">
    {#each cards as card (card.id)}
      {#snippet body()}
        <span class="text">
          <span class="name">{card.name ?? m('scenarios.current')}</span>
          <span class="desc">
            {card.name === undefined ? m('scenarios.current.desc') : description(card.id)}
          </span>
        </span>
        <span class="low">
          <span class="low-label">{m('scenarios.living')}</span>
          <span class="low-value" data-testid="living-{card.id}">
            {#if card.living === undefined}
              {m('scenarios.noLiving')}
            {:else}
              <Amount units={card.living} {currency} negativeWord={m('common.negativeWord')} />
            {/if}
          </span>
        </span>
      {/snippet}
      {#if card.name === undefined}
        <div class="card static" data-scenario="current">{@render body()}</div>
      {:else}
        <button
          type="button"
          class="card"
          data-scenario={card.id}
          onclick={() => router.go(`/settings/scenarios/${card.id}`)}
        >
          {@render body()}
        </button>
      {/if}
    {/each}
  </div>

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
</style>
