<script lang="ts">
  import { onMount } from 'svelte';
  import { getApp } from '../../../app/app.svelte';
  import { router } from '../../../app/router.svelte';
  import ScreenFrame from '../ui/Frame.svelte';
  import ScreenHeader from '../ui/Header.svelte';
  import { Banner, Button, Card, Icon } from '../../../components';
  import { formatDayWithYear } from '../../../format-date';
  import { demoParam, loadDemoFiles } from '../demo-hooks';
  import { LOCALE, m, mp } from '../msg';
  import FileCard from '../ui/FileCard.svelte';
  import Footer from '../ui/Footer.svelte';
  import Hero from '../ui/Hero.svelte';
  import Note from '../ui/Note.svelte';
  import { extrasUpdate, readExtras } from '../extras';
  import {
    describeRestoreError,
    failureOf,
    pruneExtras,
    type RestoreErrorView,
  } from './restore-model';

  const app = getApp();
  interface Picked {
    name: string;
    text: string;
  }
  let file = $state<Picked | undefined>(undefined);
  let refused = $state<RestoreErrorView | undefined>(undefined);
  let busy = $state(false);
  let unreadable = $state(false);

  const inspection = $derived(file ? app.inspect(file.text) : undefined);
  const home = $derived(app.hasBudget ? '/settings' : '/start');

  onMount(async () => {
    const demoName = demoParam(router.query);
    if (!demoName) return;
    const demo = await loadDemoFiles();
    if (!demo) return;
    if (demoName === 'valid')
      file = { name: demo.DEMO_BACKUP_VALID_NAME, text: demo.demoBackupValid() };
    else if (demoName.startsWith('incompatible')) {
      file = { name: demo.DEMO_BACKUP_NEWER_NAME, text: demo.demoBackupIncompatible() };
      if (demoName === 'incompatible-error') await restore();
    }
  });

  async function pick(): Promise<void> {
    const picked = await app.native.sharing.importFile('.json,application/json');
    if (!picked) return;
    unreadable = false;
    refused = undefined;
    file = { name: picked.name, text: picked.content };
  }

  /** "Choisir un autre fichier" on the error screen: back to the file screen, then the picker. */
  async function chooseAnother(): Promise<void> {
    refused = undefined;
    file = undefined;
    await pick();
  }

  async function restore(): Promise<void> {
    if (!file || busy) return;
    busy = true;
    try {
      const result = await app.restore(file.text);
      const failure = failureOf(result);
      if (failure) refused = describeRestoreError(failure);
      else {
        await dropOrphanExtras();
        router.go('/home');
      }
    } catch {
      unreadable = true;
    } finally {
      busy = false;
    }
  }

  /** Scenarios and parked events are not in backups: those pointing at items the restored budget lacks are dropped. */
  async function dropOrphanExtras(): Promise<void> {
    if (!app.data) return;
    const before = readExtras(app.settings);
    const after = pruneExtras(before, app.data);
    if (after === before) return;
    try {
      await app.updateSettings(extrasUpdate(after));
    } catch {
      // the budget is restored; orphan extras are harmless (they cannot be applied)
    }
  }

  const valid = $derived(inspection?.ok ? inspection : undefined);
  const detail = $derived.by(() => {
    if (!file || !inspection) return undefined;
    if (inspection.ok) {
      const s = inspection.summary;
      return s.exportedOn
        ? m('restore.file.detail', {
            date: formatDayWithYear(s.exportedOn, LOCALE),
            version: s.schemaVersion,
          })
        : m('restore.file.detailNoDate', { version: s.schemaVersion });
    }
    return m(`restore.error.${describeRestoreError(inspection).detailKey}`, {
      found: inspection.fileVersion ?? 0,
    });
  });
</script>

