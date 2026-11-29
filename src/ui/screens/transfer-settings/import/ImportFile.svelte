<script lang="ts">
  import { onMount } from 'svelte';
  import { getApp } from '../../../app/app.svelte';
  import { router } from '../../../app/router.svelte';
  import ScreenFrame from '../ui/Frame.svelte';
  import ScreenHeader from '../ui/Header.svelte';
  import { Button, Card, OptionSheet } from '../../../components';
  import { demoParam } from '../demo-hooks';
  import { m, mp } from '../msg';
  import Footer from '../ui/Footer.svelte';
  import FileCard from '../ui/FileCard.svelte';
  import Hero from '../ui/Hero.svelte';
  import Note from '../ui/Note.svelte';
  import ValueRow from '../ui/ValueRow.svelte';
  import { columnCount } from './import-model';
  import { resetWhenLeavingImport, wizard } from './import-store.svelte';

  const app = getApp();
  resetWhenLeavingImport();
  let sheetOpen = $state(false);
  let headerOpen = $state(false);

  onMount(() => {
    if (!wizard.source && demoParam(router.query)) void wizard.loadDemo();
  });

  const dataRows = $derived(Math.max(0, wizard.rows.length - (wizard.hasHeader ? 1 : 0)));
  const detail = $derived(
    `${mp('import.file.rows', dataRows)} · ${mp('import.file.columns', columnCount(wizard.rows))}`,
  );
  const sheetOptions = $derived(
    (wizard.source?.sheets ?? []).map((s, i) => ({ value: String(i), label: s.name })),
  );
  const headerOptions = $derived([
    { value: 'headers', label: m('import.file.headers'), hint: m('import.file.headersHint') },
    { value: 'data', label: m('import.file.noHeaders'), hint: m('import.file.noHeadersHint') },
  ]);
</script>

<ScreenFrame screen="ImportFile" state={wizard.source ? 'file' : 'empty'}>
  <ScreenHeader backLabel={m('common.back')} onback={() => router.go('/start')} right={step} />
  <Hero title={m('import.file.title')} subtitle={m('import.file.subtitle')} />

  {#if wizard.source}
    <FileCard name={wizard.source.fileName} {detail} />
    <Card radius={22} padding="0">
      {#if wizard.source.kind === 'excel'}
        <ValueRow
          first
          label={m('import.file.sheet')}
          value={wizard.sheet?.name ?? ''}
          onclick={() => (sheetOpen = true)}
        />
      {/if}
      <ValueRow
        first={wizard.source.kind !== 'excel'}
        label={m('import.file.firstRow')}
        value={wizard.hasHeader ? m('import.file.headers') : m('import.file.noHeaders')}
        onclick={() => (headerOpen = true)}
      />
    </Card>
  {/if}
  {#if wizard.error}
    <Note role="alert">{m(`import.file.error.${wizard.error}`)}</Note>
  {/if}

  <Button variant="dashed" size="md" onclick={() => wizard.pickFile(app)}>
    {wizard.source ? m('import.file.change') : m('import.file.choose')}
  </Button>
  <Note>{m('import.file.note')}</Note>

  {#snippet footer()}
    <Footer>
      <Button disabled={!wizard.source} onclick={() => router.go('/import/columns')}>
        {m('common.continue')}
      </Button>
    </Footer>
  {/snippet}
</ScreenFrame>

{#snippet step()}{m('import.step.file')}{/snippet}

<OptionSheet
  open={sheetOpen}
  title={m('import.file.sheet')}
  closeLabel={m('common.close')}
  options={sheetOptions}
  value={String(wizard.sheetIndex)}
  onselect={(v) => {
    wizard.chooseSheet(Number(v));
    sheetOpen = false;
  }}
  onclose={() => (sheetOpen = false)}
/>
<OptionSheet
  open={headerOpen}
  title={m('import.file.firstRow')}
  closeLabel={m('common.close')}
  options={headerOptions}
  value={wizard.hasHeader ? 'headers' : 'data'}
  onselect={(v) => {
    wizard.setHasHeader(v === 'headers');
    headerOpen = false;
  }}
  onclose={() => (headerOpen = false)}
/>
