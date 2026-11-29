<script lang="ts">
  import { onMount } from 'svelte';
  import { getApp } from '../../../app/app.svelte';
  import { router } from '../../../app/router.svelte';
  import ScreenFrame from '../ui/Frame.svelte';
  import ScreenHeader from '../ui/Header.svelte';
  import { Button, Card, Icon, OptionSheet } from '../../../components';
  import { formatMonthShort } from '../../../format-date';
  import { demoParam } from '../demo-hooks';
  import { LOCALE, m } from '../msg';
  import Footer from '../ui/Footer.svelte';
  import Hero from '../ui/Hero.svelte';
  import Note from '../ui/Note.svelte';
  import { columnCount, columnLetter, isMappingComplete, previewRows } from './import-model';
  import { resetWhenLeavingImport, wizard } from './import-store.svelte';

  const app = getApp();
  resetWhenLeavingImport();
  type Role = 'label' | 'amount' | 'month';
  let open = $state<Role | undefined>(undefined);

  onMount(async () => {
    if (wizard.source) return;
    if (demoParam(router.query) && (await wizard.loadDemo())) return;
    router.replace('/import/file');
  });

  const NONE = 'none';
  const columns = $derived(columnCount(wizard.rows));
  const sample = $derived(wizard.rows[wizard.hasHeader ? 1 : 0] ?? []);
  const columnOptions = $derived.by(() => {
    const first = wizard.rows[0] ?? [];
    return Array.from({ length: columns }, (_, i) => {
      const hint = wizard.hasHeader ? first[i] : sample[i];
      return {
        value: String(i),
        label: m('import.columns.column', { letter: columnLetter(i) }),
        hint: hint === null || hint === undefined ? undefined : String(hint),
      };
    });
  });
  const monthOptions = $derived([
    { value: NONE, label: m('import.columns.none'), hint: m('import.columns.noneHint') },
    ...columnOptions,
  ]);
  const valueOf = (role: Role): string => {
    const i = wizard.mapping[role];
    return i === undefined
      ? m('import.columns.none')
      : m('import.columns.column', { letter: columnLetter(i) });
  };
  const rows = $derived(previewRows(wizard.rows, wizard.mapping, wizard.hasHeader));
  const monthText = (month: string): string => {
    const short = formatMonthShort(month, LOCALE);
    return `${short.charAt(0).toUpperCase()}${short.slice(1)} ${month.slice(0, 4)}`;
  };
  const note = $derived(
    wizard.basis === 'headers'
      ? m('import.columns.noteHeaders')
      : wizard.basis === 'content'
        ? m('import.columns.noteContent')
        : m('import.columns.noteNone'),
  );
  const roles: Role[] = ['label', 'amount', 'month'];
  const sheetTitle = (role: Role | undefined) => (role ? m(`import.columns.role.${role}`) : '');

  function analyze(): void {
    const exponent = app.data?.budget.currency.exponent ?? 2;
    if (wizard.analyze(exponent)) router.go('/import/anomalies');
  }
</script>

<ScreenFrame screen="ImportColumns">
  <ScreenHeader
    backLabel={m('common.back')}
    onback={() => router.go('/import/file')}
    right={step}
  />
  <Hero title={m('import.columns.title')} subtitle={m('import.columns.subtitle')} />

  <Card radius={22} padding="0">
    <ul class="roles">
      {#each roles as role (role)}
        <li>
          <span class="role">{m(`import.columns.role.${role}`)}</span>
          <button
            type="button"
            class="select"
            class:empty={role === 'month' && wizard.mapping.month === undefined}
            aria-label={m('import.columns.roleValue', {
              role: m(`import.columns.role.${role}`),
              value: valueOf(role),
            })}
            onclick={() => (open = role)}
          >
            {valueOf(role)}
            <span class="down"><Icon name="chevron" size={16} stroke={2.6} /></span>
          </button>
        </li>
      {/each}
    </ul>
  </Card>

  <Card radius={22} padding="0" shadow={0}>
    <div class="preview">
      <h2>{m('import.columns.preview')}</h2>
      {#each rows as r, i (i)}
        <div class="row">
          <span class="label">{r.label}</span>
          <span class="amount">{r.amount}</span>
          <span class="month">{r.month ? monthText(r.month) : ''}</span>
        </div>
      {/each}
    </div>
  </Card>
  <Note>{note}</Note>

  {#snippet footer()}
    <Footer>
      <Button disabled={!isMappingComplete(wizard.mapping)} onclick={analyze}>
        {m('import.columns.analyze')}
      </Button>
    </Footer>
  {/snippet}
</ScreenFrame>

{#snippet step()}{m('import.step.columns')}{/snippet}

<OptionSheet
  open={open !== undefined}
  title={sheetTitle(open)}
  closeLabel={m('common.close')}
  options={open === 'month' ? monthOptions : columnOptions}
  value={open === undefined || wizard.mapping[open] === undefined
    ? NONE
    : String(wizard.mapping[open])}
  onselect={(v) => {
    if (open) wizard.setColumn(open, v === NONE ? undefined : Number(v));
    open = undefined;
  }}
  onclose={() => (open = undefined)}
/>

<style>
  .roles {
    list-style: none;
    margin: 0;
    padding: 0;
  }
  .roles li {
    min-height: 3.75rem;
    display: flex;
    align-items: center;
    gap: 0.625rem;
    padding: 0 1rem;
    border-top: 2px solid var(--separator);
  }
  .roles li:first-child {
    border-top: 0;
  }
  /* In the mockup the separator is added to the 60 px of the row. */
  .roles li + li {
    min-height: 3.875rem;
  }
  .role {
    flex: 1;
    font-size: 0.9375rem;
    font-weight: 600;
    line-height: 1.2;
  }
  .select {
    height: var(--min-target);
    min-width: 9.375rem;
    border: var(--border);
    border-radius: 0.75rem;
    background: var(--inset);
    color: var(--ink);
    font-family: inherit;
    font-size: 0.9375rem;
    font-weight: 700;
    display: flex;
    align-items: center;
    justify-content: space-between;
    gap: 6px;
    padding: 0 0.75rem;
    cursor: pointer;
  }
  .select.empty {
    border-style: dashed;
    color: var(--text-secondary);
  }
  .down {
    display: inline-flex;
    transform: rotate(90deg);
  }
  .preview {
    padding-bottom: 0.375rem;
  }
  h2 {
    margin: 0;
    padding: 0.625rem 1rem 0.25rem;
    font-size: 0.8125rem;
    font-weight: 600;
    color: var(--text-secondary);
  }
  .row {
    display: flex;
    gap: 0.5rem;
    padding: 0.375rem 1rem;
    border-top: 2px solid var(--separator);
    font-size: 0.875rem;
    font-weight: 600;
  }
  .label {
    flex: 1;
    min-width: 0;
    overflow-wrap: anywhere;
  }
  .amount {
    width: 3.75rem;
    text-align: right;
  }
  .month {
    width: 5.25rem;
    text-align: right;
    color: var(--text-secondary);
  }
</style>