{#if refused}
  <ScreenFrame screen="RestoreError" state="refused">
    <ScreenHeader backLabel={m('common.back')} onback={() => router.go(home)} right={step} />
    <Hero title={m('restore.error.title')} subtitle={m('restore.error.subtitle')} />
    {#if file}
      <FileCard name={file.name} detail={m(`restore.error.${refused.detailKey}`, refused.params)} />
    {/if}
    <div class="problem" role="alert">
      <Icon name="warning" size={20} stroke={2.4} />
      <span>{m(`restore.error.${refused.messageKey}`, refused.params)}</span>
    </div>
    <Note>{m(`restore.error.${refused.adviceKey}`)}</Note>

    {#snippet footer()}
      <Footer>
        <Button onclick={chooseAnother}>{m('restore.error.choose')}</Button>
        <Button variant="link" onclick={() => router.go(home)}>{m('restore.error.start')}</Button>
      </Footer>
    {/snippet}
  </ScreenFrame>
{:else}
  <ScreenFrame screen="RestoreFile" state={file ? (valid ? 'valid' : 'unchecked') : 'empty'}>
    <ScreenHeader backLabel={m('common.back')} onback={() => router.go(home)} right={step} />
    <Hero title={m('restore.file.title')} subtitle={m('restore.file.subtitle')} />

    {#if file}
      <FileCard name={file.name} {detail} />
      {#if valid}
        <Card radius={22} padding="0">
          <ul class="list">
            <li>
              <span class="label">{m('restore.file.budget')}</span>
              <span class="value">
                {mp('restore.file.incomes', valid.summary.incomes)} · {mp(
                  'restore.file.items',
                  valid.summary.items,
                )}
              </span>
            </li>
            <li>
              <span class="label">{m('restore.file.checkpoints')}</span>
              <span class="value">{mp('restore.file.balances', valid.summary.checkpoints)}</span>
            </li>
            <li>
              <span class="label">{m('restore.file.closed')}</span>
              <span class="value">{mp('restore.file.months', valid.summary.closedMonths)}</span>
            </li>
          </ul>
        </Card>
        <div class="valid" role="status">
          <Icon name="check" size={18} stroke={3} />
          <span>{m('restore.file.valid')}</span>
        </div>
        <Note>{m('restore.file.note')}</Note>
        {#if app.hasBudget}
          <Banner tone="warning" icon>
            {m('restore.file.replace')}
            {m('restore.file.replaceOnce')}
          </Banner>
        {/if}
        <Note>{m('restore.file.notIncluded')}</Note>
      {/if}
    {/if}
    {#if unreadable}<Note role="alert">{m('restore.file.failed')}</Note>{/if}
    {#if !file || !valid}
      <Button variant="dashed" size="md" onclick={pick}>
        {file ? m('restore.error.choose') : m('restore.file.choose')}
      </Button>
    {/if}

    {#snippet footer()}
      <Footer>
        <Button disabled={!file || busy} onclick={restore}>{m('restore.file.restore')}</Button>
      </Footer>
    {/snippet}
  </ScreenFrame>
{/if}

{#snippet step()}{m('restore.step')}{/snippet}

<style>
  .list {
    list-style: none;
    margin: 0;
    padding: 0;
  }
  li {
    min-height: 3.5rem;
    display: flex;
    align-items: center;
    justify-content: space-between;
    gap: 0.75rem;
    padding: 0 1rem;
    border-top: 2px solid var(--separator);
  }
  li:first-child {
    border-top: 0;
  }
  .label {
    font-size: 0.9375rem;
    font-weight: 700;
  }
  .value {
    font-size: 0.9375rem;
    font-weight: 700;
    text-align: right;
  }
  .valid {
    display: flex;
    align-items: center;
    gap: 0.625rem;
    background: var(--mint);
    color: var(--on-accent);
    border: var(--border);
    border-radius: 1rem;
    padding: 0.625rem 0.875rem;
    font-size: 0.875rem;
    font-weight: 600;
    line-height: 1.35;
  }
  .valid :global(svg) {
    flex: none;
  }
  .problem {
    display: flex;
    align-items: center;
    gap: 0.625rem;
    background: var(--coral-light);
    color: #14121f;
    border: var(--border);
    border-radius: 1rem;
    padding: 0.75rem 0.875rem;
    font-size: 0.875rem;
    font-weight: 600;
    line-height: 1.35;
  }
  .problem :global(svg) {
    flex: none;
  }
</style>
