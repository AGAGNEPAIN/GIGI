<script lang="ts">
  import { onMount } from 'svelte';
  import { getApp } from '../../../app/app.svelte';
  import { router } from '../../../app/router.svelte';
  import ScreenFrame from '../ui/Frame.svelte';
  import ScreenHeader from '../ui/Header.svelte';
  import { Button, Card, Icon } from '../../../components';
  import { demoParam } from '../demo-hooks';
  import { m, mp } from '../msg';
  import Footer from '../ui/Footer.svelte';
  import Hero from '../ui/Hero.svelte';
  import Note from '../ui/Note.svelte';
  import { remainingSteps } from './import-model';
  import { resetWhenLeavingImport, wizard } from './import-store.svelte';

  const app = getApp();
  resetWhenLeavingImport();

  onMount(async () => {
    if (wizard.report) return;
    if (demoParam(router.query) && (await wizard.loadDemo()) && wizard.analyze(2)) return;
    router.replace(wizard.source ? '/import/columns' : '/import/file');
  });

  const count = $derived(wizard.report?.items.length ?? 0);
  const steps = $derived(remainingSteps(app.data));
</script>

<ScreenFrame screen="ImportDone">
  <ScreenHeader backLabel={m('common.back')} onback={() => router.go('/import/anomalies')} />
  <Hero title={m('import.done.title')} subtitle={mp('import.done.subtitle', count)} />

  <Card radius={22} padding="0">
    <ul class="list">
      <li class="done">
        <span class="check"><Icon name="check" size={14} stroke={3} /></span>
        <span class="label">{mp('import.done.items', count)}</span>
        <span class="detail">{m('import.done.done')}</span>
      </li>
      {#each steps as step (step.id)}
        <li data-step={step.id} data-done={step.done}>
          <span class="check empty" aria-hidden="true"></span>
          <span class="label">{m(`import.done.step.${step.id}`)}</span>
          <span class="detail" class:muted={!step.done}>
            {step.done ? m('import.done.done') : m('import.done.todo')}
          </span>
        </li>
      {/each}
    </ul>
  </Card>
  {#if app.hasBudget}
    <Note tone="yellow">{m('import.done.dayNote')}</Note>
  {:else}
    <Note tone="yellow">{m('import.done.note')}</Note>
  {/if}

  {#snippet footer()}
    <Footer>
      <Button onclick={() => router.go(app.hasBudget ? '/table' : '/onboarding/balance')}>
        {m('import.done.continue')}
      </Button>
    </Footer>
  {/snippet}
</ScreenFrame>

<style>
  .list {
    list-style: none;
    margin: 0;
    padding: 0;
  }
  li {
    display: flex;
    align-items: center;
    gap: 0.75rem;
    min-height: 3.5rem;
    padding: 0 1rem;
    border-top: 2px solid var(--separator);
  }
  li:first-child {
    border-top: 0;
  }
  /* The mockup adds the separator to the 56 px of the row. */
  li + li {
    min-height: 3.625rem;
  }
  /* The ticked circle of the mockup is 29 px, the empty ones 26 px. */
  .check {
    flex: none;
    width: 1.8125rem;
    height: 1.8125rem;
    border-radius: 50%;
    border: var(--border);
    background: var(--mint);
    color: #14121f;
    display: flex;
    align-items: center;
    justify-content: center;
  }
  .check.empty {
    width: 1.625rem;
    height: 1.625rem;
    background: var(--card);
  }
  .label {
    flex: 1;
    font-size: 1rem;
    font-weight: 600;
    overflow-wrap: anywhere;
  }
  .detail {
    font-size: 0.8125rem;
    font-weight: 600;
    color: var(--text-secondary);
  }
  .muted {
    font-weight: 700;
    color: var(--violet-text);
  }
</style>
